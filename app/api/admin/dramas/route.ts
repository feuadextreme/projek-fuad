import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { dramas, episodes, userInteractions } from '../../../db/schema';
import { like, count } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '0', 10);
    
    let result;
    let totalItems = 0;

    if (query) {
      result = await db.select().from(dramas).where(like(dramas.title, `%${query}%`));
      totalItems = result.length;
    } else {
      const totalRes = await db.select({ count: count() }).from(dramas);
      totalItems = totalRes[0].count;
      
      const baseQuery = db.select().from(dramas);
      if (limit > 0) {
        result = await baseQuery.limit(limit).offset((page - 1) * limit);
      } else {
        result = await baseQuery;
      }
    }

    const allInteractions = await db.select().from(userInteractions);
    const viewInteractions = allInteractions.filter(i => i.interactionType === 'VIEW_EPISODE');
    
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    
    const toMs = (t: any) => {
      if (!t) return 0;
      if (typeof t === 'number' && t < 100000000000) return t * 1000;
      return new Date(t).getTime();
    };

    const monthViewsMap: Record<string, number> = {};
    viewInteractions.forEach(i => {
      if (toMs(i.createdAt) >= thisMonthStart && i.dramaId) {
        monthViewsMap[i.dramaId] = (monthViewsMap[i.dramaId] || 0) + 1;
      }
    });

    // Ambil data episode untuk menghitung batch upload terbaru secara otomatis dan fleksibel
    const allEpisodes = await db.select({
      id: episodes.id,
      dramaId: episodes.dramaId,
      epNumber: episodes.epNumber
    }).from(episodes);

    const episodesByDrama: Record<string, { ep: number; ts: number }[]> = {};
    allEpisodes.forEach(ep => {
      if (!episodesByDrama[ep.dramaId]) episodesByDrama[ep.dramaId] = [];
      const ts = parseInt((ep.id || '').replace('ep_', ''), 10) || 0;
      episodesByDrama[ep.dramaId].push({ ep: ep.epNumber, ts });
    });

    const getLatestBatch = (epsList: { ep: number; ts: number }[]) => {
      if (!epsList || epsList.length === 0) return null;
      const sorted = [...epsList].sort((a, b) => b.ep - a.ep);
      const batch = [sorted[0]];
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        // Jika selisih waktu upload antar episode dalam rentang 6 jam, dianggap 1 sesi upload batch yang sama
        if (Math.abs(prev.ts - curr.ts) <= 6 * 3600 * 1000) {
          batch.push(curr);
        } else {
          break;
        }
      }
      const nums = batch.map(x => x.ep);
      return {
        start: Math.min(...nums),
        end: Math.max(...nums),
        count: batch.length,
        totalUploaded: epsList.length,
        latestTs: sorted[0].ts
      };
    };

    const enrichedResult = result.map(d => {
      const vThisMonth = monthViewsMap[d.id] || 0;
      const batch = getLatestBatch(episodesByDrama[d.id] || []);
      return {
        ...d,
        viewsThisMonth: vThisMonth,
        latestBatch: batch,
        uploadedEpisodesCount: (episodesByDrama[d.id] || []).length
      };
    });

    return NextResponse.json({ 
      data: enrichedResult,
      pagination: limit > 0 ? {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit)
      } : null
    });
  } catch (error) {
    console.error("GET Dramas Error:", error);
    return NextResponse.json({ error: "Failed to fetch dramas" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newId = `drm_${Date.now()}`;
    
    const newDrama = {
      id: newId,
      title: body.title,
      genre: body.genre || null,
      tag: body.tag || null,
      cover: body.cover || null,
      synopsis: body.synopsis || null,
      status: body.status || 'DRAFT',
      localization: body.localization || 'SUB INDO',
      type: body.type || 'MOVIE',
      region: body.region || 'BARAT',
      seriesStatus: body.seriesStatus || 'ONGOING',
      releaseYear: body.releaseYear ? parseInt(body.releaseYear) : null,
      partnerId: body.partnerId || null
    };
    
    await db.insert(dramas).values(newDrama);
    return NextResponse.json({ message: "Drama created successfully", data: newDrama }, { status: 201 });
  } catch (error) {
    console.error("POST Drama Error:", error);
    return NextResponse.json({ error: "Invalid request body or database error" }, { status: 400 });
  }
}
