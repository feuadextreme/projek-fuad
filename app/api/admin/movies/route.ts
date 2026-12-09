import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../db';
import { movies } from '../../../db/schema';
import { like } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');
    
    let result;
    if (query) {
      result = await db.select().from(movies).where(like(movies.title, `%${query}%`));
    } else {
      result = await db.select().from(movies);
    }

    return NextResponse.json({ data: result });
  } catch (error) {
    console.error("GET Movies Error:", error);
    return NextResponse.json({ error: "Failed to fetch movies" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newId = `mov_${Date.now()}`;
    
    const newMovie = {
      id: newId,
      title: body.title,
      genre: body.genre || null,
      cover: body.cover || null,
      synopsis: body.synopsis || null,
      rating: body.rating ? parseFloat(body.rating) : 0,
      quality: body.quality || 'HD',
      durationStr: body.durationStr || null,
      releaseYear: body.releaseYear ? parseInt(body.releaseYear) : null,
      status: body.status || 'DRAFT',
      type: body.type || 'MOVIE',
      region: body.region || 'BARAT'
    };
    
    await db.insert(movies).values(newMovie);
    return NextResponse.json({ message: "Movie created successfully", data: newMovie }, { status: 201 });
  } catch (error) {
    console.error("POST Movie Error:", error);
    return NextResponse.json({ error: "Invalid request body or database error" }, { status: 400 });
  }
}
