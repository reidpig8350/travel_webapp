import { randomUUID } from 'crypto';
import { google, sheets_v4 } from 'googleapis';
import type { GoogleSheetConnection } from '@/lib/trips';
import { getOAuth2Client } from '@/lib/auth';
import { decryptToken } from '@/lib/tokenCrypto';
import { formatSheetRange, ITINERARY_HEADERS, EXPENSES_HEADERS } from '@/lib/googleSheets';
import type { ItineraryItem, ExpenseItem } from '@/types';
import type { ItineraryRepository, ExpenseRepository, NewItinerary, NewExpense } from './types';

export function oauthSheets(connection: GoogleSheetConnection): sheets_v4.Sheets {
  const client = getOAuth2Client('postmessage');
  client.setCredentials({ refresh_token: decryptToken(connection.encryptedRefreshToken) });
  return google.sheets({ version: 'v4', auth: client });
}

const rowHasData = (row: unknown[]) => row.slice(0, 12).some(value => String(value ?? '').trim() !== '');

export function sheetItinerary(row: string[]): ItineraryItem {
  return {
    id: row[12], date: row[0] || '', time: row[1] || '', country: row[2] || '',
    city: row[3] || '', spot_name: row[4] || '', category: row[5] || '景點',
    lat: Number(row[6]) || 0, lng: Number(row[7]) || 0,
    ticket_status: row[8] || '免門票', cost_estimate: Number(row[9]) || 0,
    notes: row[10] || '', completed: String(row[11]).toUpperCase() === 'TRUE',
  };
}

export function sheetExpense(row: string[]): ExpenseItem {
  return {
    id: row[12], timestamp: row[0] || '', item: row[1] || '',
    category: row[2] || '其他', amount_orig: Number(row[3]) || 0,
    currency: row[4] || 'EUR', rate_to_twd: Number(row[5]) || 35,
    amount_twd: Number(row[6]) || 0, payment_type: row[7] || 'Apple Pay',
    lat: row[8] ? Number(row[8]) : null, lng: row[9] ? Number(row[9]) : null,
    location_name: row[10] || '', notes: row[11] || '', photo_url: row[13] || '',
  };
}

export const itineraryValues = (item: ItineraryItem | NewItinerary, id: string) => [
  item.date, item.time, item.country, item.city, item.spot_name, item.category,
  item.lat, item.lng, item.ticket_status, item.cost_estimate, item.notes,
  item.completed ? 'TRUE' : 'FALSE', id,
];

export const expenseValues = (item: ExpenseItem | NewExpense, id: string) => [
  item.timestamp, item.item, item.category, item.amount_orig, item.currency,
  item.rate_to_twd, item.amount_twd, item.payment_type, item.lat ?? '',
  item.lng ?? '', item.location_name, item.notes, id,
];

export async function ensureTabs(sheets: sheets_v4.Sheets, spreadsheetId: string, itineraryTab: string, expensesTab: string) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets(properties(sheetId,title))' });
  const titles = new Set(meta.data.sheets?.map(sheet => sheet.properties?.title));
  const requests: sheets_v4.Schema$Request[] = [];
  if (!titles.has(itineraryTab)) requests.push({ addSheet: { properties: { title: itineraryTab } } });
  if (!titles.has(expensesTab)) requests.push({ addSheet: { properties: { title: expensesTab } } });
  if (requests.length) await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } });
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: {
    valueInputOption: 'RAW', data: [
      { range: formatSheetRange(itineraryTab, 'M1'), values: [['ID']] },
      { range: formatSheetRange(expensesTab, 'M1:N1'), values: [['ID', '照片網址']] },
      ...(!titles.has(itineraryTab) ? [{ range: formatSheetRange(itineraryTab, 'A1:L1'), values: [ITINERARY_HEADERS] }] : []),
      ...(!titles.has(expensesTab) ? [{ range: formatSheetRange(expensesTab, 'A1:L1'), values: [EXPENSES_HEADERS] }] : []),
    ],
  } });
}

export class GoogleSheetsRepository implements ItineraryRepository, ExpenseRepository {
  private sheets: sheets_v4.Sheets;
  private spreadsheetId: string;
  private itineraryTab: string;
  private expensesTab: string;

  constructor(connection: GoogleSheetConnection, client?: sheets_v4.Sheets) {
    if (!connection.spreadsheetId || !connection.itineraryTab || !connection.expensesTab) throw new Error('Google Sheet connection is incomplete');
    this.sheets = client || oauthSheets(connection);
    this.spreadsheetId = connection.spreadsheetId;
    this.itineraryTab = connection.itineraryTab;
    this.expensesTab = connection.expensesTab;
  }

