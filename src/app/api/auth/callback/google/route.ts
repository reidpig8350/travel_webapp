import { NextRequest, NextResponse } from 'next/server';
import { handleGoogleCallback, setSessionCookie } from '@/lib/auth';
import { getSafeUrl } from '@/lib/url';

function getRedirectUri(request: NextRequest): string {
  return process.env.GOOGLE_OAUTH_REDIRECT_URI || getSafeUrl('/api/auth/callback/google', request).toString();
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    console.warn('Google OAuth returned error:', error);
    return NextResponse.redirect(
      getSafeUrl(`/login?error=${encodeURIComponent(error)}`, request)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      getSafeUrl('/login?error=missing_code', request)
    );
  }

  const redirectUri = getRedirectUri(request);
  const result = await handleGoogleCallback(code, redirectUri);

  if (!result.allowed) {
    if (result.rawEmail) {
      return NextResponse.redirect(
        getSafeUrl(
          `/login?error=unauthorized&email=${encodeURIComponent(result.rawEmail)}`,
          request
        )
      );
    }
    return NextResponse.redirect(
      getSafeUrl(
        `/login?error=${encodeURIComponent(result.error || '登入失敗')}`,
        request
      )
    );
  }

  // 登入成功，寫入安全 Session Cookie
  if (result.user) {
    await setSessionCookie(result.user);
  }

  return NextResponse.redirect(getSafeUrl('/', request));
}
