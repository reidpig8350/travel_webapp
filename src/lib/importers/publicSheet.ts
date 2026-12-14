import { parseDelimitedText } from './parser';
import { TabularData } from './types';

/**
 * 從任意 Google Sheet URL 中解析出 spreadsheetId 與 gid (工作表 ID)
 */
export function extractGoogleSheetInfo(urlOrId: string): { spreadsheetId: string; gid?: string } | null {
  if (!urlOrId || typeof urlOrId !== 'string') return null;
  const trimmed = urlOrId.trim();

  // 匹配 /spreadsheets/d/([a-zA-Z0-9-_]+)
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const spreadsheetId = idMatch ? idMatch[1] : /^[a-zA-Z0-9-_]{20,}$/.test(trimmed) ? trimmed : null;

  if (!spreadsheetId) return null;

  // 匹配 gid=數字 (在 hash 或 query parameter)
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : undefined;

  return { spreadsheetId, gid };
}

/**
 * 下載並剖析公開的 Google Sheet 資料
 */
export async function fetchPublicGoogleSheet(urlOrId: string): Promise<TabularData> {
  const info = extractGoogleSheetInfo(urlOrId);
  if (!info) {
    throw new Error('無效的 Google Sheet 網址或 ID');
  }

  const { spreadsheetId, gid } = info;

  // 優先嘗試 TSV export 端點
  const tsvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=tsv${gid ? `&gid=${gid}` : ''}`;

  let res: Response;
  try {
    res = await fetch(tsvUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      redirect: 'follow',
    });
  } catch (err) {
    throw new Error(`無法連線至 Google Sheets: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error('找不到該 Google Sheet，請確認網址是否正確。');
    }
    throw new Error(`讀取 Google Sheet 失敗（HTTP ${res.status}）`);
  }

  const contentType = res.headers.get('content-type') || '';
  const bodyText = await res.text();

  // 若回傳 HTML 網頁，通常是需要登入驗證的私密試算表
  if (contentType.includes('text/html') || bodyText.includes('<!DOCTYPE html') || bodyText.includes('ServiceLogin')) {
    throw new Error(
      '此 Google Sheet 尚未公開。請在該試算表右上角點選「共用」，將一般存取權改為「知道連結的使用者均可檢視」後再試一次。'
    );
  }

  // 使用 PapaParse 剖析回傳的 TSV
  const data = parseDelimitedText(bodyText, '\t');
  if (data.headers.length === 0 && data.rows.length === 0) {
    // 嘗試 CSV fallback
    const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`;
    const csvRes = await fetch(csvUrl);
    if (csvRes.ok) {
      const csvText = await csvRes.text();
      const csvData = parseDelimitedText(csvText, ',');
      if (csvData.totalRows > 0) return csvData;
    }
    throw new Error('試算表中無任何有效行程資料。');
  }

  return data;
}
