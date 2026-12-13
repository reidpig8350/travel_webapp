import { NextResponse } from 'next/server';
import {
  parseGoogleMapsInput,
  reverseGeocode,
  searchCoordinates,
  extractGoogleMapsUrl,
} from '@/lib/maps';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lat = searchParams.get('lat');
  const lng = searchParams.get('lng');
  const query = searchParams.get('q');
  const urlParam = searchParams.get('url');

  // 1. 直接以 URL 參數解析 Google Maps 連結
  if (urlParam) {
    const result = await parseGoogleMapsInput(urlParam);
    return NextResponse.json(result);
  }

  // 2. 反向地理編碼 (Reverse Geocoding: 經緯度 -> 地名)
  if (lat && lng) {
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    if (!isNaN(latNum) && !isNaN(lngNum)) {
      const res = await reverseGeocode(latNum, lngNum);
      return NextResponse.json(res);
    }
    return NextResponse.json({ locationName: '', city: '', country: '' });
  }

  // 3. 正向地理編碼 (Forward Geocoding: 地名或網址 -> 經緯度)
  if (query) {
    // 若查詢字串實質上是 Google Maps 連結，轉交給網址解析器處理
    if (extractGoogleMapsUrl(query)) {
      const result = await parseGoogleMapsInput(query);
      return NextResponse.json(result);
    }

    const res = await searchCoordinates(query);
    if (res) {
      return NextResponse.json({
        lat: res.lat,
        lng: res.lng,
        displayName: res.displayName,
        city: res.city,
        country: res.country,
      });
    }
    return NextResponse.json({ error: 'NotFound' }, { status: 404 });
  }

  return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = body.text || body.url || body.input || '';

    if (!input || typeof input !== 'string') {
      return NextResponse.json({ success: false, error: '未提供有效字串' }, { status: 400 });
    }

    const result = await parseGoogleMapsInput(input);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || '解析失敗' },
      { status: 500 }
    );
  }
}
