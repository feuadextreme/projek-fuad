import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { transactions, users, subscriptionPlans } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    
    // Paywuz mengirimkan tipe event dan data transaksi
    const { event, data } = payload;

    if (!data || !data.orderId) {
      return NextResponse.json({ success: false, message: 'Invalid payload' }, { status: 400 });
    }

    const { orderId, status } = data;

    // Kita hanya peduli jika statusnya success (pembayaran berhasil)
    if (status === 'success') {
      // 1. Cari transaksi di database berdasarkan orderId
      const trxList = await db.select().from(transactions).where(eq(transactions.id, orderId));
      if (trxList.length === 0) {
        return NextResponse.json({ success: false, message: 'Transaction not found' }, { status: 404 });
      }
      const trx = trxList[0];

      // 2. Update status transaksi menjadi success
      await db.update(transactions)
        .set({ status: 'success' })
        .where(eq(transactions.id, orderId));

      // 3. Ambil durasi paket yang dibeli
      const plans = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, trx.packageId));
      if (plans.length > 0) {
        const plan = plans[0];
        
        // Hitung tanggal kedaluwarsa baru
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + plan.durationDays);

        // 4. Update status VIP user
        await db.update(users)
          .set({ 
            vipStatus: 'active',
            vipExpiryDate: expiryDate
          })
          .where(eq(users.id, trx.userId));
          
        console.log(`[WEBHOOK] User ${trx.userId} VIP activated for ${plan.durationDays} days. Order: ${orderId}`);
      }
    }

    return NextResponse.json({ success: true, message: 'Webhook received' });

  } catch (error) {
    console.error('Webhook Error:', error);
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 });
  }
}
