import Papa from 'papaparse';
import { TabularData, ColumnMapping } from './types';

/**
 * 使用 PapaParse 剖析 TSV/CSV 字串
 * 100% 符合 RFC 4180，正確處理雙引號跳脫 ("")、儲存格內換行 (\n) 與定位字元 (\t)
 */
export function parseDelimitedText(rawText: string, delimiter?: string): TabularData {
  if (!rawText || !rawText.trim()) {
    return { headers: [], rows: [], totalRows: 0 };
  }

  const parsed = Papa.parse<string[]>(rawText.trim(), {
    delimiter: delimiter || undefined,
    header: false,
    skipEmptyLines: 'greedy',
  });

  const allRows = (parsed.data || [])
    .map(row => (Array.isArray(row) ? row.map(cell => String(cell ?? '').trim()) : []))
    .filter(row => row.some(cell => cell !== ''));

  if (allRows.length === 0) {
    return { headers: [], rows: [], totalRows: 0 };
  }

  // 取得最大欄位數，確保每列長度一致
  const maxCols = Math.max(...allRows.map(r => r.length));
  const normalizedRows = allRows.map(r => {
    if (r.length < maxCols) {
      return [...r, ...new Array(maxCols - r.length).fill('')];
    }
    return r;
  });

  const rawHeaders = normalizedRows[0];
  const headers = rawHeaders.map((h, i) => (h ? h : `欄位 ${i + 1}`));
  const rows = normalizedRows.slice(1);

  return {
    headers,
    rows,
    totalRows: rows.length,
  };
}

/**
 * 智慧推斷欄位映射關係
 */
export function inferColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};

  headers.forEach((header, index) => {
    const h = header.trim().toLowerCase();

    // 經緯度優先（避免被「地點」或「城市」模糊覆蓋）
    if (mapping.latCol === undefined && (/^lat$|緯度|latitude/.test(h) || h.includes('緯度'))) {
      mapping.latCol = index;
      return;
    }
    if (mapping.lngCol === undefined && (/^lng$|^lon$|經度|longitude/.test(h) || h.includes('經度'))) {
      mapping.lngCol = index;
      return;
    }

    // 日期
    if (mapping.dateCol === undefined && (h.includes('日期') || h === 'date' || h.startsWith('day'))) {
      mapping.dateCol = index;
      return;
    }

    // 時間
    if (mapping.timeCol === undefined && (h.includes('時間') || h.includes('時刻') || h === 'time')) {
      mapping.timeCol = index;
      return;
    }

    // Google Maps 網址 / 地圖連結（在景點與備註之前判斷）
    if (
      mapping.mapUrlCol === undefined &&
      (/(google\s*maps?|maps?|地圖|地標|導航)/.test(h) || (/(url|網址|連結)/.test(h) && !h.includes('備註')))
    ) {
      mapping.mapUrlCol = index;
      return;
    }

    // 景點名稱 / 地點
    if (
      mapping.spotNameCol === undefined &&
      (h.includes('景點') || h.includes('地點') || h.includes('名稱') || h.includes('目的地') || h === 'spot' || h === 'place')
    ) {
      mapping.spotNameCol = index;
      return;
    }

    // 類別
    if (mapping.categoryCol === undefined && (h.includes('類別') || h.includes('分類') || h === 'category' || h.includes('類型'))) {
      mapping.categoryCol = index;
      return;
    }

    // 國家
    if (mapping.countryCol === undefined && (h.includes('國家') || h === 'country')) {
      mapping.countryCol = index;
      return;
    }

    // 城市
    if (mapping.cityCol === undefined && (h.includes('城市') || h.includes('地區') || h === 'city')) {
      mapping.cityCol = index;
      return;
    }

    // 門票狀態
    if (mapping.ticketStatusCol === undefined && (h.includes('門票') || h.includes('票券') || h === 'ticket')) {
      mapping.ticketStatusCol = index;
      return;
    }

    // 預估費用
    if (
      mapping.costEstimateCol === undefined &&
      (h.includes('費用') || h.includes('預估') || h.includes('預算') || h.includes('花費') || h === 'cost' || h === 'price')
    ) {
      mapping.costEstimateCol = index;
      return;
    }

    // 備註提醒
    if (
      mapping.notesCol === undefined &&
      (h.includes('備註') || h.includes('提醒') || h.includes('筆記') || h.includes('說明') || h.includes('交通') || h === 'notes' || h === 'note')
    ) {
      mapping.notesCol = index;
      return;
    }
  });

  return mapping;
}

/**
 * 將日期字串正規化為 YYYY-MM-DD
 */
export function normalizeDate(raw: string, fallbackYear = new Date().getFullYear()): string {
  if (!raw) return '';
  const trimmed = raw.trim();

  // YYYY-MM-DD 或 YYYY/MM/DD 或 YYYY.MM.DD
  const ymdMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // MM/DD 或 M/D 或 M月D日
  const mdMatch = trimmed.match(/^(\d{1,2})[./-月](\d{1,2})/);
  if (mdMatch) {
    const m = mdMatch[1].padStart(2, '0');
    const d = mdMatch[2].padStart(2, '0');
    return `${fallbackYear}-${m}-${d}`;
  }

  return trimmed;
}

/**
 * 將時間字串正規化為 HH:mm
 */
export function normalizeTime(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();

  // 區間時間如 14:00-16:00 取起始時間
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const hh = match[1].padStart(2, '0');
    const mm = match[2];
    return `${hh}:${mm}`;
  }

  return trimmed;
}
