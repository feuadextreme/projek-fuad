import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { username, password } = body;

    // Check against Environment Variables or default credentials
    const validUser = process.env.ADMIN_USERNAME || 'mdtv';
    const validPass = process.env.ADMIN_PASSWORD || '085711@Feuad';

    if (username === validUser && password === validPass) {
      return NextResponse.json({
        success: true,
        message: 'Login berhasil!',
        token: 'mdtv_admin_auth_' + Date.now(),
        user: {
          username: validUser,
          role: 'SUPER ADMIN'
        }
      });
    } else {
      return NextResponse.json(
        { success: false, message: 'ID atau Password Admin tidak valid!' },
        { status: 401 }
      );
    }
  } catch (error) {
    console.error('Admin auth error:', error);
    return NextResponse.json(
      { success: false, message: 'Terjadi kesalahan pada server saat verifikasi login.' },
      { status: 500 }
    );
  }
}
