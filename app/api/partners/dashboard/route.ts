import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import {
  creatorPartners,
  dramas,
  episodes,
  dramaLikes,
  dramaComments,
  dramaAdImpressions,
  userInteractions,
  partnerMonthlyRevenues,
} from '../../../db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

function toMs(t: any): number {
  if (!t) return 0;
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return t < 100000000000 ? t * 1000 : t;
  const parsed = new Date(t).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

// Local date key YYYY-MM-DD (WIB UTC+7)
function toWibDateKey(ms: number): string {
  const wib = new Date(ms + 7 * 3600 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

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

    const nowMs = Date.now();
    const nowWib = new Date(nowMs + 7 * 3600 * 1000);
    const todayKey = toWibDateKey(nowMs);

    // Build last 14 days keys (WIB)
    const last14Keys: { key: string; label: string }[] = [];
    for (let i = 13; i >= 0; i--) {
      const ms = nowMs - i * 86400 * 1000;
      const key = toWibDateKey(ms);
      const [, mm, dd] = key.split('-');
      last14Keys.push({ key, label: `${dd} ${MONTH_SHORT_ID[Number(mm) - 1] || mm}` });
    }
    const last7Set = new Set(last14Keys.slice(-7).map((x) => x.key));

    // Selected month range
    let targetYear = nowWib.getUTCFullYear();
    let targetMonth = nowWib.getUTCMonth();
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [y, m] = monthParam.split('-').map(Number);
      if (y >= 2020 && m >= 1 && m <= 12) {
        targetYear = y;
        targetMonth = m - 1;
      }
    }
    const periodStart = new Date(Date.UTC(targetYear, targetMonth, 1) - 7 * 3600 * 1000).getTime();
    const periodEnd = new Date(Date.UTC(targetYear, targetMonth + 1, 1) - 7 * 3600 * 1000).getTime();
    const prevMonthDate = new Date(Date.UTC(targetYear, targetMonth - 1, 1));
    const prevYear = prevMonthDate.getUTCFullYear();
    const prevMonth = prevMonthDate.getUTCMonth();
    const prevMonthStart = new Date(Date.UTC(prevYear, prevMonth, 1) - 7 * 3600 * 1000).getTime();
    const prevMonthEnd = periodStart;
    const activeMonthStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;
    const prevMonthStr = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}`;

    const [allDramas, allEpisodes, allInteractions, allAdImpressions, allLikes, allComments, revMonthRow, revPrevMonthRow] = await Promise.all([
      db.select().from(dramas),
      db.select({ id: episodes.id, dramaId: episodes.dramaId, epNumber: episodes.epNumber, title: episodes.title, views: episodes.views }).from(episodes),
      db.select().from(userInteractions),
      db.select().from(dramaAdImpressions),
      db.select({ dramaId: dramaLikes.dramaId }).from(dramaLikes),
      db.select({ dramaId: dramaComments.dramaId }).from(dramaComments),
      db.select().from(partnerMonthlyRevenues).where(eq(partnerMonthlyRevenues.month, activeMonthStr)).get(),
      db.select().from(partnerMonthlyRevenues).where(eq(partnerMonthlyRevenues.month, prevMonthStr)).get(),
    ]);

    const myDramaIdSet = new Set(allDramas.filter((d) => d.partnerId === partner.id).map((d) => d.id));

    // Count likes & comments per drama
    const likesMap: Record<string, number> = {};
    for (const l of allLikes) {
      if (l.dramaId) likesMap[l.dramaId] = (likesMap[l.dramaId] || 0) + 1;
    }
    const commentsMap: Record<string, number> = {};
    for (const c of allComments) {
      if (c.dramaId) commentsMap[c.dramaId] = (commentsMap[c.dramaId] || 0) + 1;
    }

    // Count views per episode from user_interactions (supports both episode.id and numeric epNumber)
    const epViewsFromInteractions: Record<string, number> = {};
    for (const inter of allInteractions) {
      if (inter.interactionType === 'VIEW_EPISODE' && inter.dramaId && inter.episodeId && myDramaIdSet.has(inter.dramaId)) {
        const key = `${inter.dramaId}::${String(inter.episodeId)}`;
        epViewsFromInteractions[key] = (epViewsFromInteractions[key] || 0) + 1;
      }
    }

    // Group episodes per drama
    const epByDrama: Record<string, { epNumber: number; title: string; views: number }[]> = {};
    for (const ep of allEpisodes) {
      if (!myDramaIdSet.has(ep.dramaId)) continue;
      if (!epByDrama[ep.dramaId]) epByDrama[ep.dramaId] = [];
      const fromId = epViewsFromInteractions[`${ep.dramaId}::${ep.id}`] || 0;
      const fromNum = epViewsFromInteractions[`${ep.dramaId}::${ep.epNumber}`] || 0;
      const bestViews = Math.max(Number(ep.views || 0), fromId + fromNum);
      epByDrama[ep.dramaId].push({
        epNumber: ep.epNumber,
        title: ep.title || `Episode ${ep.epNumber}`,
        views: bestViews,
      });
    }
    for (const k of Object.keys(epByDrama)) {
      epByDrama[k].sort((a, b) => a.epNumber - b.epNumber);
    }

    // Count views across periods + 14-day daily chart for this partner
    const viewsTodayMap: Record<string, number> = {};
    const views7dMap: Record<string, number> = {};
    const viewsMonthMap: Record<string, number> = {};
    const viewsLastMonthMap: Record<string, number> = {};
    const dailyViewsPartner: Record<string, number> = {};
    const dailyAdsPartner: Record<string, number> = {};

    for (const inter of allInteractions) {
      if (inter.interactionType !== 'VIEW_EPISODE' || !inter.dramaId) continue;
      const ms = toMs(inter.createdAt);
      if (!ms) continue;
      const dKey = toWibDateKey(ms);

      if (dKey === todayKey) viewsTodayMap[inter.dramaId] = (viewsTodayMap[inter.dramaId] || 0) + 1;
      if (last7Set.has(dKey)) views7dMap[inter.dramaId] = (views7dMap[inter.dramaId] || 0) + 1;
      if (ms >= periodStart && ms < periodEnd) viewsMonthMap[inter.dramaId] = (viewsMonthMap[inter.dramaId] || 0) + 1;
      if (ms >= prevMonthStart && ms < prevMonthEnd) viewsLastMonthMap[inter.dramaId] = (viewsLastMonthMap[inter.dramaId] || 0) + 1;

      if (myDramaIdSet.has(inter.dramaId)) {
        dailyViewsPartner[dKey] = (dailyViewsPartner[dKey] || 0) + 1;
      }
    }

    type AdCounts = { rewarded: number; interstitial: number; banner: number; total: number };
    const makeCounts = (): AdCounts => ({ rewarded: 0, interstitial: 0, banner: 0, total: 0 });
    const addAd = (map: Record<string, AdCounts>, id: string, adType: string) => {
      if (!map[id]) map[id] = makeCounts();
      if (adType === 'interstitial') map[id].interstitial += 1;
      else if (adType === 'banner') map[id].banner += 1;
      else map[id].rewarded += 1;
      map[id].total += 1;
    };

    const adsTodayMap: Record<string, AdCounts> = {};
    const ads7dMap: Record<string, AdCounts> = {};
    const adsMonthMap: Record<string, AdCounts> = {};
    const adsLastMonthMap: Record<string, AdCounts> = {};
    const adsAllMap: Record<string, AdCounts> = {};

    for (const imp of allAdImpressions) {
      if (!imp.dramaId) continue;
      const t = (imp.adType || 'rewarded').toLowerCase();
      addAd(adsAllMap, imp.dramaId, t);

      const ms = toMs(imp.createdAt);
      if (!ms) continue;
      const dKey = toWibDateKey(ms);
      if (dKey === todayKey) addAd(adsTodayMap, imp.dramaId, t);
      if (last7Set.has(dKey)) addAd(ads7dMap, imp.dramaId, t);
      if (ms >= periodStart && ms < periodEnd) addAd(adsMonthMap, imp.dramaId, t);
      if (ms >= prevMonthStart && ms < prevMonthEnd) addAd(adsLastMonthMap, imp.dramaId, t);

      if (myDramaIdSet.has(imp.dramaId)) {
        dailyAdsPartner[dKey] = (dailyAdsPartner[dKey] || 0) + 1;
      }
    }

    // Global totals for % contribution
    let gViewsToday = 0, gViews7d = 0, gViewsMonth = 0, gViewsLastMonth = 0, gViewsAll = 0;
    let gAdsMonth = 0, gAdsLastMonth = 0;
    for (const d of allDramas) {
      gViewsToday += viewsTodayMap[d.id] || 0;
      gViews7d += views7dMap[d.id] || 0;
      gViewsMonth += viewsMonthMap[d.id] || 0;
      gViewsLastMonth += viewsLastMonthMap[d.id] || 0;
      gViewsAll += Number(d.views || 0);
      gAdsMonth += adsMonthMap[d.id]?.total || 0;
      gAdsLastMonth += adsLastMonthMap[d.id]?.total || 0;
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
        totalEpisodes: d.totalEpisodes || (epByDrama[d.id]?.length || 0),
        likes: likesMap[d.id] || 0,
        comments: commentsMap[d.id] || 0,
        viewsToday: viewsTodayMap[d.id] || 0,
        views7d: views7dMap[d.id] || 0,
        viewsMonth: viewsMonthMap[d.id] || 0,
        viewsLastMonth: viewsLastMonthMap[d.id] || 0,
        viewsAllTime: Number(d.views || 0),
        adsToday: adsTodayMap[d.id] || makeCounts(),
        ads7d: ads7dMap[d.id] || makeCounts(),
        adsMonth: adsMonthMap[d.id] || makeCounts(),
        adsLastMonth: adsLastMonthMap[d.id] || makeCounts(),
        adsAll: adsAllMap[d.id] || makeCounts(),
        episodes: epByDrama[d.id] || [],
      }));

    const sum = (fn: (d: (typeof myDramas)[number]) => number) => myDramas.reduce((acc, d) => acc + fn(d), 0);
    const myViewsToday = sum((d) => d.viewsToday);
    const myViews7d = sum((d) => d.views7d);
    const myViewsMonth = sum((d) => d.viewsMonth);
    const myViewsLastMonth = sum((d) => d.viewsLastMonth);
    const myViewsAll = sum((d) => d.viewsAllTime);
    const myAdsToday = sum((d) => d.adsToday.total);
    const myAds7d = sum((d) => d.ads7d.total);
    const myAdsMonth = sum((d) => d.adsMonth.total);
    const myAdsLastMonth = sum((d) => d.adsLastMonth.total);
    const myAdsAll = sum((d) => d.adsAll.total);
    const totalLikes = sum((d) => d.likes);
    const totalComments = sum((d) => d.comments);

    const pct = (part: number, total: number) => (total > 0 ? Number(((part / total) * 100).toFixed(1)) : 0);

    const calcPayout = (
      revRow: typeof revMonthRow | undefined,
      myViews: number,
      gViews: number,
      myAds: number,
      gAds: number
    ) => {
      if (!revRow || !revRow.totalRevenueRp) {
        return { configured: false, amountRp: 0, poolPct: revRow?.creatorPoolPct ?? 30, updatedAt: null };
      }
      const poolPct = Number(revRow.creatorPoolPct ?? 30);
      const poolRp = Number(revRow.totalRevenueRp || 0) * (poolPct / 100);
      const useAds = revRow.basis === 'ads';
      const num = useAds ? myAds : myViews;
      const den = useAds ? gAds : gViews;
      const amountRp = den > 0 ? Math.round(poolRp * (num / den)) : 0;
      return {
        configured: true,
        amountRp,
        poolPct,
        updatedAt: revRow.updatedAt ? new Date(revRow.updatedAt).toISOString() : null,
      };
    };

    const earningsMonth = calcPayout(revMonthRow, myViewsMonth, gViewsMonth, myAdsMonth, gAdsMonth);
    const earningsLastMonth = calcPayout(revPrevMonthRow, myViewsLastMonth, gViewsLastMonth, myAdsLastMonth, gAdsLastMonth);

    const dailySeries = last14Keys.map(({ key, label }) => ({
      date: key,
      label,
      views: dailyViewsPartner[key] || 0,
      ads: dailyAdsPartner[key] || 0,
    }));

    return NextResponse.json({
      month: activeMonthStr,
      prevMonth: prevMonthStr,
      today: todayKey,
      partner: {
        name: partner.name,
        channelName: partner.channelName,
        channelUrl: partner.channelUrl,
        notes: partner.notes,
      },
      earnings: {
        month: earningsMonth,
        lastMonth: earningsLastMonth,
      },
      stats: {
        dramaCount: myDramas.length,
        viewsToday: myViewsToday,
        views7d: myViews7d,
        viewsMonth: myViewsMonth,
        viewsLastMonth: myViewsLastMonth,
        viewsAllTime: myViewsAll,
        adsToday: myAdsToday,
        ads7d: myAds7d,
        adsMonth: myAdsMonth,
        adsLastMonth: myAdsLastMonth,
        adsAllTime: myAdsAll,
        totalLikes,
        totalComments,
        viewsSharePctToday: pct(myViewsToday, gViewsToday),
        viewsSharePct7d: pct(myViews7d, gViews7d),
        viewsSharePctMonth: pct(myViewsMonth, gViewsMonth),
        viewsSharePctLastMonth: pct(myViewsLastMonth, gViewsLastMonth),
        viewsSharePctAllTime: pct(myViewsAll, gViewsAll),
      },
      dailySeries,
      dramas: myDramas,
    });
  } catch (error) {
    console.error('GET /api/partners/dashboard error:', error);
    return NextResponse.json({ error: 'Gagal memuat dashboard kreator' }, { status: 500 });
  }
}
