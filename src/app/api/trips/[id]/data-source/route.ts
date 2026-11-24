import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { ownedTrip, requireDbUser, sourceType } from '@/lib/trips';
import { createSheetConnection } from '@/lib/sheetConnection';
import { GoogleSheetsRepository } from '@/lib/repositories/sheets';

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    if (body.dataSourceType !== 'app_db' && body.dataSourceType !== 'google_sheet') {
      return NextResponse.json({ error: 'Invalid data source' }, { status: 400 });
    }
    const user = await requireDbUser();
    const trip = await ownedTrip(user.id, id);
    if (!trip) return NextResponse.json({ error: 'Trip not found' }, { status: 404 });

    const nextType = body.dataSourceType === 'google_sheet' ? 'GOOGLE_SHEET' : 'APP_DB';
    if (sourceType(trip) === nextType) return NextResponse.json({ success: true });

    if (sourceType(trip) === 'APP_DB') {
      const tripRef = firestore.collection('trips').doc(trip.id);
      const [itinerarySnap, expenseSnap] = await Promise.all([
        tripRef.collection('itinerary').limit(1).get(),
        tripRef.collection('expenses').limit(1).get(),
      ]);
      if (!itinerarySnap.empty || !expenseSnap.empty) {
        return NextResponse.json(
          { error: 'Export or import data before switching a non-empty trip' },
          { status: 409 }
        );
      }
    } else if (trip.dataSource?.connection) {
      const sheet = new GoogleSheetsRepository(trip.dataSource.connection);
      const [items, expenses] = await Promise.all([sheet.list(), sheet.listExpenses()]);
      if (items.length || expenses.length) {
        return NextResponse.json(
          { error: 'Export or import data before switching a non-empty trip' },
          { status: 409 }
        );
      }
    }

    const connection =
      body.dataSourceType === 'google_sheet'
        ? await createSheetConnection(user.id, {
            grantId: body.grantId,
            mode: body.sheetMode,
            spreadsheetId: body.spreadsheetId,
            name: trip.name,
            itineraryTab: body.itineraryTab,
            expensesTab: body.expensesTab,
          })
        : null;

    await firestore.collection('trips').doc(trip.id).update({
      dataSourceType: nextType,
      connectionId: connection?.id ?? null,
      spreadsheetId: connection?.spreadsheetId ?? null,
      itineraryTab: connection?.itineraryTab ?? null,
      expensesTab: connection?.expensesTab ?? null,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to switch source' },
      { status: 500 }
    );
  }
}
