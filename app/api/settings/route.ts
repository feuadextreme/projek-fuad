import { NextResponse } from 'next/server';
import { db } from '../../db';
import { appSettings } from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function GET() {
  try {
    const settings = await db.select().from(appSettings).where(eq(appSettings.id, 'default')).limit(1);
    if (settings.length > 0) {
      return NextResponse.json({ success: true, data: settings[0] });
    }
    return NextResponse.json({ success: true, data: null });
  } catch (error) {
    return NextResponse.json({ success: false, message: 'Gagal mengambil pengaturan' }, { status: 500 });
  }
}
