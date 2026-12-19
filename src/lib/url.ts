import { NextRequest } from 'next/server';

/**
 * 取得支援 Reverse Proxy (Cloud Run / Nginx / Docker) 的正確外部網址
 * 避免因容器內部綁定 0.0.0.0 或內部 PORT 導致 redirect 到 0.0.0.0
 */
export function getSafeUrl(targetPath: string, request: NextRequest): URL {
  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    'localhost:3000';
  const proto =
    request.headers.get('x-forwarded-proto') ||
    (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
  const base = `${proto}://${host}`;
  return new URL(targetPath, base);
}
