import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { users, referrals, referralBalances, dailyWatchStats } from '../../../db/schema';
import { eq, desc, asc } from 'drizzle-orm';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');

  if (!userId) {
    return NextResponse.json({ success: false, message: 'User ID required' }, { status: 400 });
  }

  try {
    // 1. Process Uncompleted Milestones
    const pendingFriends = await db.select().from(referrals).where(eq(referrals.inviterId, userId));
    let newBonus = 0;

    for (const friend of pendingFriends) {
      if (friend.status !== 'COMPLETED') {
        const watchStats = await db.select().from(dailyWatchStats)
            .where(eq(dailyWatchStats.userId, friend.inviteeId))
            .orderBy(asc(dailyWatchStats.dateStr));

        // Calculate consecutive days of >= 30 mins
        let maxStreak = 0;
        let currentStreak = 0;
        let lastDate: Date | null = null;

        for (const ws of watchStats) {
          if ((ws.totalWatchSeconds || 0) >= 1800) {
            const currentDate = new Date(ws.dateStr);
            if (lastDate) {
              const diffDays = Math.round((currentDate.getTime() - lastDate.getTime()) / 86400000);
              if (diffDays === 1) {
                currentStreak++;
              } else if (diffDays > 1) {
                currentStreak = 1;
              }
            } else {
              currentStreak = 1;
            }
            lastDate = currentDate;
            if (currentStreak > maxStreak) maxStreak = currentStreak;
          }
        }

        const updates: any = {};
        
        // Day 1 Login (Usually handled on signup, but let's ensure it's claimed)
        if (!friend.claimedDay1) {
          updates.claimedDay1 = true;
          newBonus += 100;
        }

        if (maxStreak >= 1 && !friend.claimedDay2) { // "Hari 2" usually means 1st day of watching after install, we'll treat 1 day of 30mins as "Hari 2" reward
          updates.claimedDay2 = true;
          newBonus += 200;
        }
        if (maxStreak >= 2 && !friend.claimedDay3) { // 2 consecutive days
          updates.claimedDay3 = true;
          newBonus += 200;
        }
        if (maxStreak >= 6 && !friend.claimedDay7) { // 6 consecutive days (approx 7 days total including install)
          updates.claimedDay7 = true;
          newBonus += 500;
        }
        if (maxStreak >= 13 && !friend.claimedDay14) { 
          updates.claimedDay14 = true;
          newBonus += 800;
        }
        if (maxStreak >= 29 && !friend.claimedDay30) {
          updates.claimedDay30 = true;
          updates.status = 'COMPLETED';
          newBonus += 1000;
        }

        if (Object.keys(updates).length > 0) {
          await db.update(referrals).set(updates).where(eq(referrals.id, friend.id));
        }
      }
    }

    if (newBonus > 0) {
      const balanceRecord = await db.select().from(referralBalances).where(eq(referralBalances.userId, userId)).limit(1);
      if (balanceRecord.length > 0) {
        await db.update(referralBalances).set({
          balance: (balanceRecord[0].balance || 0) + newBonus,
          totalEarned: (balanceRecord[0].totalEarned || 0) + newBonus,
          updatedAt: new Date()
        }).where(eq(referralBalances.userId, userId));
      }
    }

    // 2. Get updated balance
    const balanceRecord = await db.select().from(referralBalances).where(eq(referralBalances.userId, userId)).limit(1);
    const balance = balanceRecord.length > 0 ? balanceRecord[0].balance : 0;
    const totalEarned = balanceRecord.length > 0 ? balanceRecord[0].totalEarned : 0;

    // 3. Get friends
    const friendsRecords = await db.select({
      id: referrals.inviteeId,
      status: referrals.status,
      createdAt: referrals.createdAt,
      name: users.name,
      avatar: users.avatar,
      cDay1: referrals.claimedDay1,
      cDay2: referrals.claimedDay2,
      cDay3: referrals.claimedDay3,
      cDay7: referrals.claimedDay7,
      cDay14: referrals.claimedDay14,
      cDay30: referrals.claimedDay30
    })
    .from(referrals)
    .leftJoin(users, eq(users.id, referrals.inviteeId))
    .where(eq(referrals.inviterId, userId))
    .orderBy(desc(referrals.createdAt));

    const friends = friendsRecords.map(f => {
      let earned = 0;
      if (f.cDay1) earned += 100;
      if (f.cDay2) earned += 200;
      if (f.cDay3) earned += 200;
      if (f.cDay7) earned += 500;
      if (f.cDay14) earned += 800;
      if (f.cDay30) earned += 1000;
      
      return {
        ...f,
        earnedFromUser: earned
      };
    });

    return NextResponse.json({
      success: true,
      balance,
      totalEarned,
      friends
    });

  } catch (error) {
    console.error('Referral Status Error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}
