import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../../db';
import { movieEpisodes } from '../../../../../../db/schema';
import { eq } from 'drizzle-orm';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json(); 
    
    // body is an array of { id: string, epNumber: number }
    for (const ep of body) {
       await db.update(movieEpisodes).set({ epNumber: ep.epNumber }).where(eq(movieEpisodes.id, ep.id));
    }
    
    return NextResponse.json({ message: "Episodes reordered successfully" }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
