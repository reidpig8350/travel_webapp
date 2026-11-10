import { NextRequest, NextResponse } from 'next/server';
import { getGoogleAuthUrl } from '@/lib/auth';

function getRedirectUri(request: NextRequest): string {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
  const proto = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  return process.env.GOOGLE_OAUTH_REDIRECT_URI || `${proto}://${host}/api/auth/callback/google`;
}

export async function GET(request: NextRequest) {
  try {
    const redirectUri = getRedirectUri(request);
    const authUrl = getGoogleAuthUrl(redirectUri);
    return NextResponse.redirect(authUrl);
  } catch (err: any) {
    console.error('Error starting Google auth:', err);
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(err.message || '無法啟動 Google 登入')}`, request.url)
    );
  }
}
