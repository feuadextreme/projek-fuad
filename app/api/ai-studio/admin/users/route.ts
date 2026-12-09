import { NextResponse } from 'next/server';
import { db } from '../../../../db';
import { users, transactions } from '../../../../db/schema';
import { inArray, like, eq, and } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    // In a real app, verify admin session here.
    
    // Fetch users with aiPlan active, expired, monthly, or lifetime
    const aiUsers = await db.select().from(users).where(inArray(users.aiPlan, ['monthly', 'lifetime', 'expired']));
    
    // Calculate total revenue from transactions
    const txs = await db.select().from(transactions).where(like(transactions.packageId, 'AI_%'));
    let totalRevenue = 0;
    txs.forEach(tx => {
        if(tx.status === 'success') {
            totalRevenue += tx.amount || 0;
        }
    });

    return NextResponse.json({ success: true, users: aiUsers, totalRevenue });
  } catch (error) {
    console.error('Admin API Error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { action, userId } = body;

        if (action === 'send_reminder') {
            const userToRemind = await db.select().from(users).where(eq(users.id, userId));
            if(userToRemind.length > 0) {
                const u = userToRemind[0];
                // Simulating email sending
                console.log(`[EMAIL SENT] To: ${u.email} | Subject: Peringatan Langganan | Message: Masa langganan Fuad Drama AI Anda akan segera habis dalam waktu kurang dari 5 hari. Silakan perpanjang untuk terus menggunakan layanan.`);
                return NextResponse.json({ success: true, message: `Email peringatan berhasil dikirim ke ${u.email}` });
            }
        }
        
        return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
    } catch (e) {
        return NextResponse.json({ success: false, message: 'Error' }, { status: 500 });
    }
}
