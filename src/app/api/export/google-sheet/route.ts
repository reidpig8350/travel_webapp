import { NextResponse } from 'next/server';
import { accessibleTrip, requireDbUser, sourceType } from '@/lib/trips';
import { createSheetConnection } from '@/lib/sheetConnection';
import { FirestoreRepository } from '@/lib/repositories/firestore';
import { oauthSheets, itineraryValues, expenseValues } from '@/lib/repositories/sheets';
import { formatSheetRange, ITINERARY_HEADERS, EXPENSES_HEADERS } from '@/lib/googleSheets';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (typeof body.tripId !== 'string') return NextResponse.json({ error: 'tripId is required' }, { status: 400 });
    const user = await requireDbUser();
    const trip = await accessibleTrip(user, body.tripId);
    if (!trip) return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    if (sourceType(trip) !== 'APP_DB') return NextResponse.json({ error: 'Only App DB trips can be exported' }, { status: 400 });
    const connection = await createSheetConnection(user.id, { grantId: body.grantId, mode: body.sheetMode || 'create',
      spreadsheetId: body.spreadsheetId, name: trip.name, itineraryTab: body.itineraryTab, expensesTab: body.expensesTab, persist: false });
    const spreadsheetId = connection.spreadsheetId!;
    const itineraryTab = connection.itineraryTab!;
    const expensesTab = connection.expensesTab!;
    const sheets = oauthSheets(connection);
    const repository = new FirestoreRepository(trip.id);
    const [items, expenses, previous] = await Promise.all([
      repository.list(), repository.listExpenses(),
      sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges: [formatSheetRange(itineraryTab, 'A2:M'), formatSheetRange(expensesTab, 'A2:N')] }),
    ]);
    if (body.sheetMode === 'connect' && !body.overwrite && previous.data.valueRanges?.some(range => range.values?.length)) {
      return NextResponse.json({ error: 'Target sheet has data; set overwrite to true after reviewing it' }, { status: 409 });
    }
    await sheets.spreadsheets.values.batchClear({ spreadsheetId, requestBody: {
      ranges: [formatSheetRange(itineraryTab, 'A1:M'), formatSheetRange(expensesTab, 'A1:N')],
    } });
    await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: [
      { range: formatSheetRange(itineraryTab, 'A1:M'), values: [[...ITINERARY_HEADERS, 'ID'], ...items.map(item => itineraryValues(item, item.id))] },
      { range: formatSheetRange(expensesTab, 'A1:N'), values: [[...EXPENSES_HEADERS, 'ID', '照片網址'],
        ...expenses.map(item => [...expenseValues(item, item.id), item.photo_url || ''])] },
    ] } });
    return NextResponse.json({ spreadsheetId, spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      exported: { itinerary: items.length, expenses: expenses.length } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Export failed' }, { status: 500 });
  }
}
