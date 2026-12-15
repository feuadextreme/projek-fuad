import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { dramaAdImpressions } from '../../../db/schema';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const dramaId = String(body.dramaId || '').trim();
    if (!dramaId) {
      return NextResponse.json({ error: 'dramaId required' }, { status: 400 });
    }
    const rawType = String(body.adType || 'rewarded').toLowerCase();
    const adType = ['rewarded', 'interstitial', 'banner'].includes(rawType) ? rawType : 'rewarded';

    await db.insert(dramaAdImpressions).values({
      id: `adi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dramaId,
      episodeId: body.episodeId ? String(body.episodeId) : null,
      userId: body.userId ? String(body.userId) : null,
      adType,
      createdAt: new Date(),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('POST /api/partners/track-ad error:', error);
    return NextResponse.json({ error: 'Failed to record ad impression' }, { status: 500 });
  }
}
