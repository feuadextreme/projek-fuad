import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { creatorPartners, dramas, dramaAdImpressions, userInteractions } from '../../../db/schema';
import { eq } from 'drizzle-orm';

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
    const token = String(searchParams.get('token') || '').trim();
    const monthParam = searchParams.get('month');

    if (!token || token.length < 12) {
      return NextResponse.json({ error: 'Token akses tidak valid' }, { status: 401 });
    }

    const partner = await db
      .select()
      .from(creatorPartners)
      .where(eq(creatorPartners.accessToken, token))
      .get();

    if (!partner) {
      return NextResponse.json({ error: 'Dashboard kreator tidak ditemukan atau link salah' }, { status: 404 });
    }

    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth();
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

    const [allDramas, allInteractions, allAdImpressions] = await Promise.all([
      db.select().from(dramas),
      db.select().from(userInteractions),
      db.select().from(dramaAdImpressions),
    ]);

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

    // Compute global totals (only to calculate percentage share; never expose other creators' details)
    let globalViewsMonth = 0;
    let globalViewsAll = 0;
    let globalAdsMonth = 0;
    let globalAdsAll = 0;

    for (const d of allDramas) {
      globalViewsAll += Number(d.views || 0);
      globalViewsMonth += monthViewsMap[d.id] || 0;
      globalAdsAll += adsAllMap[d.id]?.total || 0;
      globalAdsMonth += adsMonthMap[d.id]?.total || 0;
    }

    const myDramas = allDramas
      .filter((d) => d.partnerId === partner.id)
      .map((d) => ({
        id: d.id,
        title: d.title,
        cover: d.cover,
        genre: d.genre,
        status: d.status,
        seriesStatus: d.seriesStatus,
        totalEpisodes: d.totalEpisodes || 0,
        viewsMonth: monthViewsMap[d.id] || 0,
        viewsAllTime: Number(d.views || 0),
        adsMonth: adsMonthMap[d.id] || makeCounts(),
        adsAll: adsAllMap[d.id] || makeCounts(),
      }));

    const myViewsMonth = myDramas.reduce((s, d) => s + d.viewsMonth, 0);
    const myViewsAll = myDramas.reduce((s, d) => s + d.viewsAllTime, 0);
    const myAdsMonth = myDramas.reduce((s, d) => s + d.adsMonth.total, 0);
    const myAdsAll = myDramas.reduce((s, d) => s + d.adsAll.total, 0);

    return NextResponse.json({
      month: activeMonthStr,
      partner: {
        name: partner.name,
        channelName: partner.channelName,
        channelUrl: partner.channelUrl,
        notes: partner.notes,
      },
      stats: {
        dramaCount: myDramas.length,
        viewsMonth: myViewsMonth,
        viewsAllTime: myViewsAll,
        adsMonth: myAdsMonth,
        adsAllTime: myAdsAll,
        viewsSharePctMonth: globalViewsMonth > 0 ? Number(((myViewsMonth / globalViewsMonth) * 100).toFixed(1)) : 0,
        viewsSharePctAllTime: globalViewsAll > 0 ? Number(((myViewsAll / globalViewsAll) * 100).toFixed(1)) : 0,
        adsSharePctMonth: globalAdsMonth > 0 ? Number(((myAdsMonth / globalAdsMonth) * 100).toFixed(1)) : 0,
        adsSharePctAllTime: globalAdsAll > 0 ? Number(((myAdsAll / globalAdsAll) * 100).toFixed(1)) : 0,
      },
      dramas: myDramas,
    });
  } catch (error) {
    console.error('GET /api/partners/dashboard error:', error);
    return NextResponse.json({ error: 'Gagal memuat dashboard kreator' }, { status: 500 });
  }
}
