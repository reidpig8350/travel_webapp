import fs from 'fs';
import path from 'path';
import { google } from 'googleapis';
import { cookies } from 'next/headers';
import { firestore } from './firestore';
import { AUTH_COOKIE_NAME, signSessionToken, verifySessionToken, UserSession } from './authSession';

export { AUTH_COOKIE_NAME, verifySessionToken };
export type { UserSession };

interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
  redirectUris: string[];
}

// 取得 GCP OAuth 憑證（支援專案根目錄的 oauth_client_secret.json 或環境變數）
export function getOAuthCredentials(): OAuthCredentials {
  const secretPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'oauth_client_secret.json');

  if (fs.existsSync(secretPath)) {
    try {
      const raw = fs.readFileSync(secretPath, 'utf-8');
      const data = JSON.parse(raw);
      const conf = data.web || data.installed || {};
      if (conf.client_id && conf.client_secret) {
        return {
          clientId: conf.client_id,
          clientSecret: conf.client_secret,
          redirectUris: conf.redirect_uris || [],
        };
      }
    } catch (e) {
      console.error('Error reading oauth_client_secret.json:', e);
    }
  }

  // Fallback 到環境變數
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';

  if (!clientId || !clientSecret) {
    throw new Error('找不到有效的 Google OAuth 憑證，請確認根目錄下的 oauth_client_secret.json 或環境變數設定。');
  }

  return {
    clientId,
    clientSecret,
    redirectUris: [],
  };
}

// 檢查 Gmail 是否符合白名單（靜態 ALLOWED_EMAILS 或已受邀至任一行程）
export async function isEmailAllowed(email: string): Promise<boolean> {
  const rawList = process.env.ALLOWED_EMAILS || '';
  const allowed = rawList
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);

  const normalized = email.trim().toLowerCase();

  // 商業化模式不設定白名單即開放 Google 帳號註冊；若設定則維持限制
  if (allowed.length === 0 || allowed.includes(normalized)) {
    return true;
  }

  // 若不在靜態白名單中，檢查 Firestore trips 是否有人邀請此信箱
  try {
    const snap = await firestore
      .collection('trips')
      .where('memberEmails', 'array-contains', normalized)
      .limit(1)
      .get();
    if (!snap.empty) {
      return true;
    }
  } catch (err) {
    console.error('Failed to check trip memberEmails in isEmailAllowed:', err);
  }

  return false;
}

// 建立 Google OAuth2 用戶端
export function getOAuth2Client(redirectUri: string) {
  const creds = getOAuthCredentials();
  return new google.auth.OAuth2(creds.clientId, creds.clientSecret, redirectUri);
}

// 產生 Google 登入轉導網址
export function getGoogleAuthUrl(redirectUri: string): string {
  const oauth2Client = getOAuth2Client(redirectUri);
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
      'openid',
    ],
    prompt: 'select_account', // 讓使用者能切換 Gmail 帳號
  });
}

// 處理 OAuth 授權碼回傳，驗證並取得使用者資料
export async function handleGoogleCallback(
  code: string,
  redirectUri: string
): Promise<{ allowed: boolean; user?: Omit<UserSession, 'exp'>; rawEmail?: string; error?: string }> {
  try {
    const oauth2Client = getOAuth2Client(redirectUri);
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();

    if (!data.email || !data.id || data.verified_email === false) {
      return { allowed: false, error: '無法取得 Google 帳號識別資訊' };
    }

    const email = data.email.toLowerCase().trim();
    const allowed = await isEmailAllowed(email);

    if (!allowed) {
      return { allowed: false, rawEmail: email };
    }

    return {
      allowed: true,
      user: {
        googleSub: data.id,
        email,
        name: data.name || email.split('@')[0],
        picture: data.picture || '',
      },
    };
  } catch (err: any) {
    console.error('Google OAuth callback failed:', err);
    return { allowed: false, error: err.message || 'OAuth 驗證失敗' };
  }
}

// 取得當前請求的登入 Session
export async function getCurrentUser(): Promise<UserSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

// 設定 Session Cookie
export async function setSessionCookie(user: Omit<UserSession, 'exp'>) {
  const token = await signSessionToken(user, 30);
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60, // 30 天
    path: '/',
  });
}

// 清除 Session Cookie
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
}
