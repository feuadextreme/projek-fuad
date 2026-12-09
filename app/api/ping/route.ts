import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  // Legacy ping endpoint. We no longer track this to prevent ghost sessions.
  return NextResponse.json({ success: true });
}
