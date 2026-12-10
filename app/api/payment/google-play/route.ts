import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { transactions, users, subscriptionPlans } from '../../../db/schema';
import { eq } from 'drizzle-orm';

const PRODUCT_DURATION_MAP: Record<string, { days: number; defaultPrice: number; name: string }> = {
  vip_7_hari: { days: 7, defaultPrice: 9000, name: 'VIP 7 Hari (Mingguan)' },
  vip_30_hari: { days: 30, defaultPrice: 25000, name: 'VIP 30 Hari (Bulanan)' },
  vip_90_hari: { days: 90, defaultPrice: 65000, name: 'VIP 90 Hari (3 Bulan)' },
  vip_365_hari: { days: 365, defaultPrice: 199000, name: 'VIP 1 Tahun' },
};

/**
 * Activates VIP membership after a completed Google Play Billing purchase
 * and records the transaction while guarding against duplicate order replays.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const productId = typeof body?.productId === 'string' ? body.productId.trim() : '';
    const packageId = typeof body?.packageId === 'string' ? body.packageId.trim() : productId;
    const purchaseToken = typeof body?.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const orderId = typeof body?.orderId === 'string' && body.orderId.trim()
      ? body.orderId.trim()
      : `GP-${Date.now()}`;

    if (!userId || !productId || !purchaseToken) {
      return NextResponse.json(
        { success: false, message: 'Data pembelian Google Play tidak lengkap' },
        { status: 400 }
      );
    }

    const user = await db.select().from(users).where(eq(users.id, userId)).get();
    if (!user) {
      return NextResponse.json({ success: false, message: 'User tidak ditemukan' }, { status: 404 });
    }

    // Prevent duplicate fulfillment for the same Google Play order or purchase token
    const existingByOrder = await db.select().from(transactions).where(eq(transactions.id, orderId)).get();
    if (existingByOrder) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        vipExpiryDate: user.vipExpiryDate,
      });
    }

    const existingByToken = await db
      .select()
      .from(transactions)
      .where(eq(transactions.proofOfPaymentUrl, purchaseToken))
      .get();
    if (existingByToken) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        vipExpiryDate: user.vipExpiryDate,
      });
    }

    // Look up matching subscription plan in DB, falling back to standard product map
    let plan = packageId
      ? await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, packageId)).get()
      : undefined;
    if (!plan) {
      plan = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, productId)).get();
    }

    const fallback = PRODUCT_DURATION_MAP[productId];
    const durationDays = plan?.durationDays || fallback?.days || 30;
    const amount = plan?.price || fallback?.defaultPrice || 25000;
    const resolvedPlanId = plan?.id || productId;

    // Ensure foreign-key subscription plan row exists before inserting transaction
    if (!plan) {
      await db
        .insert(subscriptionPlans)
        .values({
          id: resolvedPlanId,
          name: fallback?.name || `VIP ${durationDays} Hari`,
          durationDays,
          price: amount,
          promoLabel: null,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    const now = new Date();
    const currentExpiry = user.vipExpiryDate ? new Date(user.vipExpiryDate) : null;
    const baseDate = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
    const newExpiry = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000);

    await db
      .update(users)
      .set({
        vipStatus: 'active',
        vipExpiryDate: newExpiry,
      })
      .where(eq(users.id, userId));

    await db.insert(transactions).values({
      id: orderId,
      userId,
      packageId: resolvedPlanId,
      amount,
      paymentMethod: 'google_play',
      status: 'success',
      proofOfPaymentUrl: purchaseToken,
    });

    return NextResponse.json({
      success: true,
      durationDays,
      vipExpiryDate: newExpiry.toISOString(),
    });
  } catch (error) {
    console.error('Google Play Billing Verification Error:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses aktivasi VIP Google Play' },
      { status: 500 }
    );
  }
}
