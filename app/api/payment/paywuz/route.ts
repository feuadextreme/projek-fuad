import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { transactions, users, subscriptionPlans } from '../../../db/schema';
import { eq } from 'drizzle-orm';

const PAYWUZ_API_KEY = process.env.PAYWUZ_API_KEY || '';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, packageId, paymentMethodCode } = body;

    if (!userId || !packageId || !paymentMethodCode) {
      return NextResponse.json({ success: false, message: 'Data tidak lengkap' }, { status: 400 });
    }

    if (!PAYWUZ_API_KEY) {
      return NextResponse.json({ success: false, message: 'PAYWUZ_API_KEY belum dikonfigurasi' }, { status: 500 });
    }

    // Ambil data paket dari database untuk mendapatkan harga yang valid
    const plans = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, packageId));
    if (plans.length === 0) {
      return NextResponse.json({ success: false, message: 'Paket tidak ditemukan' }, { status: 404 });
    }
    const plan = plans[0];

    // Cek apakah user ada
    const userList = await db.select().from(users).where(eq(users.id, userId));
    if (userList.length === 0) {
      return NextResponse.json({ success: false, message: 'User tidak ditemukan' }, { status: 404 });
    }

    // Generate Order ID (kombinasi unik)
    const orderId = `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Panggil Paywuz API untuk membuat transaksi
    const paywuzRes = await fetch('https://api.paywuz.id/v1/transactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${PAYWUZ_API_KEY}`
      },
      body: JSON.stringify({
        orderId: orderId,
        amount: plan.price,
        paymentMethod: paymentMethodCode
      })
    });

    const paywuzData = await paywuzRes.json();

    if (!paywuzRes.ok || !paywuzData.data) {
      console.error('Paywuz Error:', paywuzData);
      return NextResponse.json({ success: false, message: 'Gagal menghubungi server pembayaran', details: paywuzData }, { status: 500 });
    }

    // Simpan transaksi di database kita dengan status pending
    await db.insert(transactions).values({
      id: orderId,
      userId: userId,
      packageId: packageId,
      amount: plan.price,
      paymentMethod: paymentMethodCode,
      status: 'pending'
    });

    // Kembalikan URL pembayaran dari Paywuz ke frontend
    return NextResponse.json({
      success: true,
      paymentUrl: paywuzData.data.paymentUrl
    });

  } catch (error) {
    console.error('Payment Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan sistem' }, { status: 500 });
  }
}
