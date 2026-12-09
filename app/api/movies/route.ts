import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../db';
import { movies, movieEpisodes } from '../../db/schema';
import { eq, sql, desc, count } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    try { await db.run(sql`ALTER TABLE movies ADD COLUMN type TEXT DEFAULT 'MOVIE'`); } catch(e) {}
    try { await db.run(sql`ALTER TABLE movies ADD COLUMN region TEXT DEFAULT 'BARAT'`); } catch(e) {}

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '0', 10);

    if (id) {
      // Get single movie with episodes
      const movieResult = await db.select().from(movies).where(eq(movies.id, id));
      if (movieResult.length === 0) {
        return NextResponse.json({ error: "Movie not found" }, { status: 404 });
      }
      
      const epsResult = await db.select().from(movieEpisodes).where(eq(movieEpisodes.movieId, id));
      return NextResponse.json({ 
        data: {
          ...movieResult[0],
          episodes: epsResult.sort((a, b) => a.epNumber - b.epNumber)
        }
      });
    } else {
      // Get all movies
      let allMovies;
      const totalRes = await db.select({ count: count() }).from(movies).where(eq(movies.status, 'PUBLISHED'));
      const totalItems = totalRes[0].count;

      const baseQuery = db.select().from(movies).where(eq(movies.status, 'PUBLISHED')).orderBy(desc(movies.createdAt));
      
      if (limit > 0) {
        allMovies = await baseQuery.limit(limit).offset((page - 1) * limit);
      } else {
        allMovies = await baseQuery;
      }
      
      return NextResponse.json({ 
        data: allMovies,
        pagination: limit > 0 ? {
          page,
          limit,
          totalItems,
          totalPages: Math.ceil(totalItems / limit)
        } : null
      });
    }
  } catch (error) {
    console.error("GET Movies Public API Error:", error);
    return NextResponse.json({ error: "Failed to fetch movies" }, { status: 500 });
  }
}
