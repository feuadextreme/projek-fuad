import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { pushTokens } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: NextRequest) {
  try {
    const { token, platform, userId } = await request.json();
    if (!token) return NextResponse.json({ error: 'Token is required' }, { status: 400 });

    const existing = await db.select().from(pushTokens).where(eq(pushTokens.token, token)).limit(1);

    if (existing.length === 0) {
      await db.insert(pushTokens).values({
        id: 'pt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        token,
        platform: platform || 'web',
        userId: userId || null
      });
    } else if (userId && existing[0].userId !== userId) {
      await db.update(pushTokens).set({ userId }).where(eq(pushTokens.token, token));
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Failed to track push token:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
