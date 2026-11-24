import { NextResponse } from 'next/server';
import { repositories } from '@/lib/repositories';

export async function POST(req: Request) {
  try {
    const { sourceId, destinationId, trip } = await req.json();
    if (typeof sourceId !== 'string' || typeof destinationId !== 'string') {
      return NextResponse.json({ error: 'sourceId and destinationId are required' }, { status: 400 });
    }
    const { itinerary } = await repositories(trip);
    await itinerary.reorder(sourceId, destinationId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to reorder' }, { status: 500 });
  }
}
