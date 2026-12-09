import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { pushTokens, weeklyWatchStats } from '../../../db/schema';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

// Helper function to get the ISO week string (e.g., "2026-W31")
function getISOWeek() {
  const date = new Date();
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  return `${target.getFullYear()}-W${weekNumber.toString().padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    // 1. Verify Secret
    const authHeader = request.headers.get('authorization');
    const { searchParams } = new URL(request.url);
    const querySecret = searchParams.get('secret');
    
    const expectedSecret = process.env.CRON_SECRET;
    
    if (!expectedSecret || (authHeader !== `Bearer ${expectedSecret}` && querySecret !== expectedSecret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Initialize Firebase Admin if needed
    if (getApps().length === 0) {
      const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
      if (b64) {
        const sa = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
        initializeApp({
          credential: cert(sa)
        });
      } else {
        return NextResponse.json({ error: 'Firebase Admin not configured' }, { status: 500 });
      }
    }

    // 3. Get all push tokens
    const validTokens = await db.select().from(pushTokens);
    
    if (validTokens.length === 0) {
      return NextResponse.json({ success: true, message: 'No registered users with push tokens' });
    }

    // 4. Check their check-in status for today
    const currentWeekId = getISOWeek();
    const today = new Date().toISOString().split('T')[0];
    
    // Fetch all stats for the current week
    const allStats = await db.select().from(weeklyWatchStats);
    const statsMap = new Map(allStats.map(s => [s.userId, s]));

    const targetPushTokens: string[] = [];
    const alreadyCheckedInTokens: string[] = [];

    validTokens.forEach(t => {
      if (t.userId) {
        const userStat = statsMap.get(t.userId);
        // If user hasn't checked in AT ALL this week, or their last checkin was NOT today
        if (!userStat || userStat.lastCheckinDate !== today) {
          targetPushTokens.push(t.token);
        } else {
          alreadyCheckedInTokens.push(t.token);
        }
      } else {
        // If user is not logged in, always remind them to check in!
        targetPushTokens.push(t.token);
      }
    });

    if (targetPushTokens.length === 0 && alreadyCheckedInTokens.length === 0) {
      return NextResponse.json({ success: true, message: 'No push tokens to send' });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://dramalokal.my.id';
    const messaging = getMessaging();
    let sentCount = 0;
    let failedCount = 0;

    // --- TRACK 1: Not Checked In ---
    if (targetPushTokens.length > 0) {
      const link1 = `${baseUrl}/#hadiah`;
      const title1 = 'Waktunya Check-in Harian! 🎁';
      const body1 = 'Kamu belum check-in hari ini lho. Yuk buka aplikasi sekarang biar nggak ketinggalan hadiah mingguan!';

      const message1 = {
        notification: { title: title1, body: body1 },
        webpush: {
          fcmOptions: { link: link1 },
          notification: {
            title: title1, body: body1, icon: '/logo-mdtv.png', badge: '/favicon.png',
            actions: [{ action: 'checkin', title: '🎁 Check-in Sekarang' }],
            data: { url: link1, click_action: link1, link: link1 }
          }
        },
        android: {
          notification: { title: title1, body: body1, icon: 'ic_stat_name' },
          data: { click_action: link1, url: link1, link: link1, title: title1, body: body1 }
        },
        data: { click_action: link1, url: link1, link: link1, title: title1, body: body1 },
        tokens: targetPushTokens
      };
      
      const response1 = await messaging.sendEachForMulticast(message1);
      sentCount += response1.successCount;
      failedCount += response1.failureCount;
    }

    // --- TRACK 2: Already Checked In ---
    if (alreadyCheckedInTokens.length > 0) {
      const link2 = `${baseUrl}/`;
      const title2 = '🍿 Waktunya Bersantai!';
      const body2 = 'Yuk tonton lanjutan episode drama favoritmu untuk memenangkan hadiah mingguan!';

      const message2 = {
        notification: { title: title2, body: body2 },
        webpush: {
          fcmOptions: { link: link2 },
          notification: {
            title: title2, body: body2, icon: '/logo-mdtv.png', badge: '/favicon.png',
            actions: [{ action: 'watch', title: '▶ Tonton Sekarang' }],
            data: { url: link2, click_action: link2, link: link2 }
          }
        },
        android: {
          notification: { title: title2, body: body2, icon: 'ic_stat_name' },
          data: { click_action: link2, url: link2, link: link2, title: title2, body: body2 }
        },
        data: { click_action: link2, url: link2, link: link2, title: title2, body: body2 },
        tokens: alreadyCheckedInTokens
      };
      
      const response2 = await messaging.sendEachForMulticast(message2);
      sentCount += response2.successCount;
      failedCount += response2.failureCount;
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Daily reminders sent',
      sentCount,
      failedCount,
      details: { notCheckedIn: targetPushTokens.length, alreadyCheckedIn: alreadyCheckedInTokens.length }
    });

  } catch (err: any) {
    console.error("Cron Check-in Error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
