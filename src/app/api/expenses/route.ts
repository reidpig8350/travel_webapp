import { NextResponse } from 'next/server';
import { repositories } from '@/lib/repositories';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const { trip, expenses } = await repositories(searchParams.get('trip') || undefined);
    return NextResponse.json({ items: await expenses.listExpenses(), currentTrip: trip.name,
      dataSourceType: trip.dataSource?.type === 'GOOGLE_SHEET' ? 'google_sheet' : 'app_db',
      source: trip.dataSource?.type === 'GOOGLE_SHEET' ? 'google_sheets' : 'app_db' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to fetch expenses' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { expenses } = await repositories(body.trip);
    const amount = Number(body.amount_orig) || 0;
    const rate = Number(body.rate_to_twd) || 35;
    const saved = await expenses.addExpense({ timestamp: body.timestamp || new Date().toISOString(),
      item: body.item || '未命名消費', category: body.category || '其他', amount_orig: amount,
      currency: body.currency || 'EUR', rate_to_twd: rate, amount_twd: Math.round(amount * rate),
      payment_type: body.payment_type || 'Apple Pay', lat: body.lat == null ? null : Number(body.lat),
      lng: body.lng == null ? null : Number(body.lng), location_name: body.location_name || '',
      notes: body.notes || '', photo_url: body.photo_url || '' });
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to record expense' }, { status: 500 });
  }
}