  private async rows(tab: string): Promise<string[][]> {
    const res = await this.sheets.spreadsheets.values.get({ spreadsheetId: this.spreadsheetId, range: formatSheetRange(tab, 'A2:N') });
    const rows = (res.data.values || []) as string[][];
    const seen = new Set<string>();
    const writes: sheets_v4.Schema$ValueRange[] = [];
    rows.forEach((row, index) => {
      if (!rowHasData(row)) return;
      const existing = row[12]?.trim();
      if (!existing || seen.has(existing)) {
        row[12] = randomUUID();
        writes.push({ range: formatSheetRange(tab, `M${index + 2}`), values: [[row[12]]] });
      }
      seen.add(row[12]);
    });
    if (writes.length) await this.sheets.spreadsheets.values.batchUpdate({ spreadsheetId: this.spreadsheetId, requestBody: { valueInputOption: 'RAW', data: writes } });
    return rows;
  }

  private async tabId(title: string): Promise<number> {
    const res = await this.sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId, fields: 'sheets(properties(sheetId,title))' });
    const id = res.data.sheets?.find(sheet => sheet.properties?.title === title)?.properties?.sheetId;
    if (id == null) throw new Error(`Sheet tab ${title} not found`);
    return id;
  }

  async list(): Promise<ItineraryItem[]> {
    const rows = await this.rows(this.itineraryTab);
    return rows.flatMap(row => rowHasData(row) ? [sheetItinerary(row)] : []);
  }

  async add(item: NewItinerary): Promise<ItineraryItem> {
    const id = randomUUID();
    await this.sheets.spreadsheets.values.append({ spreadsheetId: this.spreadsheetId,
      range: formatSheetRange(this.itineraryTab, 'A:M'), valueInputOption: 'RAW',
      requestBody: { values: [itineraryValues(item, id)] } });
    return { ...item, id };
  }

  async update(id: string, changes: Partial<NewItinerary>): Promise<void> {
    const rows = await this.rows(this.itineraryTab);
    const index = rows.findIndex(row => row[12] === id && rowHasData(row));
    if (index < 0) throw new Error('Itinerary item not found');
    const merged = { ...sheetItinerary(rows[index]), ...changes };
    await this.sheets.spreadsheets.values.update({ spreadsheetId: this.spreadsheetId,
      range: formatSheetRange(this.itineraryTab, `A${index + 2}:M${index + 2}`),
      valueInputOption: 'RAW', requestBody: { values: [itineraryValues(merged, id)] } });
  }

  async delete(id: string): Promise<void> {
    const rows = await this.rows(this.itineraryTab);
    const index = rows.findIndex(row => row[12] === id && rowHasData(row));
    if (index < 0) throw new Error('Itinerary item not found');
    const tabId = await this.tabId(this.itineraryTab);
    await this.sheets.spreadsheets.batchUpdate({ spreadsheetId: this.spreadsheetId, requestBody: { requests: [
      { deleteDimension: { range: { sheetId: tabId, dimension: 'ROWS', startIndex: index + 1, endIndex: index + 2 } } },
    ] } });
  }

  async reorder(sourceId: string, destinationId: string): Promise<void> {
    const rows = await this.rows(this.itineraryTab);
    const source = rows.findIndex(row => row[12] === sourceId && rowHasData(row));
    const destination = rows.findIndex(row => row[12] === destinationId && rowHasData(row));
    if (source < 0 || destination < 0) throw new Error('Itinerary item not found');
    if (source === destination) return;
    const tabId = await this.tabId(this.itineraryTab);
    await this.sheets.spreadsheets.batchUpdate({ spreadsheetId: this.spreadsheetId, requestBody: { requests: [
      { moveDimension: { source: { sheetId: tabId, dimension: 'ROWS', startIndex: source + 1, endIndex: source + 2 },
        destinationIndex: destination > source ? destination + 2 : destination + 1 } },
    ] } });
  }

  async listExpenses(): Promise<ExpenseItem[]> {
    const rows = await this.rows(this.expensesTab);
    return rows.flatMap(row => rowHasData(row) ? [sheetExpense(row)] : []);
  }

  async addExpense(item: NewExpense): Promise<ExpenseItem> {
    const id = randomUUID();
    await this.sheets.spreadsheets.values.append({ spreadsheetId: this.spreadsheetId,
      range: formatSheetRange(this.expensesTab, 'A:N'), valueInputOption: 'RAW',
      requestBody: { values: [[...expenseValues(item, id), item.photo_url || '']] } });
    return { ...item, id };
  }
}
