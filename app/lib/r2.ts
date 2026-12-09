import { S3Client } from "@aws-sdk/client-s3";
import { db } from "../db";
import { adSettings } from "../db/schema";

export interface R2ClientConfig {
  s3: S3Client;
  bucketName: string;
  publicDomain: string;
}

/**
 * Loads Cloudflare R2 credentials from ad_settings with environment variable fallbacks
 * and builds an S3-compatible client along with the normalized CDN public URL prefix.
 */
export function getR2Config(): R2ClientConfig | null {
  const settings = db.select().from(adSettings).get();
  const accessKeyId = settings?.r2AccessKey || process.env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = settings?.r2SecretKey || process.env.R2_SECRET_ACCESS_KEY || "";
  const endpoint =
    settings?.r2Endpoint ||
    process.env.R2_ENDPOINT ||
    "https://94f369079299db81b3a9cfe1ba775fc6.r2.cloudflarestorage.com";
  const bucketName = settings?.r2BucketName || process.env.R2_BUCKET_NAME || "mdtv-videos";
  let publicDomain =
    settings?.r2PublicDomain || process.env.R2_PUBLIC_DOMAIN || "https://cdn.dramalokal.my.id";

  if (!accessKeyId || !secretAccessKey || !endpoint || !bucketName) {
    return null;
  }

  if (publicDomain && !publicDomain.endsWith("/")) {
    publicDomain += "/";
  }

  const s3 = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { s3, bucketName, publicDomain };
}
