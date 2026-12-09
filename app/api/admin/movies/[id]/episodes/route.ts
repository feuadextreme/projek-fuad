import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../db';
import { movieEpisodes, movies } from '../../../../../db/schema';
import { eq, sql } from 'drizzle-orm';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await db.select().from(movieEpisodes).where(eq(movieEpisodes.movieId, id));
    return NextResponse.json({ data: result });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const newId = `mep_${Date.now()}`;
    
    const newEpisode = {
      id: newId,
      movieId: id,
      title: body.title,
      description: body.description || null,
      epNumber: body.epNumber || 1,
      videoUrl: body.videoUrl || null,
      durationSec: body.durationSec || 0,
      subtitles: body.subtitles || null,
      status: 'ready'
    };
    
    await db.insert(movieEpisodes).values(newEpisode);
    
    // Update totalEpisodes count
    await db.update(movies).set({ totalEpisodes: sql`${movies.totalEpisodes} + 1` }).where(eq(movies.id, id));
    
    return NextResponse.json({ message: "Movie episode created successfully", data: newEpisode }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    
    if (!body.epId) return NextResponse.json({ error: "Missing episode ID" }, { status: 400 });
    
    const updateData = {
      title: body.title,
      description: body.description || null,
      epNumber: body.epNumber || 1,
      videoUrl: body.videoUrl || null,
      durationSec: body.durationSec || 0,
      subtitles: body.subtitles || null,
    };
    
    await db.update(movieEpisodes).set(updateData).where(eq(movieEpisodes.id, body.epId));
    
    return NextResponse.json({ message: "Movie episode updated successfully", data: { id: body.epId, ...updateData } }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
