import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { weeklyWatchStats, rewardClaims, users } from '../../../db/schema';
import { eq, desc, and } from 'drizzle-orm';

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
  const d = new Date(inputDate);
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
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return getISOWeekStringForDate(d);
}

export async function POST(request: Request) {
  try {
    ensureTables();
    const body = await request.json();
    const { userId, weekId, bankName, accountNumber, accountHolderName } = body;

    if (!userId || !bankName || !accountNumber || !accountHolderName) {
      return NextResponse.json({ success: false, message: 'Semua kolom data rekening wajib diisi!' }, { status: 400 });
    }

    const currentOngoingWeek = getISOWeekString();
    const targetWeek = weekId || getPreviousISOWeekString();

    if (targetWeek === currentOngoingWeek) {
      return NextResponse.json({
        success: false,
        message: 'Klaim gagal: Kompetisi minggu ini masih berlangsung (Senin - Minggu). Pemenang baru dapat mengklaim hadiah setelah minggu berakhir!'
      }, { status: 403 });
    }

    const previousWeekId = getPreviousISOWeekString();
    if (targetWeek !== previousWeekId) {
      return NextResponse.json({
        success: false,
        message: 'Klaim gagal: Batas waktu klaim 7 hari untuk periode minggu tersebut telah berakhir dan dianggap gugur/hangus!'
      }, { status: 403 });
    }

    // Cari calon pemenang: penonton durasi tertinggi YANG tidak gugur dan memenuhi 7 hari checkin
    const allRows = await db
      .select()
      .from(weeklyWatchStats)
      .where(and(
        eq(weeklyWatchStats.weekId, targetWeek),
        eq(weeklyWatchStats.isDisqualified, false)
      ))
      .orderBy(desc(weeklyWatchStats.totalWatchSeconds));

    const topUserByDuration = allRows.length > 0 ? allRows[0] : null;
    const validWinner = topUserByDuration;

    if (!validWinner || validWinner.userId !== userId) {
      return NextResponse.json({
        success: false,
        message: 'Klaim gagal: Hanya akun dengan durasi tonton tertinggi yang berhak memenangkan hadiah!'
      }, { status: 403 });
    }

    const pureWatchSeconds = (validWinner.totalWatchSeconds || 0) - ((validWinner.checkinDaysCount || 0) * 1800);
    if (pureWatchSeconds < 72000) {
      return NextResponse.json({
        success: false,
        message: 'Klaim gagal: Total durasi menonton murni Anda (tanpa bonus check-in) belum mencapai syarat minimal 20 jam dalam minggu tersebut.'
      }, { status: 403 });
    }

    const winnerRow = validWinner;

    // Fetch user profile
    const userRow = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const userName = userRow.length > 0 ? userRow[0].name : 'Pemenang #1';
    const userEmail = userRow.length > 0 ? userRow[0].email : '-';

    const claimId = `CLAIM_${targetWeek}_${userId}_${Date.now()}`;
    await db.insert(rewardClaims).values({
      id: claimId,
      weekId: targetWeek,
      userId,
      userName,
      userEmail,
      totalWatchSeconds: winnerRow.totalWatchSeconds || 0,
      bankName,
      accountNumber,
      accountHolderName,
      amount: 15000,
      status: 'PENDING',
      createdAt: new Date()
    });

    return NextResponse.json({
      success: true,
      message: '🎉 Berhasil! Klaim hadiah Rp 15.000 kamu telah dikirim ke Admin MDTV. Pencairan akan segera diproses!'
    });
  } catch (error) {
    console.error("POST Reward Claim Error:", error);
    return NextResponse.json({ success: false, message: 'Gagal mengirim klaim hadiah' }, { status: 500 });
  }
}
