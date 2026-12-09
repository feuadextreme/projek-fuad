import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { adSettings } from '../../../../db/schema';
import { eq, sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Auto-migration hack untuk kolom baru
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN web_vast_url2 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad1 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad2 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN web_vast_url3 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN native_grid_ad_html TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_top_left_video TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_top_right_video TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_bottom_left_video TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_bottom_right_video TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_top_center_banner TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN vast_bottom_center_banner TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN android_interstitial_unit_id TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN ios_interstitial_unit_id TEXT`); } catch (e) { }

    // Tambahkan migrasi untuk AdMob Banner
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN admob_enabled INTEGER DEFAULT 0`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN admob_banner_id TEXT`); } catch (e) { }

    // Movie Ad Fields auto-migration
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_vast_url TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_vast_interval_min INTEGER DEFAULT 3`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_native_ad_html TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_1 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_2 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_3 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_4 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_5 TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN movie_banner_6 TEXT`); } catch (e) { }

    let result: any = await db.select().from(adSettings).get();

    // Seed default jika kosong
    if (!result) {
      const defaultSettings = {
        id: "global_settings",
        adsEnabled: true,
        freeEpisodeCount: 2,
        episodesUnlockedPerAd: 2,
        dailyAdUnlockLimit: 10,
        admobEnabled: true,
        admobBannerId: "ca-app-pub-2935147329387039/7747965751",
        androidUnitId: "ca-app-pub-2935147329387039/1768258646",
        iosUnitId: "ca-app-pub-2935147329387039/1768258646",
        androidInterstitialUnitId: "ca-app-pub-2935147329387039/3870082883",
        iosInterstitialUnitId: "ca-app-pub-2935147329387039/3870082883",
        webVastUrl: "https://sadpicture.com/dmm.FLzEdJGeNovuZJGhUJ/Re_mq9Ku/ZlUUlAkOPcTacqy/OOD/UC2/MbjCE/thNKzhIs4WNZTOYRyvN/Qe",
        webVastUrl2: "",
        webVastUrl3: "",
        nativeGridAdHtml: "",
        carouselBannerAdHtml: "",
        detailBannerAd1: "",
        detailBannerAd2: "",
        vastTopLeftVideo: "",
        vastTopRightVideo: "",
        vastBottomLeftVideo: "",
        vastBottomRightVideo: "",
        vastTopCenterBanner: "",
        vastBottomCenterBanner: "",
        r2AccessKey: process.env.R2_ACCESS_KEY_ID || "",
        r2SecretKey: process.env.R2_SECRET_ACCESS_KEY || "",
        r2Endpoint: process.env.R2_ENDPOINT || "https://94f369079299db81b3a9cfe1ba775fc6.r2.cloudflarestorage.com",
        r2BucketName: process.env.R2_BUCKET_NAME || "mdtv-videos",
        r2PublicDomain: process.env.R2_PUBLIC_DOMAIN || "https://cdn.dramalokal.my.id",
      };
      await db.insert(adSettings).values(defaultSettings);
      result = defaultSettings;
    } else {
      if (!result.webVastUrl) result.webVastUrl = "https://sadpicture.com/dmm.FLzEdJGeNovuZJGhUJ/Re_mq9Ku/ZlUUlAkOPcTacqy/OOD/UC2/MbjCE/thNKzhIs4WNZTOYRyvN/Qe";
      if (!result.webVastUrl2) result.webVastUrl2 = "";
      if (!result.webVastUrl3) result.webVastUrl3 = "";
      if (!result.nativeGridAdHtml) result.nativeGridAdHtml = "";
      if (!result.carouselBannerAdHtml) result.carouselBannerAdHtml = "";
      if (!result.detailBannerAd1) result.detailBannerAd1 = "";
      if (!result.detailBannerAd2) result.detailBannerAd2 = "";
      if (!result.vastTopLeftVideo) result.vastTopLeftVideo = "";
      if (!result.vastTopRightVideo) result.vastTopRightVideo = "";
      if (!result.vastBottomLeftVideo) result.vastBottomLeftVideo = "";
      if (!result.vastBottomRightVideo) result.vastBottomRightVideo = "";
      if (!result.vastTopCenterBanner) result.vastTopCenterBanner = "";
      if (!result.vastBottomCenterBanner) result.vastBottomCenterBanner = "";
      if (result.admobEnabled === undefined) result.admobEnabled = false;
      if (!result.admobBannerId) result.admobBannerId = "ca-app-pub-2935147329387039/7747965751";
      if (!result.androidUnitId) result.androidUnitId = "ca-app-pub-2935147329387039/1768258646";
      if (!result.androidInterstitialUnitId || result.androidInterstitialUnitId === "test-1234") {
        result.androidInterstitialUnitId = "ca-app-pub-2935147329387039/3870082883";
      }
      if (!result.r2AccessKey && process.env.R2_ACCESS_KEY_ID) result.r2AccessKey = process.env.R2_ACCESS_KEY_ID;
      if (!result.r2SecretKey && process.env.R2_SECRET_ACCESS_KEY) result.r2SecretKey = process.env.R2_SECRET_ACCESS_KEY;
      if (!result.r2Endpoint) result.r2Endpoint = process.env.R2_ENDPOINT || "https://94f369079299db81b3a9cfe1ba775fc6.r2.cloudflarestorage.com";
      if (!result.r2BucketName) result.r2BucketName = process.env.R2_BUCKET_NAME || "mdtv-videos";
      if (!result.r2PublicDomain) result.r2PublicDomain = process.env.R2_PUBLIC_DOMAIN || "https://cdn.dramalokal.my.id";
    }

    return NextResponse.json({ data: result });
  } catch (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN android_interstitial_unit_id TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN ios_interstitial_unit_id TEXT`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN admob_enabled INTEGER DEFAULT 0`); } catch (e) { }
    try { await db.run(sql`ALTER TABLE ad_settings ADD COLUMN admob_banner_id TEXT`); } catch (e) { }

    const body = await request.json();
    const updateData: any = {};
    const allowedFields = [
      "adsEnabled", "freeEpisodeCount", "episodesUnlockedPerAd", "dailyAdUnlockLimit",
      "admobBannerId", "admobEnabled",
      "androidUnitId", "iosUnitId", "androidInterstitialUnitId", "iosInterstitialUnitId",
      "webVastUrl", "webVastUrl2", "webVastUrl3",
      "nativeGridAdHtml", "carouselBannerAdHtml", "detailBannerAd1", "detailBannerAd2",
      "vastTopLeftVideo", "vastTopRightVideo", "vastBottomLeftVideo", "vastBottomRightVideo",
      "vastTopCenterBanner", "vastBottomCenterBanner", "r2AccessKey", "r2SecretKey",
      "r2Endpoint", "r2BucketName", "r2PublicDomain",
      "movieVastUrl", "movieVastUrl2", "movieVastUrl3", "movieVastIntervalMin", "movieNativeAdHtml",
      "movieBanner1", "movieBanner2", "movieBanner3", "movieBanner4", "movieBanner5", "movieBanner6"
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field];
      }
    }

    await db.update(adSettings).set(updateData).where(eq(adSettings.id, "global_settings"));
    return NextResponse.json({ message: "Ad settings updated successfully", data: updateData });
  } catch (error) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}