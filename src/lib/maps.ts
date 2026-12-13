/**
 * Google Maps 解析與地理編碼服務模組
 * 支援：
 * 1. 從文字中識別 Google Maps URL（短網址 maps.app.goo.gl、goo.gl/maps、長網址等）
 * 2. 伺服器端跟隨 HTTP 301/302 Redirect 展開短網址
 * 3. 正則萃取最高精準度的圖釘座標（!3d!4d 優先，次選 ?q=，再選 @lat,lng）
 * 4. 景點名稱解析（從 /maps/place/景點名/ 或分享文字前綴）
 * 5. 逆向地理編碼（Google Maps Geocoding API 優先，自動 fallback 至 OpenStreetMap Nominatim）
 * 6. 正向地名搜尋（Google Maps Geocoding API 優先，自動 fallback 至 Nominatim）
 */

export interface ParsedLocationResult {
  success: boolean;
  lat?: number;
  lng?: number;
  spotName?: string;
  country?: string;
  city?: string;
  formattedAddress?: string;
  resolvedUrl?: string;
  error?: string;
}

const geoCache = new Map<string, any>();

/**
 * 從任意使用者輸入文字中找出 Google Maps 網址
 */
export function extractGoogleMapsUrl(text: string): string | null {
  if (!text || typeof text !== 'string') return null;

  // 匹配 maps.app.goo.gl, goo.gl/maps, google.com/maps, maps.google.com 等
  // 僅匹配合法 URL 字元，遇到中文、全形標點或空白即中止
  const urlRegex = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*(?:goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\/[a-zA-Z0-9_.~!*'();:@&=+$,/?%#[-\]]*)/i;
  const match = text.match(urlRegex);
  if (!match) return null;

  // 清除尾端可能不小心選取的標點符號，例如括號或逗號
  let cleaned = match[1].replace(/[),.，。]+$/, '');
  return cleaned;
}

/**
 * 從使用者分享文字中嘗試提取景點名稱前綴（例如手機 App 常出現的「莫札特故居 https://maps.app.goo.gl/...」）
 */
export function extractSpotNamePrefix(text: string, matchedUrl: string): string | null {
  if (!text || !matchedUrl) return null;
  const index = text.indexOf(matchedUrl);
  if (index <= 0) return null;

  const prefix = text.slice(0, index).trim();
  // 去除常見分享前綴字樣
  const cleaned = prefix
    .replace(/^(來看看這個景點[：:\s]*|看看這個地點[：:\s]*|分享[：:\s]*|Check out this place[：:\s]*)/i, '')
    .trim();

  return cleaned.length > 0 && cleaned.length < 50 ? cleaned : null;
}

/**
 * 跟隨 HTTP 重導向展開短網址 (maps.app.goo.gl 或 goo.gl/maps)
 */
export async function resolveGoogleRedirects(url: string, maxHops = 5): Promise<string> {
  let currentUrl = url;

  for (let i = 0; i < maxHops; i++) {
    try {
      const parsed = new URL(currentUrl);
      // 網域安全性白名單驗證（單元測試環境允許 localhost）
      const isLocalTest = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      const validHost =
        isLocalTest ||
        parsed.hostname.endsWith('google.com') ||
        parsed.hostname.endsWith('goo.gl') ||
        parsed.hostname === 'maps.app.goo.gl' ||
        parsed.hostname.includes('google.');

      if (!validHost) {
        break;
      }

      // 如果當前 URL 已經包含圖釘座標 (!3d!4d) 或視角中心 (@lat,lng)，可提早結束
      if (/!3d-?\d+\.\d+!4d-?\d+\.\d+/.test(currentUrl) || /@-?\d+\.\d+,-?\d+\.\d+/.test(currentUrl)) {
        return currentUrl;
      }

      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
        },
      });

      const location = res.headers.get('location');
      if (location) {
        currentUrl = new URL(location, currentUrl).href;
        continue;
      }

      // 若回傳 200 OK，檢查 HTML 內容中是否有 meta refresh 或 staticmap 座標
      if (res.status === 200) {
        const html = await res.text();
        const refreshMatch = html.match(/meta\s+http-equiv=["']refresh["']\s+content=["'][^"']*url=([^"']+)["']/i);
        if (refreshMatch && refreshMatch[1]) {
          currentUrl = new URL(refreshMatch[1], currentUrl).href;
          continue;
        }

        // 檢查靜態地圖 meta 標籤中的座標
        const staticMapMatch = html.match(/maps\/api\/staticmap\?[^"']*center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i);
        if (staticMapMatch) {
          return `${currentUrl}#static_center=${staticMapMatch[1]},${staticMapMatch[2]}`;
        }
      }

      break;
    } catch (err) {
      console.warn('Error resolving redirect:', err);
      break;
    }
  }

  return currentUrl;
}

/**
 * 從 Google Maps 完整 URL 中解析經緯度與景點名稱
 */
