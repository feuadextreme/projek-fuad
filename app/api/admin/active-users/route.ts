import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { activeSessions } from '../../../db/schema';
import { gt } from 'drizzle-orm';

export async function GET(req: Request) {
  try {
    // An active session is one that sent a heartbeat in the last 1 minute (60000 ms)
    // Wait, Drizzle mode 'timestamp' might store as milliseconds or seconds. Let's just fetch all and filter in JS if small, 
    // or use raw SQL.
    const oneMinuteAgo = new Date(Date.now() - 60000);

    // Using raw SQL to avoid Drizzle timestamp/timestamp_ms mapping confusion
    const activeUsersListRaw = sqlite.prepare("SELECT user_id as userId, user_name as userName, user_avatar as userAvatar, platform, current_activity as currentActivity, ads_reward as adsReward, ads_interstitial as adsInterstitial, ads_banner as adsBanner, last_heartbeat_at as lastHeartbeatAt FROM active_sessions").all() as any[];

    // Filter active users based on lastHeartbeatAt
    const activeUsersList = activeUsersListRaw.filter(user => {
      // Drizzle timestamp mode could be seconds or ms. If it's 10 digits, it's seconds.
      const ms = user.lastHeartbeatAt > 9999999999 ? user.lastHeartbeatAt : user.lastHeartbeatAt * 1000;
      return ms > Date.now() - 60000;
    }).map(user => {
      user.lastHeartbeatAt = new Date(user.lastHeartbeatAt > 9999999999 ? user.lastHeartbeatAt : user.lastHeartbeatAt * 1000);
      return user;
    });


    // Calculate DAU / MAU stats
    let stats = {
      today: 0,
      thisMonth: 0,
      lastMonth: 0
    };

    try {
      const now = new Date();

      const todayStr = now.toISOString().split('T')[0];
      const thisMonthStr = todayStr.substring(0, 7); // YYYY-MM

      const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonthStr = lastMonthDate.toISOString().split('T')[0].substring(0, 7);

      const todayCount = sqlite.prepare("SELECT COUNT(DISTINCT userId) as c FROM user_activity_logs WHERE date = ?").get(todayStr) as { c: number } | undefined;
      const thisMonthCount = sqlite.prepare("SELECT COUNT(DISTINCT userId) as c FROM user_activity_logs WHERE date LIKE ?").get(`${thisMonthStr}%`) as { c: number } | undefined;
      const lastMonthCount = sqlite.prepare("SELECT COUNT(DISTINCT userId) as c FROM user_activity_logs WHERE date LIKE ?").get(`${lastMonthStr}%`) as { c: number } | undefined;

      stats = {
        today: todayCount?.c || 0,
        thisMonth: thisMonthCount?.c || 0,
        lastMonth: lastMonthCount?.c || 0,
      };
    } catch (e) {
      console.error('Stats query error:', e);
    }

    return NextResponse.json({ success: true, activeUsers: activeUsersList, stats });
  } catch (error) {
    console.error('Active Users GET Error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}

