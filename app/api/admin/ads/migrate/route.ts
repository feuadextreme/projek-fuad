import { NextResponse } from 'next/server';
import { db } from '../../../../db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  let results = [];
  
  try {
    await db.run(sql`ALTER TABLE ad_settings ADD COLUMN web_vast_url2 TEXT DEFAULT ''`);
    results.push("Added web_vast_url2");
  } catch (e: any) {
    results.push(`web_vast_url2: ${e.message}`);
  }

  try {
    await db.run(sql`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad1 TEXT DEFAULT ''`);
    results.push("Added detail_banner_ad1");
  } catch (e: any) {
    results.push(`detail_banner_ad1: ${e.message}`);
  }

  try {
    await db.run(sql`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad2 TEXT DEFAULT ''`);
    results.push("Added detail_banner_ad2");
  } catch (e: any) {
    results.push(`detail_banner_ad2: ${e.message}`);
  }

  return NextResponse.json({ message: "Migration completed", results });
}
