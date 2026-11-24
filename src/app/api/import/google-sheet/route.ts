import { randomUUID } from 'crypto';
import { FieldValue } from '@google-cloud/firestore';
import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { requireDbUser } from '@/lib/trips';
import { createSheetConnection } from '@/lib/sheetConnection';
import { GoogleSheetsRepository } from '@/lib/repositories/sheets';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || !body.spreadsheetId) {
      return NextResponse.json({ error: 'name and spreadsheetId are required' }, { status: 400 });
    }
    const user = await requireDbUser();
    const existing = await firestore
      .collection('trips')
      .where('ownerId', '==', user.id)
      .where('name', '==', name)
      .limit(1)
      .get();

    if (!existing.empty) {
      return NextResponse.json({ error: 'Trip name already exists' }, { status: 409 });
    }

    const connection = await createSheetConnection(user.id, {
      grantId: body.grantId,
      mode: 'connect',
      spreadsheetId: body.spreadsheetId,
      name,
      itineraryTab: body.itineraryTab,
      expensesTab: body.expensesTab,
      persist: false,
      requireItineraryTab: true,
    });

    const sheet = new GoogleSheetsRepository(connection);
    const [items, expenses] = await Promise.all([sheet.list(), sheet.listExpenses()]);

    const tripId = randomUUID();
    const tripRef = firestore.collection('trips').doc(tripId);
    await tripRef.set({
      id: tripId,
      ownerId: user.id,
      name,
      dataSourceType: 'APP_DB',
      createdAt: FieldValue.serverTimestamp(),
    });

    const operations: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

    items.forEach((item, position) => {
      const id = randomUUID();
      const docRef = tripRef.collection('itinerary').doc(id);
      operations.push(batch =>
        batch.set(docRef, {
          id,
          position,
          date: item.date,
          time: item.time,
          country: item.country,
          city: item.city,
          spot_name: item.spot_name,
          category: item.category,
          lat: item.lat,
          lng: item.lng,
          ticket_status: item.ticket_status,
          cost_estimate: item.cost_estimate,
          notes: item.notes,
          completed: Boolean(item.completed),
        })
      );
    });

    expenses.forEach(item => {
      const id = randomUUID();
      const docRef = tripRef.collection('expenses').doc(id);
      operations.push(batch =>
        batch.set(docRef, {
          id,
          timestamp: item.timestamp,
          item: item.item,
          category: item.category,
          amount_orig: item.amount_orig,
          currency: item.currency,
          rate_to_twd: item.rate_to_twd,
          amount_twd: item.amount_twd,
          payment_type: item.payment_type,
          lat: item.lat ?? null,
          lng: item.lng ?? null,
          location_name: item.location_name,
          notes: item.notes,
          ...(item.photo_url ? { photo_url: item.photo_url } : {}),
        })
      );
    });

    const chunkSize = 400;
    for (let i = 0; i < operations.length; i += chunkSize) {
      const batch = firestore.batch();
      const chunk = operations.slice(i, i + chunkSize);
      chunk.forEach(op => op(batch));
      await batch.commit();
    }

    return NextResponse.json(
      {
        id: tripId,
        name,
        imported: { itinerary: items.length, expenses: expenses.length },
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import failed' },
      { status: 500 }
    );
  }
}
