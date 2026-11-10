import { NextRequest, NextResponse } from 'next/server';
import { handleGoogleCallback, setSessionCookie } from '@/lib/auth';

function getRedirectUri(request: NextRequest): string {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
  const proto = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  return process.env.GOOGLE_OAUTH_REDIRECT_URI || `${proto}://${host}/api/auth/callback/google`;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    console.warn('Google OAuth returned error:', error);
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error)}`, request.url)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL('/login?error=missing_code', request.url)
    );
  }

  const redirectUri = getRedirectUri(request);
  const result = await handleGoogleCallback(code, redirectUri);

  if (!result.allowed) {
    if (result.rawEmail) {
      return NextResponse.redirect(
        new URL(
          `/login?error=unauthorized&email=${encodeURIComponent(result.rawEmail)}`,
          request.url
        )
      );
    }
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent(result.error || '登入失敗')}`,
        request.url
      )
    );
  }

  // 登入成功，寫入安全 Session Cookie
  if (result.user) {
    await setSessionCookie(result.user);
  }

  return NextResponse.redirect(new URL('/', request.url));
}
