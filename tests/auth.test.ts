import assert from 'node:assert/strict';
import test from 'node:test';
import { encryptToken, decryptToken } from '../src/lib/tokenCrypto';
import { signSessionToken, verifySessionToken } from '../src/lib/authSession';

test('Sheet refresh token is encrypted and authenticated', () => {
  process.env.SHEET_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  const secret = 'refresh-token-example';
  const sealed = encryptToken(secret);
  assert.ok(!sealed.includes(secret));
  assert.equal(decryptToken(sealed), secret);
  const [iv, tag, ciphertext] = sealed.split('.');
  const changed = ciphertext.slice(0, -1) + (ciphertext.at(-1) === 'A' ? 'B' : 'A');
  assert.throws(() => decryptToken(`${iv}.${tag}.${changed}`));
});

test('signed session preserves Google subject and rejects tampering', async () => {
  process.env.AUTH_SECRET = 'test-auth-secret-please-replace';
  const token = await signSessionToken({ googleSub: 'google-user-1', email: 'User@Example.com' });
  const session = await verifySessionToken(token);
  assert.equal(session?.googleSub, 'google-user-1');
  assert.equal(session?.email, 'user@example.com');
  const [payload, signature] = token.split('.');
  assert.equal(await verifySessionToken(`${payload}A.${signature}`), null);
});
