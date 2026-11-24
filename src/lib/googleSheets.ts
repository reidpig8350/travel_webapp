export const ITINERARY_HEADERS = [
  '日期', '時間', '國家', '城市', '景點名稱', '類別', '緯度', '經度',
  '門票狀態', '預估費用', '備註提醒', '已完成',
];

export const EXPENSES_HEADERS = [
  '記錄時間', '消費項目', '消費類別', '當地金額', '幣別', '兌台幣匯率',
  '折合台幣', '支付方式', '緯度', '經度', '地點名稱', '備註備忘',
];

export function parseSpreadsheetId(rawInput?: string): string | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed || null;
}

export function formatSheetRange(tabName: string, cellRange: string): string {
  return `'${tabName.replace(/'/g, "''")}'!${cellRange}`;
}
