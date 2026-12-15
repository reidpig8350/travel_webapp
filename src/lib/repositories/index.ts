import type { ItineraryRepository, ExpenseRepository } from './types';
import { FirestoreRepository } from './firestore';
import { GoogleSheetsRepository } from './sheets';
import { accessibleTrip, requireDbUser, sourceType, type OwnedTrip, type User } from '@/lib/trips';

export async function repositories(selector?: string): Promise<{
  trip: OwnedTrip;
  itinerary: ItineraryRepository;
  expenses: ExpenseRepository;
  userId: string;
  user: User;
}> {
  const user = await requireDbUser();
  const trip = await accessibleTrip(user, selector);
  if (!trip) throw new Error('Trip not found');
  if (sourceType(trip) === 'GOOGLE_SHEET') {
    if (!trip.dataSource?.connection) {
      throw new Error('Google Sheet connection not found');
    }
    const repository = new GoogleSheetsRepository(trip.dataSource.connection);
    return { trip, itinerary: repository, expenses: repository, userId: user.id, user };
  }
  const repository = new FirestoreRepository(trip.id);
  return { trip, itinerary: repository, expenses: repository, userId: user.id, user };
}
