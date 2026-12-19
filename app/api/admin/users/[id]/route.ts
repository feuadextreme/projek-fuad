import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { users, transactions, subscriptionPlans } from '../../../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let user = await db.select().from(users).where(eq(users.id, id)).get();
    
    // Auto-create guest_123 for frontend testing if not exists
    if (!user && id === 'guest_123') {
      await db.insert(users).values({
        id: 'guest_123',
        email: 'guest@microdrama.com',
        name: 'Guest User',
        authProvider: 'local',
        vipStatus: 'none'
      });
      user = await db.select().from(users).where(eq(users.id, id)).get();
    }

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Auto-expire VIP status if the expiry date has passed
    if (user.vipStatus === 'active' && user.vipExpiryDate) {
      const now = new Date();
      if (new Date(user.vipExpiryDate) < now) {
        await db.update(users)
          .set({ vipStatus: 'expired' })
          .where(eq(users.id, id));
        user.vipStatus = 'expired';
      }
    }

    let vipPlanName: string | null = null;
    if (user.vipStatus === 'active') {
      try {
        const latestTx = await db
          .select({
            packageId: transactions.packageId,
            planName: subscriptionPlans.name,
            durationDays: subscriptionPlans.durationDays,
          })
          .from(transactions)
          .leftJoin(subscriptionPlans, eq(transactions.packageId, subscriptionPlans.id))
          .where(eq(transactions.userId, id))
          .orderBy(desc(transactions.createdAt))
          .limit(1)
          .get();
        if (latestTx?.planName) {
          vipPlanName = latestTx.planName;
        } else if (latestTx?.durationDays) {
          vipPlanName = `VIP ${latestTx.durationDays} Hari`;
        }
      } catch (e) {
        // Non-fatal fallback
      }
    }

    return NextResponse.json({ 
      message: "User details fetched",
      data: {
        ...user,
        vipPlanName,
      }
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
