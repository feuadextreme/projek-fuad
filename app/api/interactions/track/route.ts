import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { userInteractions, dramas, episodes, movies, movieEpisodes } from '../../../db/schema';
import { eq, and, sql, gte } from 'drizzle-orm';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, dramaId, episodeId, interactionType, weight = 1.0, type = 'DRAMA' } = body;

    if (!userId || !dramaId || !interactionType) {
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    }

    const newId = crypto.randomUUID();

    if (type !== 'MOVIE') {
      // Anti-curang / anti-spam: 1 user hanya dihitung maks 1 VIEW_EPISODE per drama+episode dalam 24 jam
      if (interactionType === 'VIEW_EPISODE') {
        const since24h = new Date(Date.now() - 24 * 3600 * 1000);
        const recentViews = await db
          .select({ id: userInteractions.id, episodeId: userInteractions.episodeId })
          .from(userInteractions)
          .where(
            and(
              eq(userInteractions.userId, userId),
              eq(userInteractions.dramaId, dramaId),
              eq(userInteractions.interactionType, 'VIEW_EPISODE'),
              gte(userInteractions.createdAt, since24h)
            )
          );
        const epStr = episodeId ? String(episodeId) : '';
        const alreadyViewedSameEp = recentViews.some((r) => (r.episodeId ? String(r.episodeId) : '') === epStr);
        if (alreadyViewedSameEp) {
          return NextResponse.json({ success: true, deduplicated: true });
        }
      }

      await db.insert(userInteractions).values({
        id: newId,
        userId,
        dramaId,
        episodeId: episodeId || null,
        interactionType,
        weight,
      });
    }

    if (interactionType === 'VIEW_EPISODE') {
      try {
        if (type === 'MOVIE') {
          await db.update(movies)
            .set({ views: sql`COALESCE(${movies.views}, 0) + 1` })
            .where(eq(movies.id, dramaId));
          if (episodeId) {
            await db.update(movieEpisodes)
              .set({ views: sql`COALESCE(${movieEpisodes.views}, 0) + 1` })
              .where(eq(movieEpisodes.id, episodeId));
          }
        } else {
          await db.update(dramas)
            .set({ views: sql`COALESCE(${dramas.views}, 0) + 1` })
            .where(eq(dramas.id, dramaId));
          if (episodeId) {
            const epIdStr = String(episodeId);
            if (/^\d+$/.test(epIdStr)) {
              await db.update(episodes)
                .set({ views: sql`COALESCE(${episodes.views}, 0) + 1` })
                .where(and(eq(episodes.dramaId, dramaId), eq(episodes.epNumber, Number(epIdStr))));
            } else {
              await db.update(episodes)
                .set({ views: sql`COALESCE(${episodes.views}, 0) + 1` })
                .where(eq(episodes.id, epIdStr));
            }
          }
        }
      } catch (e) {
        console.error('Error incrementing views:', e);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error tracking interaction:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
