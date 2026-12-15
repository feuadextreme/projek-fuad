import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { creatorPartners, dramas } from '../../../../db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Quick assign/unassign a drama to this partner
    if (body.assignDramaId) {
      await db.update(dramas).set({ partnerId: id === 'original' ? null : id }).where(eq(dramas.id, body.assignDramaId));
      return NextResponse.json({ message: 'Pemilik drama berhasil diperbarui' });
    }
    if (body.unassignDramaId) {
      await db.update(dramas).set({ partnerId: null }).where(eq(dramas.id, body.unassignDramaId));
      return NextResponse.json({ message: 'Drama dilepas dari partner (kembali ke Original)' });
    }

    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Nama kreator wajib diisi' }, { status: 400 });
    }

    const updateData = {
      name,
      channelName: String(body.channelName || '').trim() || null,
      channelUrl: String(body.channelUrl || '').trim() || null,
      contact: String(body.contact || '').trim() || null,
      bankInfo: String(body.bankInfo || '').trim() || null,
      notes: String(body.notes || '').trim() || null,
    };

    await db.update(creatorPartners).set(updateData).where(eq(creatorPartners.id, id));
    return NextResponse.json({ message: 'Data partner berhasil diperbarui', data: { id, ...updateData } });
  } catch (error) {
    console.error('PUT /api/admin/partners/[id] error:', error);
    return NextResponse.json({ error: 'Gagal memperbarui partner' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    // Unassign dramas first so no drama is deleted or orphaned
    await db.update(dramas).set({ partnerId: null }).where(eq(dramas.partnerId, id));
    await db.delete(creatorPartners).where(eq(creatorPartners.id, id));
    return NextResponse.json({ message: 'Partner kreator berhasil dihapus (drama tetap aman sebagai Original)' });
  } catch (error) {
    console.error('DELETE /api/admin/partners/[id] error:', error);
    return NextResponse.json({ error: 'Gagal menghapus partner' }, { status: 500 });
  }
}
