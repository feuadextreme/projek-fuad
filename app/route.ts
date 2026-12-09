import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { db } from './db';
import { dramas } from './db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const dramaId = searchParams.get('dramaId');
  
  // Baca app.html statis
  let html = fs.readFileSync(path.join(process.cwd(), 'public', 'app.html'), 'utf-8');
  
  if (dramaId) {
    try {
      const result = await db.select().from(dramas).where(eq(dramas.id, dramaId)).limit(1);
      console.log("DB Result for", dramaId, ":", result.length);
      if (result.length > 0) {
        const drama = result[0];
        
        // Ganti Title HTML
        html = html.replace('<title>DL TV - Drama Lokal TV</title>', `<title>${drama.title} - Drama Lokal TV</title>`);
        html = html.replace('<title>MDTV - Tontonan Masa Kini</title>', `<title>${drama.title} - Drama Lokal TV</title>`);
        
        // Proxy gambar lewat domain aktif untuk scraper WhatsApp/Facebook
        const proto = request.headers.get('x-forwarded-proto') || 'https';
        const host = request.headers.get('host') || 'dramalokal.my.id';
        const proxyImageUrl = drama.cover ? `${proto}://${host}/api/og-proxy?url=${encodeURIComponent(drama.cover)}` : '';

        // Sisipkan OG Tags sebelum </head>
        const ogTags = `
    <meta property="og:title" content="${drama.title} - Drama Lokal TV" />
    <meta property="og:description" content="${(drama.synopsis || 'Nonton drama vertikal seru').substring(0, 150)}" />
    <meta property="og:image" content="${proxyImageUrl}" />
    <meta property="og:type" content="video.movie" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${drama.title} - Drama Lokal TV" />
    <meta name="twitter:description" content="${(drama.synopsis || 'Nonton drama vertikal seru').substring(0, 150)}" />
    <meta name="twitter:image" content="${proxyImageUrl}" />
</head>`;
        html = html.replace('</head>', ogTags);
      }
    } catch (e) {
      console.error("Error fetching drama for OG tag:", e);
    }
  }
  
  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html' },
  });
}
