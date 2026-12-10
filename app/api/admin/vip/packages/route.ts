import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../db';
import { subscriptionPlans   } from '../../../../db/schema';
import { eq } from 'drizzle-orm';

const DEFAULT_VIP_PACKAGES = [
  {
    id: 'vip_7_hari',
    name: 'VIP 7 Hari (Mingguan)',
    durationDays: 7,
    price: 9000,
    promoLabel: 'HEMAT',
    isActive: true,
  },
  {
    id: 'vip_30_hari',
    name: 'VIP 30 Hari (Bulanan)',
    durationDays: 30,
    price: 25000,
    promoLabel: 'POPULER',
    isActive: true,
  },
  {
    id: 'vip_90_hari',
    name: 'VIP 90 Hari (3 Bulan)',
    durationDays: 90,
    price: 65000,
    promoLabel: 'TERBAIK',
    isActive: true,
  },
];

export async function GET() {
  try {
    let result = await db.select().from(subscriptionPlans);
    if (result.length === 0) {
      for (const pkg of DEFAULT_VIP_PACKAGES) {
        await db.insert(subscriptionPlans).values(pkg).onConflictDoNothing();
      }
      result = await db.select().from(subscriptionPlans);
    }
    return NextResponse.json({ data: result });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch packages" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newPackage = {
      id: `pkg_${Date.now()}`,
      name: body.name,
      durationDays: body.durationDays || 30,
      price: body.price,
      promoLabel: body.promoLabel || null,
      isActive: body.isActive !== undefined ? body.isActive : true
    };
    
    await db.insert(subscriptionPlans).values(newPackage);
    return NextResponse.json({ message: "VIP package created", data: newPackage }, { status: 201 });
  } catch (error) {
    console.error("POST Package Error:", error);
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
