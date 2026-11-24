// 支援 Next.js Edge Middleware 與 Node.js 的輕量 Web Crypto Session 工具
export const AUTH_COOKIE_NAME = 'euro_trip_auth_session';

export interface UserSession {
  googleSub: string;
  email: string;
  name?: string;
  picture?: string;
  exp: number; // 過期時間戳 (ms)
}

function getSecretKey(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET is required in production');
  return secret || 'development_only_secret_replace_before_deploy';
}

// 產生 HMAC-SHA256 簽名金鑰
async function getCryptoKey(secret: string) {
  const enc = new TextEncoder();
  return await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function base64UrlEncode(str: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str).toString('base64url');
  }
  // Edge runtime fallback
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'base64url').toString('utf-8');
  }
  // Edge runtime fallback
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return decodeURIComponent(escape(atob(base64)));
}

function base64UrlEncodeBuffer(buffer: ArrayBuffer): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(buffer).toString('base64url');
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToUint8(str: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(str, 'base64url'));
  }
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// 簽發 Session Token
export async function signSessionToken(
  user: Omit<UserSession, 'exp'>,
  expiresInDays: number = 30
): Promise<string> {
  const exp = Date.now() + expiresInDays * 24 * 60 * 60 * 1000;
  const payload: UserSession = {
    ...user,
    email: user.email.toLowerCase().trim(),
    exp,
  };

  const payloadStr = JSON.stringify(payload);
  const payloadB64 = base64UrlEncode(payloadStr);

  const secret = getSecretKey();
  const key = await getCryptoKey(secret);
  const enc = new TextEncoder();
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  const signatureB64 = base64UrlEncodeBuffer(signatureBuffer);

  return `${payloadB64}.${signatureB64}`;
}

// 驗證 Session Token
export async function verifySessionToken(token: string | undefined | null): Promise<UserSession | null> {
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, signatureB64] = parts;
    const secret = getSecretKey();
    const key = await getCryptoKey(secret);
    const enc = new TextEncoder();

    const signatureBytes = base64UrlDecodeToUint8(signatureB64);
    const isValid = await crypto.subtle.verify('HMAC', key, signatureBytes as unknown as BufferSource, enc.encode(payloadB64));

    if (!isValid) return null;

    const payloadJson = base64UrlDecode(payloadB64);
    const session: UserSession = JSON.parse(payloadJson);

    // 檢查過期
    if (!session.googleSub || !session.exp || Date.now() > session.exp) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}
