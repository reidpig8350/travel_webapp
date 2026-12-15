import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { requireDbUser, listAccessibleTrips } from '@/lib/trips';

export async function GET() {
  try {
    const user = await requireDbUser();
    const [trips, connectionsSnap] = await Promise.all([
      listAccessibleTrips(user),
      firestore
        .collection('users')
        .doc(user.id)
        .collection('connections')
        .orderBy('createdAt', 'desc')
        .limit(1)
        .get(),
    ]);

    const grant = connectionsSnap.docs[0];

    return NextResponse.json({
      sheetAuthorized: Boolean(grant),
      grantId: grant?.id ?? null,
      trips: trips.map(trip => ({
        id: trip.id,
        name: trip.name,
        dataSourceType: trip.dataSource?.type === 'GOOGLE_SHEET' ? 'google_sheet' : 'app_db',
        spreadsheetUrl: trip.dataSource?.connection?.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${trip.dataSource.connection.spreadsheetId}/edit`
          : null,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load data sources' },
      { status: 500 }
    );
  }
}
