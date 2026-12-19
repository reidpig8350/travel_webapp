import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, getOAuth2Client } from '@/lib/auth';
import { getSafeUrl } from '@/lib/url';

export async function GET(request: NextRequest) {
  if (!await getCurrentUser()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const redirectUri = process.env.GOOGLE_SHEETS_REDIRECT_URI || getSafeUrl('/api/auth/google-sheets/callback', request).toString();
  const state = randomBytes(24).toString('base64url');
  const client = getOAuth2Client(redirectUri);
  const url = client.generateAuthUrl({ access_type: 'offline', prompt: 'consent select_account', state,
    scope: ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/spreadsheets'] });
  const response = NextResponse.redirect(url);
  response.cookies.set('sheet_oauth_state', state, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', maxAge: 600, path: '/api/auth/google-sheets/callback' });
  return response;
}
