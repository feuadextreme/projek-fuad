import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, avatar } = body;

    if (!email || !name) {
      return NextResponse.json({ success: false, message: 'Email dan nama diperlukan' }, { status: 400 });
    }

    // Check if user already exists
    const existingUsers = await db.select().from(users).where(eq(users.email, email));
    
    let user;
    if (existingUsers.length > 0) {
      user = existingUsers[0];
      // Update avatar if it has changed or exists
      if (avatar && user.avatar !== avatar) {
        await db.update(users).set({ avatar }).where(eq(users.id, user.id));
      }
    } else {
      const userId = crypto.randomUUID();
      await db.insert(users).values({
        id: userId,
        email: email,
        name: name,
        avatar: avatar,
        authProvider: 'google',
        aiPlan: 'none',
      });
      user = { id: userId, email, name, avatar, aiPlan: 'none', aiExpiryDate: null };
    }

    // SPECIAL ADMIN OVERRIDE
    if (user.email === 'feuadextreme@gmail.com') {
      return NextResponse.json({ 
        success: true, 
        userId: user.id, 
        plan: 'lifetime', 
        isAdmin: true,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        expiry: null
      });
    }

    // Check subscription status
    if (!user.aiPlan || user.aiPlan === 'none') {
      return NextResponse.json({ success: false, reason: 'no_plan', userId: user.id, message: 'Belum berlangganan.' });
    }

    if (user.aiPlan === 'monthly') {
      const now = new Date();
      if (user.aiExpiryDate && new Date(user.aiExpiryDate) < now) {
        // Expired!
        await db.update(users).set({ aiPlan: 'expired' }).where(eq(users.id, user.id));
        return NextResponse.json({ success: false, reason: 'expired', userId: user.id, message: 'Masa langganan bulanan Anda sudah habis.' });
      }
    }
    
    if (user.aiPlan === 'expired') {
        return NextResponse.json({ success: false, reason: 'expired', userId: user.id, message: 'Masa langganan Anda sudah habis.' });
    }

    return NextResponse.json({ 
        success: true, 
        userId: user.id, 
        plan: user.aiPlan, 
        name: user.name, 
        email: user.email,
        avatar: user.avatar,
        expiry: user.aiExpiryDate
    });
  } catch (error) {
    console.error('AI Studio Auth API Error:', error);
    return NextResponse.json({ success: false, message: 'Terjadi kesalahan internal', error: String(error) }, { status: 500 });
  }
}
