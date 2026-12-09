import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { pushTokens, dramas } from '../../../../db/schema';
import { eq } from 'drizzle-orm';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export async function POST(request: NextRequest) {
  try {
    let { title, body, imageUrl, clickAction } = await request.json();
    if (!title || !body) return NextResponse.json({ error: 'Title and body are required' }, { status: 400 });

    // Auto-format if user just types a raw Drama ID (even alphanumeric like drm_test)
    if (clickAction && !clickAction.startsWith('/') && !clickAction.includes('dramaId=')) {
      clickAction = `/?dramaId=${clickAction.trim()}`;
    }

    let parsedDramaId: string | null = null;
    let parsedEp: string | null = null;
    // Auto-fetch drama thumbnail if clickAction contains dramaId and no explicit imageUrl is provided
    if (clickAction && (clickAction.includes('dramaId=') || clickAction.includes('drama='))) {
      try {
        const queryPart = clickAction.includes('?') ? clickAction.split('?')[1] : clickAction;
        const urlParams = new URLSearchParams(queryPart);
        const dramaId = urlParams.get('dramaId') || urlParams.get('drama') || urlParams.get('id');
        const ep = urlParams.get('ep') || urlParams.get('episode');
        if (dramaId) {
          parsedDramaId = dramaId;
          parsedEp = ep;
          const drama = await db.select().from(dramas).where(eq(dramas.id, dramaId)).limit(1);
          if (drama.length > 0) {
            if (!imageUrl && drama[0].cover) {
              imageUrl = drama[0].cover;
            }
          }
        }
      } catch(e) { console.error('Failed to parse dramaId for notification', e); }
    }

    // Determine absolute base URL for this domain
    const protocol = request.headers.get('x-forwarded-proto') || 'https';
    const host = request.headers.get('host') || request.nextUrl.host || 'dramalokal.my.id';
    const baseUrl = `${protocol}://${host}`;

    // Ensure imageUrl is absolute and proxy BunnyCDN images
    if (imageUrl) {
      if (imageUrl.startsWith('/')) {
        imageUrl = `${baseUrl}${imageUrl}`;
      }
      // If image is on BunnyCDN (b-cdn.net), BunnyCDN blocks requests without Referer with 403 Forbidden!
      // Route it through our OG Proxy so Android OS, FCM, and Chrome can fetch it with 200 OK!
      if (imageUrl.includes('b-cdn.net') && !imageUrl.includes('/api/og-proxy')) {
        imageUrl = `${baseUrl}/api/og-proxy?url=${encodeURIComponent(imageUrl)}`;
      } else {
        try {
          imageUrl = encodeURI(decodeURI(imageUrl));
        } catch (e) {
          imageUrl = encodeURI(imageUrl);
        }
      }
    }

    // Add [GRATIS] badge to title
    if (!title.includes('GRATIS')) {
      title = `[GRATIS] ${title}`;
    }

    if (getApps().length === 0) {
      const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
      if (b64) {
        const sa = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
        initializeApp({
          credential: cert(sa)
        });
      } else {
        return NextResponse.json({ error: 'Firebase Admin not configured' }, { status: 500 });
      }
    }

    const allTokens = await db.select().from(pushTokens);
    if (allTokens.length === 0) {
      return NextResponse.json({ success: true, message: 'No push tokens found to notify' });
    }

    const tokens = allTokens.map(t => t.token);

    const fullClickAction = clickAction?.startsWith('/') ? `${baseUrl}${clickAction}` : (clickAction || `${baseUrl}/`);

    const message = {
      notification: {
        title,
        body,
        ...(imageUrl && { image: imageUrl }),
      },
      webpush: {
        fcmOptions: {
          link: fullClickAction
        },
        notification: {
          title,
          body,
          icon: `${baseUrl}/logo-mdtv.png`,
          badge: `${baseUrl}/favicon.png`,
          ...(imageUrl && { image: imageUrl }),
          actions: [
            {
              action: 'watch',
              title: '▶ Tonton Sekarang'
            }
          ],
          data: {
            url: fullClickAction,
            click_action: fullClickAction,
            link: fullClickAction,
            dramaId: parsedDramaId || '',
            ep: parsedEp || '',
          }
        }
      },
      android: {
        notification: {
          title,
          body,
          icon: 'ic_stat_name',
          ...(imageUrl && { image: imageUrl }),
        },
        data: {
          click_action: fullClickAction,
          url: fullClickAction,
          link: fullClickAction,
          dramaId: parsedDramaId || '',
          ep: parsedEp || '',
          title: title || '',
          body: body || '',
          ...(imageUrl && { image: imageUrl, imageUrl: imageUrl })
        }
      },
      data: {
        click_action: fullClickAction,
        url: fullClickAction,
        link: fullClickAction,
        dramaId: parsedDramaId || '',
        ep: parsedEp || '',
        title: title || '',
        body: body || '',
        ...(imageUrl && { image: imageUrl, imageUrl: imageUrl })
      },
      tokens
    };

    const response = await getMessaging().sendEachForMulticast(message);
    
    // Optional: Clean up invalid tokens
    const invalidTokens: string[] = [];
    response.responses.forEach((res, idx) => {
      if (!res.success && res.error && (res.error.code === 'messaging/invalid-registration-token' || res.error.code === 'messaging/registration-token-not-registered')) {
        invalidTokens.push(tokens[idx]);
      }
    });

    if (invalidTokens.length > 0) {
      console.log('Found invalid tokens, cleanup required', invalidTokens.length);
      // Can add DB deletion here if needed
    }

    return NextResponse.json({ 
      success: true, 
      sent: response.successCount, 
      failed: response.failureCount 
    });
  } catch (err: any) {
    console.error("Failed to send push notification:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
