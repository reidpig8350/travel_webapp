import { NextResponse } from 'next/server';
import { repositories } from '@/lib/repositories';
import { listAccessibleTrips, sourceType } from '@/lib/trips';

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : 'Request failed';
  const status = message === 'Unauthorized' ? 401 : message.includes('not found') ? 404 : 500;
  return NextResponse.json({ error: message }, { status });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const { trip, itinerary, user } = await repositories(searchParams.get('trip') || undefined);
    const [items, trips] = await Promise.all([itinerary.list(), listAccessibleTrips(user)]);
    return NextResponse.json({
      items,
      source: sourceType(trip) === 'GOOGLE_SHEET' ? 'google_sheets' : 'app_db',
      dataSourceType: sourceType(trip) === 'GOOGLE_SHEET' ? 'google_sheet' : 'app_db',
      currentTrip: trip.name,
      currentTripId: trip.id,
      currentUserRole: trip.currentUserRole || 'editor',
      isOwner: trip.ownerId === user.id,
      availableTrips: trips.map(item => item.name),
      trips: trips.map(item => ({
        id: item.id,
        name: item.name,
        role: item.currentUserRole || 'editor',
        isOwner: item.ownerId === user.id,
        membersCount: item.members?.length || 1,
        dataSourceType: item.dataSource?.type === 'GOOGLE_SHEET' ? 'google_sheet' : 'app_db',
        spreadsheetUrl: item.dataSource?.connection?.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${item.dataSource.connection.spreadsheetId}/edit`
          : null,
      })),
    });
  } catch (error) { return failure(error); }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { itinerary } = await repositories(body.trip);
    const isDivider = body.category === '分隔線' || body.category === '標題';
    if (!body.spot_name) return NextResponse.json({ error: 'spot_name is required' }, { status: 400 });
    if (!body.date && !isDivider) return NextResponse.json({ error: 'date is required' }, { status: 400 });
    const item = await itinerary.add({
      date: body.date || '',
      time: body.time || '',
      country: body.country || '',
      city: body.city || '',
      spot_name: body.spot_name,
      category: body.category || '景點',
      lat: Number(body.lat) || 0,
      lng: Number(body.lng) || 0,
      ticket_status: body.ticket_status || '',
      cost_estimate: Number(body.cost_estimate) || 0,
      notes: body.notes || '',
      completed: Boolean(body.completed),
    });
    return NextResponse.json(item, { status: 201 });
  } catch (error) { return failure(error); }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (typeof body.id !== 'string') return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const { itinerary } = await repositories(body.trip);
    const { id, trip, rowIndex, ...changes } = body;
    await itinerary.update(id, changes);
    return NextResponse.json({ success: true });
  } catch (error) { return failure(error); }
}

export async function DELETE(req: Request) {
  try {
    const body = await req.json();
    if (typeof body.id !== 'string') return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const { itinerary } = await repositories(body.trip);
    await itinerary.delete(body.id);
    return NextResponse.json({ success: true });
  } catch (error) { return failure(error); }
}
