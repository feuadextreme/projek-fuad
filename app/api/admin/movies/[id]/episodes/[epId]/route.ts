import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../../db';
import { movieEpisodes, movies } from '../../../../../../db/schema';
import { eq, sql } from 'drizzle-orm';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string, epId: string }> }
) {
  try {
    const { id, epId } = await params;
    
    const existing = await db.select().from(movieEpisodes).where(eq(movieEpisodes.id, epId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Episode not found" }, { status: 404 });
    }
    
    await db.delete(movieEpisodes).where(eq(movieEpisodes.id, epId));
    await db.update(movies).set({ totalEpisodes: sql`${movies.totalEpisodes} - 1` }).where(eq(movies.id, id));
    
    return NextResponse.json({ message: "Episode deleted successfully" }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
