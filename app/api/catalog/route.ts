import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '../../db';
import { dramas, episodes } from '../../db/schema';
import { eq, asc, and, isNotNull } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

const API_KEY_HEADER = 'x-api-key';
const ENV_VAR_NAME = 'CATALOG_API_KEY';

function isAuthorized(request: NextRequest): { ok: true } | { ok: false; status: number; message: string } {
  const expectedKey = process.env[ENV_VAR_NAME]?.trim();
  if (!expectedKey) {
    return {
      ok: false,
      status: 503,
      message: 'Catalog API key is not configured on the server',
    };
  }

  const providedKey = request.headers.get(API_KEY_HEADER)?.trim() || '';
  if (!providedKey) {
    return { ok: false, status: 401, message: 'Unauthorized' };
  }

  const expectedBuf = Buffer.from(expectedKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return { ok: false, status: 401, message: 'Unauthorized' };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { ok: false, status: 401, message: 'Unauthorized' };
  }

  return { ok: true };
}

function extractTimestampFromId(id: string): number | null {
  const match = String(id || '').match(/(\d{10,13})/);
  if (!match) return null;
  let num = parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num < 100000000000) num *= 1000;
  const date = new Date(num);
  if (Number.isNaN(date.getTime())) return null;
  return num;
}

function toIsoDateFromId(id: string, fallbackYear?: number | null): string | null {
  const ts = extractTimestampFromId(id);
  if (ts !== null) {
    return new Date(ts).toISOString();
  }
  if (fallbackYear && Number.isInteger(fallbackYear) && fallbackYear >= 1900 && fallbackYear <= 2100) {
    return `${fallbackYear}-01-01T00:00:00.000Z`;
  }
  return null;
}

function methodNotAllowed() {
  return NextResponse.json(
    { error: 'Method Not Allowed. This endpoint is read-only (GET only).' },
    { status: 405, headers: { Allow: 'GET' } }
  );
}

export async function GET(request: NextRequest) {
  const auth = isAuthorized(request);
  if (auth.ok === false) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    // Only fetch PUBLISHED dramas with explicit public-safe columns
    const publishedDramas = await db
      .select({
        id: dramas.id,
        title: dramas.title,
        synopsis: dramas.synopsis,
        cover: dramas.cover,
        releaseYear: dramas.releaseYear,
      })
      .from(dramas)
      .where(eq(dramas.status, 'PUBLISHED'));

    // Only fetch ready episodes with a valid video URL, ordered from lowest episode number
    const readyEpisodes = await db
      .select({
        id: episodes.id,
        dramaId: episodes.dramaId,
        epNumber: episodes.epNumber,
        title: episodes.title,
        playbackUrl: episodes.playbackUrl,
        thumbnailUrl: episodes.thumbnailUrl,
        durationSec: episodes.durationSec,
        publishStatus: episodes.publishStatus,
      })
      .from(episodes)
      .where(
        and(
          eq(episodes.processingStatus, 'ready'),
          isNotNull(episodes.playbackUrl)
        )
      )
      .orderBy(asc(episodes.epNumber), asc(episodes.id));

    const publishedDramaIds = new Set(publishedDramas.map((d) => d.id));
    const episodesByDrama = new Map<
      string,
      Array<{
        id: string;
        episode_number: number;
        title: string;
        video_url: string;
        thumbnail_url: string | null;
        duration_seconds: number | null;
        published_at: string | null;
      }>
    >();

    for (const ep of readyEpisodes) {
      if (!publishedDramaIds.has(ep.dramaId)) continue;
      const videoUrl = ep.playbackUrl?.trim();
      if (!videoUrl) continue;
      // Exclude episodes explicitly marked hidden/unpublished if ever used
      const statusUpper = (ep.publishStatus || '').toUpperCase();
      if (statusUpper === 'UNPUBLISHED' || statusUpper === 'HIDDEN' || statusUpper === 'ARCHIVED') {
        continue;
      }

      const list = episodesByDrama.get(ep.dramaId) || [];
      list.push({
        id: ep.id,
        episode_number: ep.epNumber,
        title: ep.title,
        video_url: videoUrl,
        thumbnail_url: ep.thumbnailUrl?.trim() || null,
        duration_seconds: typeof ep.durationSec === 'number' ? ep.durationSec : null,
        published_at: toIsoDateFromId(ep.id),
      });
      episodesByDrama.set(ep.dramaId, list);
    }

    // Sort dramas newest first (by ID timestamp), with episodes sorted ascending by episode_number
    const series = publishedDramas
      .map((drama) => {
        const dramaEpisodes = episodesByDrama.get(drama.id) || [];
        dramaEpisodes.sort((a, b) => a.episode_number - b.episode_number);
        const publishedAt =
          toIsoDateFromId(drama.id, drama.releaseYear) ||
          (dramaEpisodes.length > 0 ? dramaEpisodes[0].published_at : null);

        return {
          id: drama.id,
          title: drama.title,
          synopsis: drama.synopsis || '',
          cover_url: drama.cover?.trim() || null,
          episode_count: dramaEpisodes.length,
          published_at: publishedAt,
          episodes: dramaEpisodes,
        };
      })
      .sort((a, b) => {
        const tsA = extractTimestampFromId(a.id) ?? 0;
        const tsB = extractTimestampFromId(b.id) ?? 0;
        return tsB - tsA;
      });

    return NextResponse.json(
      {
        total_series: series.length,
        generated_at: new Date().toISOString(),
        series,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/catalog error:', error);
    return NextResponse.json({ error: 'Failed to load catalog' }, { status: 500 });
  }
}

export async function POST() {
  return methodNotAllowed();
}

export async function PUT() {
  return methodNotAllowed();
}

export async function PATCH() {
  return methodNotAllowed();
}

export async function DELETE() {
  return methodNotAllowed();
}
