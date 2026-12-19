import { randomUUID } from 'crypto';
import { FieldValue } from '@google-cloud/firestore';
import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { getCurrentUser, getOAuth2Client } from '@/lib/auth';
import { requireDbUser } from '@/lib/trips';
import { encryptToken } from '@/lib/tokenCrypto';
import { firestore } from '@/lib/firestore';
import { getSafeUrl } from '@/lib/url';

export async function GET(request: NextRequest) {
  const responseTo = (result: string) => NextResponse.redirect(getSafeUrl(`/?sheets=${result}`, request));
  const state = request.nextUrl.searchParams.get('state');
  const stored = request.cookies.get('sheet_oauth_state')?.value;
  if (!state || !stored || state !== stored) return responseTo('invalid-state');
  const session = await getCurrentUser();
  if (!session) return responseTo('unauthorized');
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return responseTo('denied');
  try {
    const redirectUri =
      process.env.GOOGLE_SHEETS_REDIRECT_URI ||
      getSafeUrl('/api/auth/google-sheets/callback', request).toString();
    const client = getOAuth2Client(redirectUri);
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) throw new Error('Google did not return a refresh token');
    client.setCredentials(tokens);
    const profile = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
    if (profile.data.id !== session.googleSub) throw new Error('Google account does not match session');
    const user = await requireDbUser();

    const connectionId = randomUUID();
    await firestore
      .collection('users')
      .doc(user.id)
      .collection('connections')
      .doc(connectionId)
      .set({
        id: connectionId,
        ownerId: user.id,
        encryptedRefreshToken: encryptToken(tokens.refresh_token),
        createdAt: FieldValue.serverTimestamp(),
      });

    const response = responseTo('connected');
    response.cookies.set('sheet_oauth_state', '', {
      path: '/api/auth/google-sheets/callback',
      maxAge: 0,
    });
    return response;
  } catch (error) {
    console.error('Google Sheets OAuth failed:', error);
    return responseTo('failed');
  }
}
