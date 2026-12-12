import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getR2Config } from "../../../lib/r2";

/**
 * Handles direct MP4 video uploads to Cloudflare R2.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".mp4") && file.type !== "video/mp4") {
      return NextResponse.json({ error: "Only MP4 files are allowed" }, { status: 400 });
    }

    const r2 = getR2Config();
    if (!r2) {
      return NextResponse.json(
        { error: "Konfigurasi Cloudflare R2 belum diisi di Admin Settings atau Env Vars." },
        { status: 500 },
      );
    }

    const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const key = `videos/${Date.now()}_${cleanFileName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    await r2.s3.send(
      new PutObjectCommand({
        Bucket: r2.bucketName,
        Key: key,
        Body: buffer,
        ContentType: file.type || "video/mp4",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const cdnUrl = r2.publicDomain ? `${r2.publicDomain}${key}` : key;
    return NextResponse.json({ url: cdnUrl, message: "Upload successful" }, { status: 200 });
  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: error.message || "Failed to upload file" }, { status: 500 });
  }
}