export function parseCoordinatesAndSpotName(urlStr: string): {
  lat: number | null;
  lng: number | null;
  spotName: string | null;
} {
  let lat: number | null = null;
  let lng: number | null = null;
  let spotName: string | null = null;

  // 1. 萃取景點名稱 /maps/place/景點名稱/
  const placeMatch = urlStr.match(/\/maps\/place\/([^/@?#]+)/);
  if (placeMatch) {
    try {
      const decoded = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      if (decoded && !decoded.includes('google.com') && decoded !== 'Google Maps' && decoded !== '地圖') {
        spotName = decoded;
      }
    } catch {
      spotName = placeMatch[1].replace(/\+/g, ' ');
    }
  }

  // 2. 最高優先級：精確地標圖釘座標 !3d(lat)!4d(lng)
  const pinMatch = urlStr.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    lat = parseFloat(pinMatch[1]);
    lng = parseFloat(pinMatch[2]);
    return { lat, lng, spotName };
  }

  // 3. 次選：查詢座標 ?q=lat,lng 或 ll=lat,lng 或 daddr=lat,lng 或 query=lat,lng
  const queryCoordMatch = urlStr.match(/[?&](?:q|ll|query|daddr)=(-?\d+(?:\.\d+)?)(?:%2C|,)(-?\d+(?:\.\d+)?)/i);
  if (queryCoordMatch) {
    lat = parseFloat(queryCoordMatch[1]);
    lng = parseFloat(queryCoordMatch[2]);
    return { lat, lng, spotName };
  }

  // 4. 次選：地圖視角中心 @lat,lng
  const atMatch = urlStr.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    lat = parseFloat(atMatch[1]);
    lng = parseFloat(atMatch[2]);
    return { lat, lng, spotName };
  }

  // 5. 次選：靜態地圖中心 static_center=lat,lng
  const staticMatch = urlStr.match(/static_center=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (staticMatch) {
    lat = parseFloat(staticMatch[1]);
    lng = parseFloat(staticMatch[2]);
    return { lat, lng, spotName };
  }

  return { lat, lng, spotName };
}

/**
 * 使用 OpenStreetMap Nominatim 進行反向地理編碼 (Fallback 模式)
 */
export async function reverseGeocodeNominatim(
  lat: number,
  lng: number
): Promise<{ locationName: string; city: string; country: string } | null> {
  const cacheKey = `nom_rev_${lat.toFixed(4)}_${lng.toFixed(4)}`;
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'EuroTripTravelApp/1.0 (eurotrip.app.reid@gmail.com)',
        'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
      },
    });

    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const district =
        addr.suburb || addr.city_district || addr.quarter || addr.neighbourhood || addr.borough || '';
      let city =
        addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state || '';
      const country = addr.country || '';

      if (city === '臺北市' || city === '臺北') city = '台北';
      if (city === '新北市') city = '新北';

      const uniqueParts = Array.from(new Set([country, city, district].filter(Boolean)));
      const locationName =
        uniqueParts.length > 0
          ? uniqueParts.join(' · ')
          : data.display_name?.split(',').slice(0, 3).join(', ') || '';

      const result = { locationName, city, country };
      geoCache.set(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('Nominatim reverse geocode error:', err);
  }
  return null;
}

/**
 * 使用 Google Maps Geocoding API 進行反向地理編碼
 */
