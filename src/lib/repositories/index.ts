import type { ItineraryRepository, ExpenseRepository } from './types';
import { FirestoreRepository } from './firestore';
import { GoogleSheetsRepository } from './sheets';
import { ownedTrip, requireDbUser, sourceType, type OwnedTrip } from '@/lib/trips';

export async function repositories(selector?: string): Promise<{
  trip: OwnedTrip;
  itinerary: ItineraryRepository;
  expenses: ExpenseRepository;
  userId: string;
}> {
  const user = await requireDbUser();
  const trip = await ownedTrip(user.id, selector);
  if (!trip) throw new Error('Trip not found');
  if (sourceType(trip) === 'GOOGLE_SHEET') {
    if (!trip.dataSource?.connection || trip.dataSource.connection.ownerId !== user.id) {
      throw new Error('Google Sheet connection not found');
    }
    const repository = new GoogleSheetsRepository(trip.dataSource.connection);
    return { trip, itinerary: repository, expenses: repository, userId: user.id };
  }
  const repository = new FirestoreRepository(trip.id);
  return { trip, itinerary: repository, expenses: repository, userId: user.id };
}
