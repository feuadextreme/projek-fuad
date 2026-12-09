import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { adViews, users, episodes, dramas } from '../../../db/schema';
import { eq } from 'drizzle-orm';

function ensureAdViewsTable() {
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS ad_views (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        episode_id TEXT,
        created_at INTEGER
      );
    `);
  } catch (err) {
    console.error("Error ensuring ad_views table:", err);
  }
}

export async function POST(request: Request) {
  try {
    ensureAdViewsTable();
    const body = await request.json();
    const { userId, episodeId } = body;

    const finalUserId = userId || 'guest';
    if (finalUserId === 'web_visitor') return NextResponse.json({ success: true, message: 'Ignored web_visitor' });
    const finalEpisodeId = episodeId || 'general';

    // 1. Ensure dummy user exists to prevent FK violation
    const existingUser = await db.select().from(users).where(eq(users.id, finalUserId)).limit(1);
    if (existingUser.length === 0) {
      await db.insert(users).values({
        id: finalUserId,
        name: finalUserId === 'guest' ? 'Guest User' : 'Unknown',
        email: finalUserId === 'guest' ? 'guest@mdtv.local' : `${finalUserId}@mdtv.local`
      });
    }

    // 2. Ensure dummy drama exists
    const existingDrama = await db.select().from(dramas).where(eq(dramas.id, 'dummy_drama')).limit(1);
    if (existingDrama.length === 0) {
      await db.insert(dramas).values({
        id: 'dummy_drama',
        title: 'System Dummy Drama',
        status: 'PUBLISHED'
      });
    }

    // 3. Ensure dummy episode exists to prevent FK violation
    const existingEpisode = await db.select().from(episodes).where(eq(episodes.id, finalEpisodeId)).limit(1);
    if (existingEpisode.length === 0) {
      await db.insert(episodes).values({
        id: finalEpisodeId,
        dramaId: 'dummy_drama',
        epNumber: 0,
        title: finalEpisodeId === 'rewarded_ad' ? 'Rewarded Ad' : 'General Ad',
        playbackUrl: '',
        durationSec: 0
      });
    }

    const newId = 'adv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    await db.insert(adViews).values({
      id: newId,
      userId: finalUserId,
      episodeId: finalEpisodeId,
      createdAt: new Date()
    });

    return NextResponse.json({ success: true, message: 'Ad view recorded successfully', id: newId });
  } catch (err: any) {
    console.error("POST /api/ads/record-view error:", err);
    return NextResponse.json({ success: false, message: 'Failed to record ad view' }, { status: 500 });
  }
}
