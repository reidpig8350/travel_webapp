import { randomUUID } from 'crypto';
import { FieldValue } from '@google-cloud/firestore';
import { firestore } from '@/lib/firestore';
import type { GoogleSheetConnection } from '@/lib/trips';
import { parseSpreadsheetId } from '@/lib/googleSheets';
import { ensureTabs, oauthSheets } from '@/lib/repositories/sheets';

export async function createSheetConnection(
  userId: string,
  input: {
    grantId: string;
    mode: 'create' | 'connect';
    spreadsheetId?: string;
    name: string;
    itineraryTab?: string;
    expensesTab?: string;
    persist?: boolean;
    requireItineraryTab?: boolean;
  }
): Promise<GoogleSheetConnection> {
  const grantSnap = await firestore
    .collection('users')
    .doc(userId)
    .collection('connections')
    .doc(input.grantId)
    .get();

  if (!grantSnap.exists || grantSnap.data()?.ownerId !== userId) {
    throw new Error('Google Sheets authorization not found');
  }

  const grantData = grantSnap.data()!;
  const grant: GoogleSheetConnection = {
    id: grantSnap.id,
    ownerId: String(grantData.ownerId),
    encryptedRefreshToken: String(grantData.encryptedRefreshToken),
  };

  const sheets = oauthSheets(grant);
  let spreadsheetId: string;
  if (input.mode === 'create') {
    const created = await sheets.spreadsheets.create({
      requestBody: { properties: { title: input.name } },
      fields: 'spreadsheetId',
    });
    if (!created.data.spreadsheetId) throw new Error('Failed to create spreadsheet');
    spreadsheetId = created.data.spreadsheetId;
  } else {
    spreadsheetId = parseSpreadsheetId(input.spreadsheetId) || '';
    if (!/^[a-zA-Z0-9_-]{20,}$/.test(spreadsheetId)) throw new Error('Invalid spreadsheet ID');
    await sheets.spreadsheets.get({ spreadsheetId, fields: 'spreadsheetId' });
  }

  const itineraryTab = input.itineraryTab?.trim() || input.name;
  const expensesTab =
    input.expensesTab?.trim() ||
    (itineraryTab.toLowerCase() === 'itinerary' ? 'Expenses' : `${itineraryTab}_Expenses`);
  if (itineraryTab === expensesTab) throw new Error('Itinerary and expense tabs must differ');

  if (input.requireItineraryTab) {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'sheets(properties(title))',
    });
    if (!meta.data.sheets?.some(sheet => sheet.properties?.title === itineraryTab)) {
      throw new Error(`Itinerary tab "${itineraryTab}" not found; enter the existing tab name`);
    }
  }

  await ensureTabs(sheets, spreadsheetId, itineraryTab, expensesTab);
  if (input.persist === false) {
    return { ...grant, spreadsheetId, itineraryTab, expensesTab };
  }

  const id = randomUUID();
  const newConnection: GoogleSheetConnection = {
    id,
    ownerId: userId,
    encryptedRefreshToken: grant.encryptedRefreshToken,
    spreadsheetId,
    itineraryTab,
    expensesTab,
  };

  await firestore
    .collection('users')
    .doc(userId)
    .collection('connections')
    .doc(id)
    .set({
      ...newConnection,
      createdAt: FieldValue.serverTimestamp(),
    });

  return newConnection;
}
