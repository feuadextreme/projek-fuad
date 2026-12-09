import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { users, referralBalances, referralClaims } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, bankName, accountNumber, accountHolderName } = body;

    if (!userId || !bankName || !accountNumber || !accountHolderName) {
      return NextResponse.json({ success: false, message: 'Harap lengkapi semua data' }, { status: 400 });
    }

    // Get current balance
    const balanceRecord = await db.select().from(referralBalances).where(eq(referralBalances.userId, userId)).limit(1);
    
    if (balanceRecord.length === 0 || balanceRecord[0].balance < 10000) {
      return NextResponse.json({ success: false, message: 'Saldo tidak cukup (minimal Rp 10.000)' }, { status: 400 });
    }

    const currentBalance = balanceRecord[0].balance || 0;

    // Create claim
    await db.insert(referralClaims).values({
      id: crypto.randomUUID(),
      userId: userId,
      amount: currentBalance,
      bankName: bankName,
      accountNumber: accountNumber,
      accountHolderName: accountHolderName,
      status: 'PENDING'
    });

    // Deduct balance
    await db.update(referralBalances).set({
      balance: 0,
      updatedAt: new Date()
    }).where(eq(referralBalances.userId, userId));

    return NextResponse.json({ success: true, message: 'Pengajuan berhasil' });
  } catch (error) {
    console.error('Referral Claim Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan internal' }, { status: 500 });
  }
}
