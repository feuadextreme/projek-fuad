import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../../db';
import { rewardClaims } from '../../../../db/schema';
import { eq, desc } from 'drizzle-orm';

function ensureRewardClaimsTable() {
  try {
    sqlite.exec(`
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
    console.error("Error ensuring reward_claims:", err);
  }
}

export async function GET() {
  try {
    ensureRewardClaimsTable();
    const claims = await db
      .select()
      .from(rewardClaims)
      .orderBy(desc(rewardClaims.createdAt));

    return NextResponse.json({ success: true, data: claims });
  } catch (error) {
    console.error("GET Admin Claims Error:", error);
    return NextResponse.json({ success: false, message: 'Gagal mengambil data klaim hadiah' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    ensureRewardClaimsTable();
    const body = await request.json();
    const { claimId, status, proofUrl } = body;

    if (!claimId || !status) {
      return NextResponse.json({ success: false, message: 'Data tidak lengkap' }, { status: 400 });
    }

    const updateData: any = { status };
    if (proofUrl !== undefined) {
      updateData.proofUrl = proofUrl;
    }

    await db
      .update(rewardClaims)
      .set(updateData)
      .where(eq(rewardClaims.id, claimId));

    return NextResponse.json({ success: true, message: 'Status klaim hadiah berhasil diperbarui' });
  } catch (error) {
    console.error("PATCH Admin Claims Error:", error);
    return NextResponse.json({ success: false, message: 'Gagal memperbarui status klaim' }, { status: 500 });
  }
}