export async function reverseGeocodeGoogle(
  lat: number,
  lng: number,
  apiKey: string
): Promise<{ locationName: string; city: string; country: string } | null> {
  const cacheKey = `goog_rev_${lat.toFixed(4)}_${lng.toFixed(4)}`;
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&language=zh-TW`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const topResult = data.results[0];
        let country = '';
        let locality = '';
        let adminArea1 = '';
        let adminArea2 = '';

        for (const comp of topResult.address_components || []) {
          const types = comp.types || [];
          if (types.includes('country')) {
            country = comp.long_name;
          }
          if (types.includes('locality') || types.includes('postal_town')) {
            if (!locality) locality = comp.long_name;
          }
          if (types.includes('administrative_area_level_1')) {
            if (!adminArea1) adminArea1 = comp.long_name;
          }
          if (types.includes('administrative_area_level_2')) {
            if (!adminArea2) adminArea2 = comp.long_name;
          }
        }

        let city = locality || adminArea1 || adminArea2 || '';
        if (country === '台灣' || country === '臺灣') {
          if (adminArea1) city = adminArea1;
        }
        if (city === '臺北市' || city === '臺北') city = '台北';
        if (city === '新北市') city = '新北';

        const locationName = topResult.formatted_address || `${country} ${city}`.trim();
        const result = { locationName, city, country };
        geoCache.set(cacheKey, result);
        return result;
      }
    }
  } catch (err) {
    console.warn('Google reverse geocode error:', err);
  }

  // 自動 fallback 至 Nominatim
  return reverseGeocodeNominatim(lat, lng);
}

/**
 * 依經緯度反向查詢地名（智慧雙軌制）
 */
export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ locationName: string; city: string; country: string }> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (apiKey) {
    const res = await reverseGeocodeGoogle(lat, lng, apiKey);
    if (res) return res;
  }
  const res = await reverseGeocodeNominatim(lat, lng);
  return res || { locationName: '', city: '', country: '' };
}

/**
 * 使用 Google Geocoding API 依地名查詢座標
 */
export async function geocodeQueryGoogle(
  query: string,
  apiKey: string
): Promise<{ lat: number; lng: number; displayName: string; city?: string; country?: string } | null> {
  const cacheKey = `goog_geo_${query}`;
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      query
    )}&key=${apiKey}&language=zh-TW`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const top = data.results[0];
        const lat = top.geometry.location.lat;
        const lng = top.geometry.location.lng;
        const displayName = top.formatted_address;

        let country = '';
        let locality = '';
        let adminArea1 = '';
        let adminArea2 = '';

        for (const comp of top.address_components || []) {
          const types = comp.types || [];
          if (types.includes('country')) country = comp.long_name;
          if (types.includes('locality') || types.includes('postal_town')) {
            if (!locality) locality = comp.long_name;
          }
          if (types.includes('administrative_area_level_1')) {
            if (!adminArea1) adminArea1 = comp.long_name;
          }
          if (types.includes('administrative_area_level_2')) {
            if (!adminArea2) adminArea2 = comp.long_name;
          }
        }

        let city = locality || adminArea1 || adminArea2 || '';
        if (country === '台灣' || country === '臺灣') {
          if (adminArea1) city = adminArea1;
        }
        if (city === '臺北市' || city === '臺北') city = '台北';
        if (city === '新北市') city = '新北';

        const result = { lat, lng, displayName, city, country };
        geoCache.set(cacheKey, result);
        return result;
      }
    }
  } catch (err) {
    console.warn('Google geocoding error:', err);
  }
  return null;
}

/**
 * 使用 OpenStreetMap Nominatim 依地名查詢座標 (Fallback)
 */
export async function geocodeQueryNominatim(
  query: string
): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const cacheKey = `nom_geo_${query}`;
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'EuroTripTravelApp/1.0 (eurotrip.app.reid@gmail.com)' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.length > 0) {
        const result = {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon),
          displayName: data[0].display_name,
        };
        geoCache.set(cacheKey, result);
        return result;
      }
    }
  } catch (err) {
    console.warn('Nominatim geocoding error:', err);
  }
  return null;
}

/**
 * 依關鍵字搜尋座標（智慧雙軌制）
 */
export async function searchCoordinates(
  query: string
): Promise<{ lat: number; lng: number; displayName: string; city?: string; country?: string } | null> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (apiKey) {
    const res = await geocodeQueryGoogle(query, apiKey);
    if (res) return res;
  }
  return geocodeQueryNominatim(query);
}

/**
 * 核心解析入口：處理使用者輸入字串（可為包含 Google Maps 網址的任意剪貼文字）
 */
export async function parseGoogleMapsInput(input: string): Promise<ParsedLocationResult> {
  if (!input || typeof input !== 'string') {
    return { success: false, error: '未輸入任何內容' };
  }

  // 1. 萃取 Google Maps URL
  const extractedUrl = extractGoogleMapsUrl(input);
  if (!extractedUrl) {
    return { success: false, error: '未在輸入文字中找到有效的 Google Maps 連結' };
  }

  // 嘗試取得使用者貼上文字中的景點名稱前綴
  const prefixName = extractSpotNamePrefix(input, extractedUrl);

  // 2. 跟隨 Redirect 展開短網址
  const resolvedUrl = await resolveGoogleRedirects(extractedUrl);

  // 3. 從展開後的網址萃取經緯度與景點名稱
  const parsed = parseCoordinatesAndSpotName(resolvedUrl);

  let lat = parsed.lat;
  let lng = parsed.lng;
  let spotName = parsed.spotName || prefixName || undefined;

  // 4. 若網址中沒有直接帶座標（例如只有景點名稱或 place_id），嘗試以景點名進行正向搜尋
  if ((lat === null || lng === null) && spotName) {
    const geo = await searchCoordinates(spotName);
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }

  if (lat === null || lng === null) {
    return {
      success: false,
      resolvedUrl,
      spotName,
      error: '無法從此 Google Maps 連結解析出經緯度座標',
    };
  }

  // 5. 進行反向地理編碼以取得行政區（國家、城市）
  const reverse = await reverseGeocode(lat, lng);

  return {
    success: true,
    lat,
    lng,
    spotName: spotName || reverse.locationName.split(' · ')[0] || undefined,
    country: reverse.country || undefined,
    city: reverse.city || undefined,
    formattedAddress: reverse.locationName || undefined,
    resolvedUrl,
  };
}
