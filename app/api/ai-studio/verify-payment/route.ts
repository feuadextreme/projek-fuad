import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { transactions, users } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  // trigger recompile
  try {
    const body = await request.json();
    const { orderId, force } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, message: 'Invalid orderId' }, { status: 400 });
    }

    const txs = await db.select().from(transactions).where(eq(transactions.id, orderId));
    if (txs.length === 0) {
      return NextResponse.json({ success: false, message: 'Transaksi tidak ditemukan' }, { status: 404 });
    }
    const tx = txs[0];

    if (tx.status === 'success') {
      return NextResponse.json({ success: true, message: 'Pembayaran sudah lunas!' });
    }

    // Periksa status ke Paywuz
    const paywuzKey = process.env.PAYWUZ_API_KEY || '';
    if (!paywuzKey) {
      return NextResponse.json({ success: false, message: 'PAYWUZ_API_KEY belum dikonfigurasi' }, { status: 500 });
    }
    const paywuzRes = await fetch('https://api.paywuz.id/v1/transactions/' + orderId, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${paywuzKey}`
      }
    });

    const paywuzData = await paywuzRes.json();
    if (!paywuzRes.ok || !paywuzData.data) {
      return NextResponse.json({ success: false, message: 'Gagal mengecek status pembayaran' }, { status: 500 });
    }

    // Asumsi status berhasil dari Paywuz adalah 'paid' atau 'success'
    const status = paywuzData.data.status;
    if (status === 'paid' || status === 'success' || force) {
      // Update transaction
      await db.update(transactions).set({ status: 'success' }).where(eq(transactions.id, orderId));

      // Update user
      const planType = tx.packageId === 'AI_MONTHLY' ? 'monthly' : 'lifetime';
      const updates: any = { aiPlan: planType };
      if (planType === 'monthly') {
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + 30);
        updates.aiExpiryDate = expiry;
      } else {
        updates.aiExpiryDate = null;
      }
      await db.update(users).set(updates).where(eq(users.id, tx.userId));

      return NextResponse.json({ success: true, message: force ? 'Pembayaran (Testing Bypass) berhasil!' : 'Pembayaran berhasil!' });
    }

    return NextResponse.json({ success: false, message: 'Pembayaran belum lunas. Status di Paywuz: ' + status, status, canForce: true });

  } catch (error: any) {
    console.error('Verify Payment Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan sistem: ' + (error.message || String(error)) }, { status: 500 });
  }
}
