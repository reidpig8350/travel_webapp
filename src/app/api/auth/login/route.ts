import { NextRequest, NextResponse } from 'next/server';
import { getGoogleAuthUrl } from '@/lib/auth';
import { getSafeUrl } from '@/lib/url';

function getRedirectUri(request: NextRequest): string {
  return process.env.GOOGLE_OAUTH_REDIRECT_URI || getSafeUrl('/api/auth/callback/google', request).toString();
}

export async function GET(request: NextRequest) {
  try {
    const redirectUri = getRedirectUri(request);
    const authUrl = getGoogleAuthUrl(redirectUri);
    return NextResponse.redirect(authUrl);
  } catch (err: any) {
    console.error('Error starting Google auth:', err);
    return NextResponse.redirect(
      getSafeUrl(`/login?error=${encodeURIComponent(err.message || '無法啟動 Google 登入')}`, request)
    );
  }
}
