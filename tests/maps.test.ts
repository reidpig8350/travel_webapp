import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  extractGoogleMapsUrl,
  extractSpotNamePrefix,
  parseCoordinatesAndSpotName,
  resolveGoogleRedirects,
  parseGoogleMapsInput,
} from '../src/lib/maps';

test('extractGoogleMapsUrl extracts valid Google Maps URLs from various text formats', () => {
  // 1. 純短網址
  assert.equal(
    extractGoogleMapsUrl('https://maps.app.goo.gl/AbCdEf123'),
    'https://maps.app.goo.gl/AbCdEf123'
  );

  // 2. goo.gl/maps 短網址
  assert.equal(
    extractGoogleMapsUrl('https://goo.gl/maps/xyz890'),
    'https://goo.gl/maps/xyz890'
  );

  // 3. 完整桌面版網址
  assert.equal(
    extractGoogleMapsUrl('https://www.google.com/maps/place/Salzburg/@47.8095,13.055,15z'),
    'https://www.google.com/maps/place/Salzburg/@47.8095,13.055,15z'
  );

  // 4. 手機 App 夾帶中文分享文字
  assert.equal(
    extractGoogleMapsUrl('看看這個景點：薩爾斯堡主教座堂 https://maps.app.goo.gl/testPin，真的很美！'),
    'https://maps.app.goo.gl/testPin'
  );

  // 5. 無效字串回傳 null
  assert.equal(extractGoogleMapsUrl('這只是普通文字沒有任何連結'), null);
  assert.equal(extractGoogleMapsUrl('https://facebook.com/something'), null);
});

test('extractSpotNamePrefix extracts spot name from share message', () => {
  const url = 'https://maps.app.goo.gl/testPin';
  assert.equal(
    extractSpotNamePrefix('薩爾斯堡主教座堂 https://maps.app.goo.gl/testPin', url),
    '薩爾斯堡主教座堂'
  );

  assert.equal(
    extractSpotNamePrefix('看看這個地點：米拉貝爾花園 https://maps.app.goo.gl/testPin', url),
    '米拉貝爾花園'
  );

  assert.equal(
    extractSpotNamePrefix('Check out this place: Mozart House https://maps.app.goo.gl/testPin', url),
    'Mozart House'
  );
});

test('parseCoordinatesAndSpotName parses !3d!4d, @, query params and spot names', () => {
  // 1. 優先圖釘座標 !3d!4d
  const res1 = parseCoordinatesAndSpotName(
    'https://www.google.com/maps/place/Mozart+House/@47.8000,13.0400,15z/data=!4m6!3m5!1s0x0!8m2!3d47.80295!4d13.04332'
  );
  assert.equal(res1.lat, 47.80295);
  assert.equal(res1.lng, 13.04332);
  assert.equal(res1.spotName, 'Mozart House');

  // 2. 視角中心 @lat,lng (當無 !3d!4d 時)
  const res2 = parseCoordinatesAndSpotName(
    'https://www.google.com/maps/place/%E6%96%AF%E5%A0%A1/@47.8095,13.055,15z'
  );
  assert.equal(res2.lat, 47.8095);
  assert.equal(res2.lng, 13.055);
  assert.equal(res2.spotName, '斯堡');

  // 3. 查詢座標 ?q=lat,lng
  const res3 = parseCoordinatesAndSpotName('https://maps.google.com/?q=48.2082,16.3738');
  assert.equal(res3.lat, 48.2082);
  assert.equal(res3.lng, 16.3738);

  // 4. static map center
  const res4 = parseCoordinatesAndSpotName(
    'https://www.google.com/maps#static_center=45.4387,12.3271'
  );
  assert.equal(res4.lat, 45.4387);
  assert.equal(res4.lng, 12.3271);
});

test('resolveGoogleRedirects follows HTTP 302 redirects to destination URL', async () => {
  const targetUrl =
    'https://www.google.com/maps/place/Salzburg/@47.8095,13.055,15z/data=!3d47.80949!4d13.05501';

  const server = http.createServer((req, res) => {
    if (req.url === '/short') {
      res.writeHead(302, { Location: targetUrl });
      res.end();
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise<void>(resolve => server.listen(0, resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const resolved = await resolveGoogleRedirects(`http://localhost:${port}/short`);
    assert.equal(resolved, targetUrl);
  } finally {
    server.close();
  }
});

test('parseGoogleMapsInput end-to-end parses valid input text with coordinates', async () => {
  const input =
    'https://www.google.com/maps/place/Salzburg+Cathedral/@47.7978,13.0468,17z/data=!3d47.79785!4d13.04689';
  const result = await parseGoogleMapsInput(input);

  assert.equal(result.success, true);
  assert.equal(result.lat, 47.79785);
  assert.equal(result.lng, 13.04689);
  assert.equal(result.spotName, 'Salzburg Cathedral');
});

test('parseGoogleMapsInput handles invalid or empty inputs gracefully', async () => {
  const res1 = await parseGoogleMapsInput('');
  assert.equal(res1.success, false);
  assert.match(res1.error || '', /未輸入/);

  const res2 = await parseGoogleMapsInput('not a url here');
  assert.equal(res2.success, false);
  assert.match(res2.error || '', /未在輸入文字中找到/);
});

