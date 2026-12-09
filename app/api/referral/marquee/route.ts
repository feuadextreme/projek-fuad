import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { users, referrals, referralClaims } from '../../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function GET() {
  try {
    // Get recent invites
    const recentInvites = await db.select({
      name: users.name,
      createdAt: referrals.createdAt,
    })
    .from(referrals)
    .innerJoin(users, eq(users.id, referrals.inviterId))
    .orderBy(desc(referrals.createdAt))
    .limit(10);

    // Get recent claims
    const recentClaims = await db.select({
      name: users.name,
      amount: referralClaims.amount,
      createdAt: referralClaims.createdAt,
    })
    .from(referralClaims)
    .innerJoin(users, eq(users.id, referralClaims.userId))
    .where(eq(referralClaims.status, 'APPROVED'))
    .orderBy(desc(referralClaims.createdAt))
    .limit(10);

    const events: Array<{ text: string; time: number }> = [];

    recentInvites.forEach(inv => {
      const name = inv.name || 'User';
      const maskedName = name.substring(0, 3) + '***' + name.slice(-1);
      events.push({
        text: `${maskedName} berhasil mengajak teman`,
        time: inv.createdAt ? new Date(inv.createdAt).getTime() : 0
      });
    });

    recentClaims.forEach(claim => {
      const name = claim.name || 'User';
      const maskedName = name.substring(0, 3) + '***' + name.slice(-1);
      const amount = claim.amount || 0;
      events.push({
        text: `${maskedName} berhasil menarik Rp ${amount.toLocaleString('id-ID')}`,
        time: claim.createdAt ? new Date(claim.createdAt).getTime() : 0
      });
    });

    // Sort by time descending
    events.sort((a, b) => b.time - a.time);

    // If events are empty, add some dummy data for display purposes
    if (events.length === 0) {
      events.push({ text: 'Budi***a berhasil mengajak teman', time: Date.now() });
      events.push({ text: 'Siti***i berhasil menarik Rp 15.000', time: Date.now() });
      events.push({ text: 'Andi***o berhasil mengajak teman', time: Date.now() });
    }

    return NextResponse.json({
      success: true,
      events: events.slice(0, 20).map(e => e.text)
    });

  } catch (error) {
    console.error('Referral Marquee Error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}
