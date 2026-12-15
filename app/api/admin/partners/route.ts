import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { creatorPartners, dramas, dramaAdImpressions, userInteractions, partnerMonthlyRevenues } from '../../../db/schema';
import { desc, eq } from 'drizzle-orm';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

function toMs(t: any): number {
  if (!t) return 0;
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return t < 100000000000 ? t * 1000 : t;
  const parsed = new Date(t).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get('month'); // e.g. "2026-12"

    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth(); // 0-indexed
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [y, m] = monthParam.split('-').map(Number);
      if (y >= 2020 && m >= 1 && m <= 12) {
        targetYear = y;
        targetMonth = m - 1;
      }
    }
    const periodStart = new Date(targetYear, targetMonth, 1).getTime();
    const periodEnd = new Date(targetYear, targetMonth + 1, 1).getTime();
    const activeMonthStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;

    const [allPartners, allDramas, allInteractions, allAdImpressions, savedRevenueRow] = await Promise.all([
      db.select().from(creatorPartners).orderBy(desc(creatorPartners.createdAt)),
      db.select().from(dramas),
      db.select().from(userInteractions),
      db.select().from(dramaAdImpressions),
      db.select().from(partnerMonthlyRevenues).where(eq(partnerMonthlyRevenues.month, activeMonthStr)).get(),
    ]);

    // Ensure every partner has a secure random accessToken for read-only creator dashboard
    for (const p of allPartners) {
      if (!p.accessToken) {
        const tok = crypto.randomBytes(12).toString('hex');
        p.accessToken = tok;
        await db.update(creatorPartners).set({ accessToken: tok }).where(eq(creatorPartners.id, p.id));
      }
    }

    const monthViewsMap: Record<string, number> = {};
    for (const inter of allInteractions) {
      if (inter.interactionType === 'VIEW_EPISODE' && inter.dramaId) {
        const ms = toMs(inter.createdAt);
        if (ms >= periodStart && ms < periodEnd) {
          monthViewsMap[inter.dramaId] = (monthViewsMap[inter.dramaId] || 0) + 1;
        }
      }
    }

    type AdCounts = { rewarded: number; interstitial: number; banner: number; total: number };
    const makeCounts = (): AdCounts => ({ rewarded: 0, interstitial: 0, banner: 0, total: 0 });
    const adsAllMap: Record<string, AdCounts> = {};
    const adsMonthMap: Record<string, AdCounts> = {};

    for (const imp of allAdImpressions) {
      if (!imp.dramaId) continue;
      if (!adsAllMap[imp.dramaId]) adsAllMap[imp.dramaId] = makeCounts();
      const t = (imp.adType || 'rewarded').toLowerCase();
      if (t === 'interstitial') adsAllMap[imp.dramaId].interstitial += 1;
      else if (t === 'banner') adsAllMap[imp.dramaId].banner += 1;
      else adsAllMap[imp.dramaId].rewarded += 1;
      adsAllMap[imp.dramaId].total += 1;

      const ms = toMs(imp.createdAt);
      if (ms >= periodStart && ms < periodEnd) {
        if (!adsMonthMap[imp.dramaId]) adsMonthMap[imp.dramaId] = makeCounts();
        if (t === 'interstitial') adsMonthMap[imp.dramaId].interstitial += 1;
        else if (t === 'banner') adsMonthMap[imp.dramaId].banner += 1;
        else adsMonthMap[imp.dramaId].rewarded += 1;
        adsMonthMap[imp.dramaId].total += 1;
      }
    }

    let totalViewsAllTime = 0;
    let totalViewsMonth = 0;
    let totalAdsAllTime = 0;
    let totalAdsMonth = 0;

    const enrichedDramas = allDramas.map((d) => {
      const viewsAllTime = Number(d.views || 0);
      const viewsMonth = monthViewsMap[d.id] || 0;
      const adsAll = adsAllMap[d.id] || makeCounts();
      const adsMonth = adsMonthMap[d.id] || makeCounts();

      totalViewsAllTime += viewsAllTime;
      totalViewsMonth += viewsMonth;
      totalAdsAllTime += adsAll.total;
      totalAdsMonth += adsMonth.total;

      return {
        id: d.id,
        title: d.title,
        cover: d.cover,
        genre: d.genre,
        status: d.status,
        seriesStatus: d.seriesStatus,
        totalEpisodes: d.totalEpisodes || 0,
        partnerId: d.partnerId || null,
        viewsAllTime,
        viewsMonth,
        adsAll,
        adsMonth,
      };
    });

    return NextResponse.json({
      month: activeMonthStr,
      savedRevenue: savedRevenueRow || null,
      partners: allPartners,
      dramas: enrichedDramas,
      summary: {
        totalViewsAllTime,
        totalViewsMonth,
        totalAdsAllTime,
        totalAdsMonth,
      },
    });
  } catch (error) {
    console.error('GET /api/admin/partners error:', error);
    return NextResponse.json({ error: 'Gagal memuat data partner kreator' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Nama kreator wajib diisi' }, { status: 400 });
    }

    const newPartner = {
      id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      channelName: String(body.channelName || '').trim() || null,
      channelUrl: String(body.channelUrl || '').trim() || null,
      contact: String(body.contact || '').trim() || null,
      bankInfo: String(body.bankInfo || '').trim() || null,
      notes: String(body.notes || '').trim() || null,
      accessToken: crypto.randomBytes(12).toString('hex'),
      createdAt: new Date(),
    };

    await db.insert(creatorPartners).values(newPartner);
    return NextResponse.json({ message: 'Partner kreator berhasil ditambahkan', data: newPartner }, { status: 201 });
  } catch (error) {
    console.error('POST /api/admin/partners error:', error);
    return NextResponse.json({ error: 'Gagal menambahkan partner kreator' }, { status: 500 });
  }
}
