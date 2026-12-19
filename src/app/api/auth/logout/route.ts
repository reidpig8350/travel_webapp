import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';
import { getSafeUrl } from '@/lib/url';

export async function GET(request: NextRequest) {
  await clearSessionCookie();
  return NextResponse.redirect(getSafeUrl('/login', request));
}

export async function POST() {
  await clearSessionCookie();
  return NextResponse.json({ success: true });
}
