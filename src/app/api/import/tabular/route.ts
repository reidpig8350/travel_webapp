import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { repositories } from '@/lib/repositories';
import { sourceType } from '@/lib/trips';
import { normalizeDate, normalizeTime } from '@/lib/importers/parser';
import { ColumnMapping } from '@/lib/importers/types';
import { extractGoogleMapsUrl, parseGoogleMapsInput, searchCoordinates } from '@/lib/maps';
import type { NewItinerary } from '@/lib/repositories/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { tripId, rows, mapping, autoGeocode = true } = body as {
      tripId: string;
      rows: string[][];
      mapping: ColumnMapping;
      autoGeocode?: boolean;
    };

    if (!tripId) {
      return NextResponse.json({ error: '缺少 tripId' }, { status: 400 });
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: '沒有可匯入的行程資料' }, { status: 400 });
    }

    const { trip, itinerary } = await repositories(tripId);

    // 依據 mapping 轉換出行程物件清單
    const parsedItems: { item: NewItinerary; rawMapUrl: string }[] = [];

    for (const row of rows) {
      // 若該列全為空則跳過
      if (!row || !row.some(cell => String(cell || '').trim() !== '')) {
        continue;
      }

      const rawDate = mapping.dateCol !== undefined ? row[mapping.dateCol] : '';
      const rawTime = mapping.timeCol !== undefined ? row[mapping.timeCol] : '';
      const rawSpot = mapping.spotNameCol !== undefined ? row[mapping.spotNameCol] : '';
      const rawCategory = mapping.categoryCol !== undefined ? row[mapping.categoryCol] : '';
      const rawCountry = mapping.countryCol !== undefined ? row[mapping.countryCol] : '';
      const rawCity = mapping.cityCol !== undefined ? row[mapping.cityCol] : '';
      const rawNotes = mapping.notesCol !== undefined ? row[mapping.notesCol] : '';
      const rawMapUrl = mapping.mapUrlCol !== undefined ? row[mapping.mapUrlCol] : '';
      const rawLat = mapping.latCol !== undefined ? Number(row[mapping.latCol]) : 0;
      const rawLng = mapping.lngCol !== undefined ? Number(row[mapping.lngCol]) : 0;
      const rawTicket = mapping.ticketStatusCol !== undefined ? row[mapping.ticketStatusCol] : '';
      const rawCost = mapping.costEstimateCol !== undefined ? Number(row[mapping.costEstimateCol]) : 0;

      const spotName = String(rawSpot || '').trim();
      const date = normalizeDate(String(rawDate || ''));
      const mapUrl = String(rawMapUrl || '').trim();

      // 景點名稱、日期、地圖網址皆無則跳過
      if (!spotName && !date && !mapUrl) {
        continue;
      }

      let notes = String(rawNotes || '').trim();
      if (mapUrl && !notes.includes(mapUrl)) {
        notes = notes ? `${notes}\n${mapUrl}` : mapUrl;
      }

      const item: NewItinerary = {
        date: date || new Date().toISOString().slice(0, 10),
        time: normalizeTime(String(rawTime || '')),
        spot_name: spotName || '未命名景點',
        category: String(rawCategory || '').trim() || '景點',
        country: String(rawCountry || '').trim(),
        city: String(rawCity || '').trim(),
        ticket_status: String(rawTicket || '').trim() || '免門票',
        cost_estimate: isNaN(rawCost) ? 0 : rawCost,
        notes,
        lat: isNaN(rawLat) ? 0 : rawLat,
        lng: isNaN(rawLng) ? 0 : rawLng,
        completed: false,
      };

      parsedItems.push({ item, rawMapUrl: mapUrl });
    }

    if (parsedItems.length === 0) {
      return NextResponse.json({ error: '解析後無有效行程資料' }, { status: 400 });
    }

    // 地理編碼與 Google Maps 連結座標補齊
    if (autoGeocode) {
      // 限制並發或順序處理，避免打滿外部 Geocoding API 限制
      for (const { item, rawMapUrl } of parsedItems) {
        // 1. 優先檢查專屬地圖網址欄位，次之檢查 notes 或 spot_name 是否帶有 Google Maps URL
        const mapsUrl =
          extractGoogleMapsUrl(rawMapUrl) ||
          (rawMapUrl.startsWith('http') ? rawMapUrl : null) ||
          extractGoogleMapsUrl(item.notes) ||
          extractGoogleMapsUrl(item.spot_name);

        if (mapsUrl) {
          try {
            const loc = await parseGoogleMapsInput(mapsUrl);
            if (loc.success && loc.lat && loc.lng) {
              item.lat = loc.lat;
              item.lng = loc.lng;
              if (loc.country && !item.country) item.country = loc.country;
              if (loc.city && !item.city) item.city = loc.city;
              if (loc.spotName && (!item.spot_name || item.spot_name === '未命名景點')) {
                item.spot_name = loc.spotName;
              }
            }
          } catch {
            // 忽略單筆 URL 解析失敗
          }
        }

        // 2. 若仍無經緯度且有景點名稱，嘗試地名搜尋
        if (item.lat === 0 && item.lng === 0 && item.spot_name && item.spot_name !== '未命名景點') {
          try {
            const query = [item.country, item.city, item.spot_name].filter(Boolean).join(' ');
            const geo = await searchCoordinates(query || item.spot_name);
            if (geo) {
              item.lat = geo.lat;
              item.lng = geo.lng;
              if (geo.country && !item.country) item.country = geo.country;
              if (geo.city && !item.city) item.city = geo.city;
            }
          } catch {
            // 忽略單筆 Geocode 失敗
          }
        }
      }
    }

    const finalItems = parsedItems.map(p => p.item);

    // 依旅行資料來源類型寫入
    const isAppDb = sourceType(trip) === 'APP_DB';

    if (isAppDb) {
      const tripRef = firestore.collection('trips').doc(trip.id);
      const itineraryCol = tripRef.collection('itinerary');

      const lastSnap = await itineraryCol.orderBy('position', 'desc').limit(1).get();
      let nextPos = lastSnap.empty ? 0 : Number(lastSnap.docs[0].data().position ?? -1) + 1;

      const operations: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

      for (const item of finalItems) {
        const id = randomUUID();
        const docRef = itineraryCol.doc(id);
        const currentPos = nextPos++;
        operations.push(batch => {
          batch.set(docRef, {
            ...item,
            id,
            position: currentPos,
          });
        });
      }

      const chunkSize = 400;
      for (let i = 0; i < operations.length; i += chunkSize) {
        const batch = firestore.batch();
        operations.slice(i, i + chunkSize).forEach(op => op(batch));
        await batch.commit();
      }
    } else {
      // Google Sheet 模式：透過 repository 逐筆加入
      for (const item of finalItems) {
        await itinerary.add(item);
      }
    }

    return NextResponse.json({
      success: true,
      tripId: trip.id,
      tripName: trip.name,
      importedCount: finalItems.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '匯入行程失敗';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
