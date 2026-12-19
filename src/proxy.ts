import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/lib/authSession';
import { getSafeUrl } from '@/lib/url';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 公開白名單路徑（不需登入驗證）
  const isPublicRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname.match(/\.(png|jpg|jpeg|gif|svg|ico|webp)$/i);

  if (isPublicRoute) {
    // 若已登入的使用者試圖前往 /login，直接導回首頁
    if (pathname === '/login') {
      const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
      const session = await verifySessionToken(token);
      if (session) {
        return NextResponse.redirect(getSafeUrl('/', request));
      }
    }
    return NextResponse.next();
  }

  // 驗證 Session Cookie
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    // API 請求回傳 401 Unauthorized
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Unauthorized', message: '請先登入 Google 帳號以取得授權' },
        { status: 401 }
      );
    }

    // 一般網頁重導向至 /login
    const loginUrl = getSafeUrl('/login', request);
    if (pathname !== '/') {
      loginUrl.searchParams.set('from', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * 匹配所有路徑，排除 Next.js 內部資源與特定靜態副檔名
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
