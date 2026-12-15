import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { partnerMonthlyRevenues } from '../../../../db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const month = String(body.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: 'Format bulan harus YYYY-MM' }, { status: 400 });
    }
    const totalRevenueRp = Math.max(0, Math.round(Number(body.totalRevenueRp || 0)));
    const creatorPoolPct = Math.min(100, Math.max(0, Number(body.creatorPoolPct ?? 30)));
    const basis = body.basis === 'ads' ? 'ads' : 'views';

    const existing = await db
      .select()
      .from(partnerMonthlyRevenues)
      .where(eq(partnerMonthlyRevenues.month, month))
      .get();

    const now = new Date();
    if (existing) {
      await db
        .update(partnerMonthlyRevenues)
        .set({ totalRevenueRp, creatorPoolPct, basis, updatedAt: now })
        .where(eq(partnerMonthlyRevenues.month, month));
    } else {
      await db.insert(partnerMonthlyRevenues).values({
        month,
        totalRevenueRp,
        creatorPoolPct,
        basis,
        updatedAt: now,
      });
    }

    return NextResponse.json({
      message: `Pendapatan bulan ${month} berhasil disimpan`,
      data: { month, totalRevenueRp, creatorPoolPct, basis, updatedAt: now },
    });
  } catch (error) {
    console.error('POST /api/admin/partners/revenue error:', error);
    return NextResponse.json({ error: 'Gagal menyimpan pendapatan bulanan' }, { status: 500 });
  }
}
