import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { activeSessions, userActivityLogs } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { userId, userName, userAvatar, platform, currentActivity, adsReward, adsInterstitial, adsBanner } = body;

    if (!userId) {
      return NextResponse.json({ success: false, message: 'User ID is required' }, { status: 400 });
    }

    // Upsert active session
    await db.insert(activeSessions).values({
      userId,
      userName: userName || 'Unknown',
      userAvatar: userAvatar || '',
      platform: platform || 'web',
      currentActivity: currentActivity || 'Beranda',
      adsReward: adsReward || 0,
      adsInterstitial: adsInterstitial || 0,
      adsBanner: adsBanner || 0,
      lastHeartbeatAt: new Date(),
    }).onConflictDoUpdate({
      target: activeSessions.userId,
      set: {
        userName: userName || 'Unknown',
        userAvatar: userAvatar || '',
        platform: platform || 'web',
        currentActivity: currentActivity || 'Beranda',
        adsReward: adsReward || 0,
        adsInterstitial: adsInterstitial || 0,
        adsBanner: adsBanner || 0,
        lastHeartbeatAt: new Date(),
      }
    });

    // Track Daily Active User
    const today = new Date().toISOString().split('T')[0];
    try {
      sqlite.prepare(`INSERT OR IGNORE INTO user_activity_logs (userId, date) VALUES (?, ?)`).run(userId, today);
    } catch(e) {
      console.error('DAU tracking error:', e);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Heartbeat Error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error', error: error.message, stack: error.stack }, { status: 500 });
  }
}
