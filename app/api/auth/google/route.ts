import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { referrals, referralBalances } from '../../../db/schema';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, avatar, referralCode } = body;

    if (!email || !name) {
      return NextResponse.json({ success: false, message: 'Email dan nama diperlukan' }, { status: 400 });
    }

    // Check if user already exists
    const existingUsers = await db.select().from(users).where(eq(users.email, email));
    
    let userId;
    if (existingUsers.length > 0) {
      userId = existingUsers[0].id;
      // Update avatar if it has changed or exists
      if (avatar && existingUsers[0].avatar !== avatar) {
        await db.update(users).set({ avatar }).where(eq(users.id, userId));
      }
    } else {
      userId = crypto.randomUUID();
      await db.insert(users).values({
        id: userId,
        email: email,
        name: name,
        avatar: avatar,
        authProvider: 'google',
      });
      
      // Handle Referral
      if (referralCode) {
        // Try to find the inviter. Assuming referralCode is the inviter's user ID for simplicity.
        const inviter = await db.select().from(users).where(eq(users.id, referralCode)).limit(1);
        if (inviter.length > 0) {
          const inviterId = inviter[0].id;
          // Create referral record
          await db.insert(referrals).values({
            id: crypto.randomUUID(),
            inviterId: inviterId,
            inviteeId: userId,
            status: 'ACTIVE'
          });
          
          // Check if inviter already has balance record
          const balanceRecord = await db.select().from(referralBalances).where(eq(referralBalances.userId, inviterId)).limit(1);
          const bonus = 100; // Rp 100 for login
          if (balanceRecord.length > 0) {
            await db.update(referralBalances).set({
              balance: (balanceRecord[0].balance || 0) + bonus,
              totalEarned: (balanceRecord[0].totalEarned || 0) + bonus,
              updatedAt: new Date()
            }).where(eq(referralBalances.userId, inviterId));
          } else {
            await db.insert(referralBalances).values({
              userId: inviterId,
              balance: bonus,
              totalEarned: bonus,
            });
          }
        }
      }
    }

    return NextResponse.json({ success: true, userId, name, email, avatar });
  } catch (error) {
    console.error('Google Auth API Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan internal', error: String(error) }, { status: 500 });
  }
}
