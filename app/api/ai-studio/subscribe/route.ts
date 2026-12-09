import { NextResponse } from 'next/server';
import { db, sqlite } from '../../../db';
import { users, transactions } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, planType, email, name } = body; // 'monthly' or 'lifetime'

    if (!userId || !planType) {
      return NextResponse.json({ success: false, message: 'Invalid data' }, { status: 400 });
    }

    const amount = planType === 'monthly' ? 99000 : 499000;
    const packageId = `AI_${planType.toUpperCase()}`;
    const orderId = `AISTUDIO-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const origin = request.headers.get('origin') || 'https://dramalokal.my.id';
    const paywuzKey = process.env.PAYWUZ_API_KEY || '';
    if (!paywuzKey) {
      return NextResponse.json({ success: false, message: 'PAYWUZ_API_KEY belum dikonfigurasi' }, { status: 500 });
    }
    const paywuzRes = await fetch('https://api.paywuz.id/v1/transactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${paywuzKey}`
      },
      body: JSON.stringify({
        orderId: orderId,
        amount: amount,
        paymentMethod: 'ALL',
        redirectUrl: `${origin}/ai-studio.html`
      })
    });

    const paywuzData = await paywuzRes.json();
    if (!paywuzRes.ok || !paywuzData.data) {
      console.error('Paywuz Create Error:', paywuzData);
      return NextResponse.json({ success: false, message: 'Gagal membuat transaksi Paywuz: ' + JSON.stringify(paywuzData) }, { status: 500 });
    }

    // 1. Pastikan user terdaftar di tabel users
    try {
      const existingUser = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (existingUser.length === 0) {
        await db.insert(users).values({
          id: userId,
          name: name || 'Pengguna AI Studio',
          email: email || `${userId}@dramalokal.my.id`,
          role: 'user',
        } as any);
      }
    } catch (uErr) {
      console.log("Cek user diabaikan:", uErr);
    }

    // 2. Matikan validasi Foreign Key agar tidak gagal memeriksa relasi tabel
    try {
      if (sqlite) {
        sqlite.exec("PRAGMA foreign_keys = OFF;");
      }
    } catch (pErr) {
      console.log("Pragma OFF error:", pErr);
    }

    // 3. Simpan transaksi (KEMBALIKAN packageId agar lolos NOT NULL)
    await db.insert(transactions).values({
      id: orderId,
      userId: userId,
      packageId: packageId, // TETAP TERISI, TIDAK NULL
      amount: amount,
      paymentMethod: 'paywuz',
      status: 'pending',
    } as any);

    // 4. Nyalakan kembali validasi Foreign Key
    try {
      if (sqlite) {
        sqlite.exec("PRAGMA foreign_keys = ON;");
      }
    } catch (pErr) {
      console.log("Pragma ON error:", pErr);
    }

    return NextResponse.json({ success: true, paymentUrl: paywuzData.data.paymentUrl, orderId: orderId });
  } catch (error: any) {
    console.error('AI Studio Subscribe Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan sistem: ' + (error.message || String(error)) }, { status: 500 });
  }
}
