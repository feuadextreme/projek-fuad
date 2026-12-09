import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../db';
import { adSettings } from '../../db/schema';

export async function GET(request: NextRequest) {
  try {
    // 1. Determine target VAST URL from query param or from database
    let targetUrl = request.nextUrl.searchParams.get('url');
    if (!targetUrl) {
      const settings = await db.select().from(adSettings).get();
      const vast1 = settings?.webVastUrl;
      const vast2 = settings?.webVastUrl2;
      const vast3 = settings?.webVastUrl3;
      
      let availableVasts = [];
      if (vast1 && vast1.trim() !== '') availableVasts.push(vast1);
      if (vast2 && vast2.trim() !== '') availableVasts.push(vast2);
      if (vast3 && vast3.trim() !== '') availableVasts.push(vast3);
      
      if (availableVasts.length > 0) {
        // Pilih acak antara VAST 1 dan VAST 2 jika keduanya diisi
        targetUrl = availableVasts[Math.floor(Math.random() * availableVasts.length)];
      } else {
        targetUrl = "https://sadpicture.com/dmm.FLzEdJGeNovuZJGhUJ/Re_mq9Ku/ZlUUlAkOPcTacqy/OOD/UC2/MbjCE/thNKzhIs4WNZTOYRyvN/Qe";
      }

      var vastTopLeftVideo = settings?.vastTopLeftVideo || "";
      var vastTopRightVideo = settings?.vastTopRightVideo || "";
      var vastBottomLeftVideo = settings?.vastBottomLeftVideo || "";
      var vastBottomRightVideo = settings?.vastBottomRightVideo || "";
      var vastTopCenterBanner = settings?.vastTopCenterBanner || "";
      var vastBottomCenterBanner = settings?.vastBottomCenterBanner || "";
    }

    // Set default to null, so clients know when to skip if no ad is returned (e.g. frequency cap)
    let videoUrl: string | null = null;
    let clickUrl = "";
    let impressionUrl = "";
    let startTrackingUrl = "";
    let impressionUrls: string[] = [];
    let startTrackingUrls: string[] = [];
    let duration = 30;

    // 2. Fetch VAST XML from ad server from backend (to bypass browser CORS)
    try {
      const clientIp = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '127.0.0.1';
      const userAgent = request.headers.get('user-agent') || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
      
      const fetchVastRecursive = async (url: string, depth = 0, collectedImps: string[] = [], collectedStarts: string[] = []): Promise<boolean> => {
        if (depth > 5) return false;
        
        // Node 18+ AbortSignal timeout
        const signal = AbortSignal.timeout(4000);
        
        try {
          const res = await fetch(url, {
            headers: { 'User-Agent': userAgent, 'X-Forwarded-For': clientIp, 'X-Real-IP': clientIp },
            signal: signal,
            cache: 'no-store'
          });

          if (!res.ok) return false;
          const xmlText = await res.text();
          
          const extract = (xml: string, tag: string) => {
              const regex = new RegExp(`<${tag}[^>]*>(?:\\s*<!\\[CDATA\\[\\s*)?(https?:\\/\\/[^\\]<]+)(?:\\s*\\]\\]>\\s*)?<\\/${tag}>`, 'gi');
              const matches = [];
              let match;
              while ((match = regex.exec(xml)) !== null) {
                  matches.push(match[1].trim().replace(/&amp;/g, '&'));
              }
              return matches;
          };

          const imps = extract(xmlText, 'Impression');
          if (imps.length) collectedImps.push(...imps);
          
          const startMatch = xmlText.match(/<Tracking[^>]*event=["']start["'][^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/Tracking>/gi);
          if (startMatch) {
              startMatch.forEach(m => {
                  const urlMatch = m.match(/(?:<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)/i);
                  if(urlMatch) collectedStarts.push(urlMatch[1].trim().replace(/&amp;/g, '&'));
              });
          }

          const wrappers = extract(xmlText, 'VASTAdTagURI');
          if (wrappers && wrappers.length > 0) {
              return await fetchVastRecursive(wrappers[0], depth + 1, collectedImps, collectedStarts);
          }
          
          let foundVideo = false;

          let videoUrlMatch = xmlText.match(/<MediaFile[^>]*type=["']video\/mp4["'][^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/MediaFile>/i);
          if (!videoUrlMatch) videoUrlMatch = xmlText.match(/<MediaFile[^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/MediaFile>/i);
          if (videoUrlMatch) { videoUrl = videoUrlMatch[1].trim(); foundVideo = true; }

          const clicks = extract(xmlText, 'ClickThrough');
          if (clicks.length > 0) clickUrl = clicks[0];
          
          impressionUrls = collectedImps;
          startTrackingUrls = collectedStarts;
          
          // Note: for compatibility with old code, we still set the single string if needed,
          // but we'll export impressionUrls arrays in the API response.
          if (collectedImps.length > 0) impressionUrl = collectedImps[0];
          if (collectedStarts.length > 0) startTrackingUrl = collectedStarts[0];

          const skipMatch = xmlText.match(/<Linear[^>]*skipoffset=["'](\d{2}):(\d{2}):(\d{2})["']/i);
          if (skipMatch) {
            const h = parseInt(skipMatch[1], 10);
            const m = parseInt(skipMatch[2], 10);
            const s = parseInt(skipMatch[3], 10);
            if (h >= 0 && m >= 0 && s >= 0) duration = (h * 3600) + (m * 60) + s;
          }
          return foundVideo;
        } catch (e) {
          // fetch timeout or error
          return false;
        }
      };

      await fetchVastRecursive(targetUrl, 0);
    } catch (fetchErr) {
      console.warn("VAST fetch fallback triggered:", fetchErr);
    }

    if (request.nextUrl.searchParams.get('mode') === 'redirect') {
      if (!videoUrl) {
        // Return a 1-second blank transparent video or just 404
        return new NextResponse(null, { status: 404 });
      }
      
      // Fire impressions in background forwarding the user's IP and User-Agent so ad networks count it
      const trackingHeaders = { 'User-Agent': userAgent, 'X-Forwarded-For': clientIp, 'X-Real-IP': clientIp };
      Promise.all(impressionUrls.map(u => fetch(u, { headers: trackingHeaders }).catch(()=>{})));
      Promise.all(startTrackingUrls.map(u => fetch(u, { headers: trackingHeaders }).catch(()=>{})));
      
      return NextResponse.redirect(videoUrl, 302);
    }

    return NextResponse.json({
      success: true,
      videoUrl,
      clickUrl,
      impressionUrl,
      startTrackingUrl,
      impressionUrls,
      startTrackingUrls,
      duration,
      vastUrl: targetUrl,
      vastTopLeftVideo,
      vastTopRightVideo,
      vastBottomLeftVideo,
      vastBottomRightVideo,
      vastTopCenterBanner,
      vastBottomCenterBanner
    });
  } catch (err) {
    console.error("VAST Proxy Error:", err);
    return NextResponse.json({
      success: false,
      videoUrl: null,
      clickUrl: "",
      duration: 30,
      vastTopLeftVideo: "",
      vastTopRightVideo: "",
      vastBottomLeftVideo: "",
      vastBottomRightVideo: "",
      vastTopCenterBanner: "",
      vastBottomCenterBanner: ""
    });
  }
}
