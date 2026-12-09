import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { movies } from '../../../../db/schema';
import { eq } from 'drizzle-orm';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    
    await db.update(movies).set({
      title: body.title,
      genre: body.genre,
      cover: body.cover,
      synopsis: body.synopsis,
      rating: body.rating !== undefined ? parseFloat(body.rating) : undefined,
      quality: body.quality,
      durationStr: body.durationStr,
      releaseYear: body.releaseYear ? parseInt(body.releaseYear) : null,
      status: body.status,
      type: body.type,
      region: body.region,
    }).where(eq(movies.id, id));
    
    return NextResponse.json({ message: "Movie updated successfully" });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.delete(movies).where(eq(movies.id, id));
    return NextResponse.json({ message: "Movie deleted successfully" });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
