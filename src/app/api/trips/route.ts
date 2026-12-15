import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { listAccessibleTrips, requireDbUser } from '@/lib/trips';
import { createSheetConnection } from '@/lib/sheetConnection';

export async function GET() {
  try {
    const user = await requireDbUser();
    const trips = await listAccessibleTrips(user);
    return NextResponse.json({
      trips: trips.map(trip => ({
        id: trip.id,
        name: trip.name,
        dataSourceType: trip.dataSource?.type === 'GOOGLE_SHEET' ? 'google_sheet' : 'app_db',
        role: trip.currentUserRole || 'editor',
        isOwner: trip.ownerId === user.id,
        membersCount: trip.members?.length || 1,
        spreadsheetUrl: trip.dataSource?.connection?.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${trip.dataSource.connection.spreadsheetId}/edit`
          : null,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to list trips' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 100) {
      return NextResponse.json({ error: 'Valid trip name is required' }, { status: 400 });
    }
    if (body.dataSourceType !== 'app_db' && body.dataSourceType !== 'google_sheet') {
      return NextResponse.json(
        { error: 'dataSourceType must be app_db or google_sheet' },
        { status: 400 }
      );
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

    const connection =
      body.dataSourceType === 'google_sheet'
        ? await createSheetConnection(user.id, {
            grantId: body.grantId,
            mode: body.sheetMode,
            spreadsheetId: body.spreadsheetId,
            name,
            itineraryTab: body.itineraryTab,
            expensesTab: body.expensesTab,
          })
        : null;

    const tripId = randomUUID();
    const normalizedEmail = user.email.toLowerCase();
    await firestore.collection('trips').doc(tripId).set({
      id: tripId,
      name,
      ownerId: user.id,
      ownerEmail: normalizedEmail,
      memberEmails: [normalizedEmail],
      memberIds: [user.id],
      members: [
        {
          email: normalizedEmail,
          userId: user.id,
          name: user.name ?? null,
          picture: user.picture ?? null,
          role: 'owner',
          addedAt: new Date().toISOString(),
        },
      ],
      dataSourceType: body.dataSourceType === 'google_sheet' ? 'GOOGLE_SHEET' : 'APP_DB',
      connectionId: connection?.id ?? null,
      spreadsheetId: connection?.spreadsheetId ?? null,
      itineraryTab: connection?.itineraryTab ?? null,
      expensesTab: connection?.expensesTab ?? null,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(
      {
        id: tripId,
        name,
        dataSourceType: body.dataSourceType,
        spreadsheetUrl: connection?.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create trip' },
      { status: 500 }
    );
  }
}
