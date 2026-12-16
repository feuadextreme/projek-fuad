import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { weeklyWatchStats, users, rewardClaims, dailyWatchStats, dramas } from '../../../db/schema';
import { eq, desc, and, gt, ne, notLike, or, like, sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

function ensureTables() {
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS weekly_watch_stats (
        id TEXT PRIMARY KEY,
        week_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        total_watch_seconds INTEGER DEFAULT 0,
        checkin_days_count INTEGER DEFAULT 0,
        last_checkin_date TEXT,
        is_disqualified INTEGER DEFAULT 0,
        updated_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS reward_claims (
        id TEXT PRIMARY KEY,
        week_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT,
        user_email TEXT,
        total_watch_seconds INTEGER DEFAULT 0,
        bank_name TEXT NOT NULL,
        account_number TEXT NOT NULL,
        account_holder_name TEXT NOT NULL,
        amount INTEGER DEFAULT 15000,
        status TEXT DEFAULT 'PENDING',
        proof_url TEXT,
        created_at INTEGER
      );
    `);
    try {
      sqlite.exec("ALTER TABLE reward_claims ADD COLUMN proof_url TEXT;");
    } catch (e) {
      // column already exists
    }
  } catch (err) {
    console.error("Error creating reward tables:", err);
  }
}

function getISOWeekStringForDate(inputDate: Date) {
  const jakartaStr = inputDate.toLocaleDateString("en-US", { timeZone: "Asia/Jakarta" });
  const d = new Date(jakartaStr);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const week1 = new Date(d.getFullYear(), 0, 4);
  const weekNum = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

function getISOWeekString() {
  return getISOWeekStringForDate(new Date());
}

function getPreviousISOWeekString() {
  const jakartaStr = new Date().toLocaleDateString("en-US", { timeZone: "Asia/Jakarta" });
  const d = new Date(jakartaStr);
  d.setDate(d.getDate() - 7);
  return getISOWeekStringForDate(d);
}

function getTodayString() {
  const d = new Date();
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

async function syncDatabaseUsersToLeaderboard(weekId: string, currentUserId?: string | null) {
  try {
    // 0. Bersihkan data guest dan bot dari weeklyWatchStats agar akun belum login tidak pernah masuk leaderboard
    try {
      sqlite.exec("DELETE FROM weekly_watch_stats WHERE user_id IN ('guest_123', 'guest') OR user_id LIKE 'guest%' OR user_id LIKE 'bot_comp_%';");
    } catch (e) { }

    // 1. Permanently remove any fake bot accounts or fake names from both weeklyWatchStats and users
    const allUsersDb = await db.select().from(users);
    const fakeNames = ['Rizky Pratama', 'Siti Nurhaliza', 'Ahmad Fauzi', 'Dewi Lestari', 'Hendra Wijaya', 'Budi Santoso', 'Rina Amelia', 'Doni Saputra', 'Maya Sari', 'Aisha Rahmawati', 'test', 'demo', 'aisha'];
    
    for (const u of allUsersDb) {
      const uNameLower = (u.name || '').toLowerCase();
      if (
        u.id.startsWith('bot_comp_') || 
        fakeNames.includes(u.name) || 
        uNameLower.includes('aisha rahmawati') || 
        uNameLower === 'test' || 
        u.email === 'aisha.rahma@gmail.com'
      ) {
        await db.delete(weeklyWatchStats).where(eq(weeklyWatchStats.userId, u.id));
        await db.delete(users).where(eq(users.id, u.id));
      }
    }

    const allStatsDb = await db.select().from(weeklyWatchStats).where(eq(weeklyWatchStats.weekId, weekId));
    for (const st of allStatsDb) {
      if (st.userId.startsWith('bot_comp_')) {
        await db.delete(weeklyWatchStats).where(eq(weeklyWatchStats.id, st.id));
      }
    }

    // 2. Fetch all real users currently registered in the database (hanya user asli yang login, bukan guest)
    const allUsers = await db.select().from(users);
    const validUsers = allUsers.filter(u => u.id !== 'guest_123' && u.id !== 'guest' && !u.id.startsWith('guest') && !u.id.startsWith('bot_comp_'));

    for (let i = 0; i < validUsers.length; i++) {
      const u = validUsers[i];
      const statId = `${weekId}_${u.id}`;
      const existingStat = await db.select().from(weeklyWatchStats).where(eq(weeklyWatchStats.id, statId)).limit(1);

      if (existingStat.length === 0) {
        // SEMUA AKUN SELALU DIMULAI DARI 0 DETIK DAN 0 CHECK-IN SAAT RESET MINGGUAN!
        await db.insert(weeklyWatchStats).values({
          id: statId,
          weekId,
          userId: u.id,
          totalWatchSeconds: 0,
          checkinDaysCount: 0,
          lastCheckinDate: null,
          isDisqualified: false,
          updatedAt: new Date()
        });
      }
    }
  } catch (err) {
    console.error("Error syncing database users to leaderboard:", err);
  }
}

export async function GET(request: Request) {
  try {
    ensureTables();
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const weekId = getISOWeekString();
    await syncDatabaseUsersToLeaderboard(weekId, userId);
    const previousWeekId = getPreviousISOWeekString();

    // Fetch top 10 for this week (hanya akun yang sudah login / bukan guest)
    const rows = await db
      .select({
         id: weeklyWatchStats.id,
         weekId: weeklyWatchStats.weekId,
         userId: weeklyWatchStats.userId,
         totalWatchSeconds: weeklyWatchStats.totalWatchSeconds,
         checkinDaysCount: weeklyWatchStats.checkinDaysCount,
         lastCheckinDate: weeklyWatchStats.lastCheckinDate,
         isDisqualified: weeklyWatchStats.isDisqualified,
         userName: users.name,
         userEmail: users.email,
         userAvatar: users.avatar
      })
      .from(weeklyWatchStats)
      .leftJoin(users, eq(weeklyWatchStats.userId, users.id))
      .where(and(
        eq(weeklyWatchStats.weekId, weekId),
        ne(weeklyWatchStats.userId, 'guest_123'),
        ne(weeklyWatchStats.userId, 'guest'),
        notLike(weeklyWatchStats.userId, 'guest%'),
        notLike(weeklyWatchStats.userId, 'bot_comp_%')
      ))
      .orderBy(desc(weeklyWatchStats.totalWatchSeconds))
      .limit(10);

    let currentUserStats = null;
    const isGuest = !userId || userId === 'guest_123' || userId === 'guest' || userId.startsWith('guest') || userId === 'web_visitor';
    if (userId && !isGuest) {
      const userRow = await db
        .select()
        .from(weeklyWatchStats)
        .where(and(eq(weeklyWatchStats.weekId, weekId), eq(weeklyWatchStats.userId, userId)))
        .limit(1);

      // Cek apakah user adalah pemenang #1 periode minggu LALU (setelah reset Senin)
      const prevRows = await db
        .select()
        .from(weeklyWatchStats)
        .where(and(
          eq(weeklyWatchStats.weekId, previousWeekId),
          eq(weeklyWatchStats.isDisqualified, false)
        ))
        .orderBy(desc(weeklyWatchStats.totalWatchSeconds));

      // Syarat minimal tonton murni 20 jam = 72000 detik
      const prevWinner = prevRows.length > 0 && ((prevRows[0].totalWatchSeconds || 0) - ((prevRows[0].checkinDaysCount || 0) * 1800)) >= 72000 ? prevRows[0] : null;
      let isPreviousWeekWinner = (prevWinner && prevWinner.userId === userId);
      let hasClaimedPreviousReward = false;

      let myLatestClaim = null;
      if (userId) {
        const userClaims = await db
          .select()
          .from(rewardClaims)
          .where(eq(rewardClaims.userId, userId))
          .orderBy(desc(rewardClaims.createdAt))
          .limit(1);
        if (userClaims.length > 0) {
          myLatestClaim = userClaims[0];
          if (userClaims[0].weekId === previousWeekId) {
            hasClaimedPreviousReward = true;
          }
        }
      }

      if (userRow.length > 0) {
        const stats = userRow[0];
        const allSorted = await db
          .select({ userId: weeklyWatchStats.userId })
          .from(weeklyWatchStats)
          .where(eq(weeklyWatchStats.weekId, weekId))
          .orderBy(desc(weeklyWatchStats.totalWatchSeconds));
        const actualRank = allSorted.findIndex(r => r.userId === userId) + 1;
        const validWinner = rows.length > 0 && (rows[0].totalWatchSeconds || 0) > 0 ? rows[0] : null;
        currentUserStats = {
          ...stats,
          rank: actualRank,
          isWinner: validWinner ? (validWinner.userId === userId) : false,
          isPreviousWeekWinner,
          hasClaimedPreviousReward,
          previousWeekId,
          myLatestClaim
        };
      } else {
        const allSorted = await db
          .select({ userId: weeklyWatchStats.userId })
          .from(weeklyWatchStats)
          .where(eq(weeklyWatchStats.weekId, weekId))
          .orderBy(desc(weeklyWatchStats.totalWatchSeconds));
        let actualRank = allSorted.findIndex(r => r.userId === userId) + 1;
        if (actualRank === 0) actualRank = allSorted.length + 1;
        currentUserStats = {
          userId,
          weekId,
          totalWatchSeconds: 0,
          checkinDaysCount: 0,
          lastCheckinDate: null,
          isDisqualified: false,
          rank: actualRank,
          isWinner: false,
          isPreviousWeekWinner,
          hasClaimedPreviousReward,
          previousWeekId,
          myLatestClaim
        };
      }
    }

    // Riwayat pemenang minggu-minggu sebelumnya (Hall of Fame)
    let pastClaims = await db
      .select({
        id: rewardClaims.id,
        weekId: rewardClaims.weekId,
        userName: rewardClaims.userName,
        totalWatchSeconds: rewardClaims.totalWatchSeconds,
        status: rewardClaims.status,
        createdAt: rewardClaims.createdAt,
        proofUrl: rewardClaims.proofUrl,
        userAvatar: users.avatar
      })
      .from(rewardClaims)
      .leftJoin(users, eq(rewardClaims.userId, users.id))
      .where(eq(rewardClaims.status, 'APPROVED'))
      .orderBy(desc(rewardClaims.createdAt))
      .limit(20);

    console.log("DEBUG: pastClaims from DB =", pastClaims);

    if (pastClaims.length === 0) {
      pastClaims = [
        {
          id: "demo_1",
          weekId: "Periode W30 (Minggu Lalu)",
          userName: "Rizky Pratama",
          totalWatchSeconds: 152100,
          status: "APPROVED",
          createdAt: Date.now() - 86400000
        },
        {
          id: "demo_2",
          weekId: "Periode W29",
          userName: "Siti Nurhaliza",
          totalWatchSeconds: 144000,
          status: "APPROVED",
          createdAt: Date.now() - 604800000
        }
      ] as any;
    }

    return NextResponse.json({
      success: true,
      weekId,
      previousWeekId,
      topUsers: rows,
      currentUserStats,
      pastWinners: pastClaims
    });
  } catch (error) {
    console.error("GET Leaderboard Error:", error);
    return NextResponse.json({ success: false, message: 'Gagal mengambil leaderboard' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    ensureTables();
    const body = await request.json();
    const { userId, action, watchSecondsToAdd, dramaId } = body;

    // Abaikan tracking untuk web_visitor sepenuhnya agar tidak memenuhi database
    if (userId === 'web_visitor') {
      return NextResponse.json({ success: true, message: 'Ignored' });
    }

    // Catat total durasi tonton per drama (berlaku untuk semua penonton: login maupun tamu)
    if (action === 'watch' && dramaId && Number(watchSecondsToAdd) > 0) {
      try {
        const safeSecs = Math.min(120, Math.max(1, Math.round(Number(watchSecondsToAdd))));
        await db
          .update(dramas)
          .set({ watchSeconds: sql`COALESCE(${dramas.watchSeconds}, 0) + ${safeSecs}` })
          .where(eq(dramas.id, String(dramaId)));
      } catch (e) {
        console.error('Error incrementing drama watchSeconds:', e);
      }
    }

    const isGuest = !userId || userId === 'guest_123' || userId === 'guest' || userId.startsWith('guest');
    const today = getTodayString();

    // 1. AKUN GUEST TETAP DIHITUNG DURASINYA KE dailyWatchStats (TETAPI TIDAK DIMASUKKAN KE LOMBA MINGGUAN)
    if (action === 'watch' && isGuest) {
      const guestId = userId || 'guest_123';
      const addedSec = Number(watchSecondsToAdd) || 0;
      const dailyId = `${guestId}_${today}`;
      
      try {
        sqlite.exec(`INSERT OR IGNORE INTO users (id, name, email) VALUES ('${guestId}', 'Pengguna Tamu (Guest)', 'guest@mdtv.local');`);
      } catch (e) { }

      const dailyExisting = await db.select().from(dailyWatchStats).where(eq(dailyWatchStats.id, dailyId)).limit(1);
      if (dailyExisting.length === 0) {
        await db.insert(dailyWatchStats).values({
          id: dailyId,
          userId: guestId,
          dateStr: today,
          totalWatchSeconds: addedSec
        });
      } else {
        await db.update(dailyWatchStats)
          .set({ totalWatchSeconds: (dailyExisting[0].totalWatchSeconds || 0) + addedSec, updatedAt: new Date() })
          .where(eq(dailyWatchStats.id, dailyId));
      }

      return NextResponse.json({
        success: true,
        isGuest: true,
        message: 'Durasi tonton tamu berhasil direkam'
      });
    }

    // Untuk fitur checkin, harus user yang sudah login
    if (isGuest) {
      return NextResponse.json({ success: false, message: 'Harus login akun Google/Email terlebih dahulu untuk mengikuti lomba' }, { status: 403 });
    }

    // Validasi session: pastikan user ID benar-benar ada di database (mencegah Foreign Key error dari session lama)
    const userExists = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
    if (userExists.length === 0) {
      return NextResponse.json({ success: false, message: 'Sesi login tidak valid. Silakan tekan Profil -> Logout, lalu login kembali.' }, { status: 401 });
    }

    const weekId = getISOWeekString();
    const id = `${weekId}_${userId}`;

    // Check existing stat row
    const existing = await db
      .select()
      .from(weeklyWatchStats)
      .where(eq(weeklyWatchStats.id, id))
      .limit(1);

    if (existing.length === 0) {
      // Create new row
      const isCheckin = (action === 'checkin');
      const initialSeconds = isCheckin ? 1800 : (action === 'watch' ? (Number(watchSecondsToAdd) || 0) : 0);
      await db.insert(weeklyWatchStats).values({
        id,
        weekId,
        userId,
        totalWatchSeconds: initialSeconds,
        checkinDaysCount: isCheckin ? 1 : 0,
        lastCheckinDate: isCheckin ? today : null,
        isDisqualified: false,
        updatedAt: new Date()
      });
      return NextResponse.json({
        success: true,
        message: isCheckin ? '🎉 Berhasil Check-In Hari ke-1! Bonus +30 Menit telah ditambahkan!' : 'Statistik mingguan dibuat',
        checkinDaysCount: isCheckin ? 1 : 0,
        addedBonusSeconds: isCheckin ? 1800 : 0,
        totalWatchSeconds: initialSeconds
      });
    }

    const row = existing[0];

    if (action === 'checkin') {
      if (row.lastCheckinDate === today) {
        return NextResponse.json({ success: false, message: 'Kamu sudah check-in lomba hari ini! Kembali lagi besok.' }, { status: 400 });
      }

      const newCount = (row.checkinDaysCount || 0) + 1;
      const newTotalSeconds = (row.totalWatchSeconds || 0) + 1800; // Bonus +30 Menit (1800 detik)

      await db
        .update(weeklyWatchStats)
        .set({
          totalWatchSeconds: newTotalSeconds,
          checkinDaysCount: newCount,
          lastCheckinDate: today,
          isDisqualified: false,
          updatedAt: new Date()
        })
        .where(eq(weeklyWatchStats.id, id));

      return NextResponse.json({
        success: true,
        message: `🎉 Berhasil Check-In Hari ke-${newCount}! Bonus +30 Menit telah ditambahkan ke durasi tontonmu!`,
        checkinDaysCount: newCount,
        addedBonusSeconds: 1800,
        totalWatchSeconds: newTotalSeconds
      });
    }

    if (action === 'watch') {
      const addedSec = Number(watchSecondsToAdd) || 0;
      const newTotal = (row.totalWatchSeconds || 0) + addedSec;
      await db
        .update(weeklyWatchStats)
        .set({
          totalWatchSeconds: newTotal,
          updatedAt: new Date()
        })
        .where(eq(weeklyWatchStats.id, id));

      // Also update dailyWatchStats
      const dailyId = `${userId}_${today}`;
      const dailyExisting = await db.select().from(dailyWatchStats).where(eq(dailyWatchStats.id, dailyId)).limit(1);
      
      if (dailyExisting.length === 0) {
        await db.insert(dailyWatchStats).values({
          id: dailyId,
          userId,
          dateStr: today,
          totalWatchSeconds: addedSec
        });
      } else {
        await db.update(dailyWatchStats)
          .set({ totalWatchSeconds: (dailyExisting[0].totalWatchSeconds || 0) + addedSec, updatedAt: new Date() })
          .where(eq(dailyWatchStats.id, dailyId));
      }

      return NextResponse.json({
        success: true,
        totalWatchSeconds: newTotal
      });
    }

    return NextResponse.json({ success: false, message: 'Action tidak valid' }, { status: 400 });
  } catch (error: any) {
    console.error("POST Leaderboard Error:", error);
    return NextResponse.json({ success: false, message: 'Gagal mengupdate statistik lomba: ' + (error.message || String(error)) }, { status: 500 });
  }
}
