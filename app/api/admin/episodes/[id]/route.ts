import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { episodes   } from '../../../../db/schema';
import { eq, sql } from 'drizzle-orm';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updateData: any = {};
    
    if (body.title !== undefined) updateData.title = body.title;
    if (body.isFreeDefault !== undefined) updateData.isFreeDefault = body.isFreeDefault;
    if (body.playbackUrl !== undefined) updateData.playbackUrl = body.playbackUrl;
    if (body.subtitles !== undefined) updateData.subtitles = body.subtitles;
    if (body.epNumber !== undefined) updateData.epNumber = body.epNumber;
    
    await db.update(episodes).set(updateData).where(eq(episodes.id, id));
    return NextResponse.json({ message: `Episode updated successfully`, data: { id, ...updateData } });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const deletedEp = await db.delete(episodes).where(eq(episodes.id, id)).returning();
    if (deletedEp.length > 0) {
      const { dramas } = await import('../../../../db/schema');
      await db.update(dramas).set({ totalEpisodes: sql`${dramas.totalEpisodes} - 1` }).where(eq(dramas.id, deletedEp[0].dramaId));
    }
    return NextResponse.json({ message: `Episode deleted successfully` });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 400 });
  }
}
