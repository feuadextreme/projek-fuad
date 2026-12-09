import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2Config } from "../../../../lib/r2";

/**
 * Generates a presigned PUT URL so admin browsers can upload videos directly to Cloudflare R2.
 */
export async function POST(req: Request) {
  try {
    const { filename, contentType } = await req.json();

    if (!filename || !contentType) {
      return NextResponse.json({ error: "Filename and contentType are required" }, { status: 400 });
    }

    const r2 = getR2Config();
    if (!r2) {
      return NextResponse.json(
        { error: "R2 configuration is missing in admin settings or env vars." },
        { status: 500 },
      );
    }

    const safeFilename = filename.replace(/[^a-zA-Z0-9.-]/g, "_");
    const key = `videos/${Date.now()}-${safeFilename}`;

    const command = new PutObjectCommand({
      Bucket: r2.bucketName,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(r2.s3, command, { expiresIn: 3600 });
    const publicUrl = r2.publicDomain ? `${r2.publicDomain}${key}` : key;

    return NextResponse.json({ uploadUrl, publicUrl, key });
  } catch (error: any) {
    console.error("Error generating presigned URL:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
