export interface ItineraryItem {
  id: string; // 跨資料來源的固定身份
  rowIndex?: number; // 僅供試算表後端定位，不可當身份
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  country: string;
  city: string;
  spot_name: string;
  category: '景點' | '美食' | '交通' | '住宿' | '購物' | '分隔線' | '標題' | string;
  lat: number;
  lng: number;
  ticket_status: string; // 未購 / 已購 / 免門票 / 需預約
  cost_estimate: number;
  notes: string;
  completed?: boolean; // 是否已完成 / 已解鎖
}

export type NewItineraryItem = Omit<ItineraryItem, 'id' | 'rowIndex'>;

export type DividerStyle = 'line-tag' | 'banner' | 'simple-line';

export function isDividerItem(item: ItineraryItem): boolean {
  return item.category === '分隔線' || item.category === '標題';
}

export function parseDividerNotes(notes: string): { style: DividerStyle; subtitle: string } {
  if (!notes) return { style: 'line-tag', subtitle: '' };
  const match = notes.match(/^\[style:(line-tag|banner|simple-line)\]\s*([\s\S]*)$/);
  if (match) {
    return { style: match[1] as DividerStyle, subtitle: match[2] || '' };
  }
  return { style: 'line-tag', subtitle: notes };
}

export function formatDividerNotes(style: DividerStyle, subtitle: string = ''): string {
  const cleanSubtitle = subtitle.trim();
  return cleanSubtitle ? `[style:${style}] ${cleanSubtitle}` : `[style:${style}]`;
}

export interface ExpenseItem {
  rowIndex?: number;
  id: string;
  timestamp: string; // YYYY-MM-DD HH:mm:ss
  item: string;
  category: '美食' | '交通' | '門票' | '住宿' | '購物' | '其他' | string;
  amount_orig: number;
  currency: 'EUR' | 'CHF' | 'GBP' | 'TWD' | string;
  rate_to_twd: number;
  amount_twd: number;
  payment_type: 'Apple Pay' | '信用卡' | '現金' | string;
  lat: number | null;
  lng: number | null;
  location_name: string;
  notes: string;
  photo_url?: string;
}

export interface WeatherInfo {
  temperature: number;
  weatherCode: number;
  weatherText: string;
  weatherIcon: string;
  sunsetTime: string;
  sunsetMinutesLeft: number;
}

export interface ExchangeRates {
  EUR: number;
  CHF: number;
  GBP: number;
  TWD: number;
  updatedAt: string;
}
