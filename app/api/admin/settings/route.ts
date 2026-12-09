import { NextResponse } from 'next/server';
import { db } from '../../../db';
import { appSettings } from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { privacyPolicy, termsConditions, supportContact, genres, years } = body;

    const existing = await db.select().from(appSettings).where(eq(appSettings.id, 'default')).limit(1);

    if (existing.length > 0) {
      await db.update(appSettings)
        .set({
          privacyPolicy: privacyPolicy !== undefined ? privacyPolicy : existing[0].privacyPolicy,
          termsConditions: termsConditions !== undefined ? termsConditions : existing[0].termsConditions,
          supportContact: supportContact !== undefined ? supportContact : existing[0].supportContact,
          genres: genres !== undefined ? genres : existing[0].genres,
          years: years !== undefined ? years : existing[0].years,
        })
        .where(eq(appSettings.id, 'default'));
    } else {
      await db.insert(appSettings).values({
        id: 'default',
        privacyPolicy: privacyPolicy || null,
        termsConditions: termsConditions || null,
        supportContact: supportContact || null,
        genres: genres || null,
        years: years || null,
      });
    }

    return NextResponse.json({ success: true, message: 'Pengaturan berhasil diperbarui' });
  } catch (error) {
    console.error('Update settings error:', error);
    return NextResponse.json({ success: false, message: 'Gagal memperbarui pengaturan' }, { status: 500 });
  }
}
