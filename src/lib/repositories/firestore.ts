import { randomUUID } from 'crypto';
import { firestore } from '@/lib/firestore';
import type { ExpenseItem, ItineraryItem } from '@/types';
import type { ItineraryRepository, ExpenseRepository, NewItinerary, NewExpense } from './types';

function toItinerary(data: Record<string, unknown>, id: string): ItineraryItem {
  return {
    id,
    date: String(data.date ?? ''),
    time: String(data.time ?? ''),
    country: String(data.country ?? ''),
    city: String(data.city ?? ''),
    spot_name: String(data.spot_name ?? data.spotName ?? ''),
    category: String(data.category ?? '景點'),
    lat: Number(data.lat) || 0,
    lng: Number(data.lng) || 0,
    ticket_status: String(data.ticket_status ?? data.ticketStatus ?? '免門票'),
    cost_estimate: Number(data.cost_estimate ?? data.costEstimate) || 0,
    notes: String(data.notes ?? ''),
    completed: Boolean(data.completed),
  };
}

function toExpense(data: Record<string, unknown>, id: string): ExpenseItem {
  const rawLat = data.lat;
  const rawLng = data.lng;
  const photo = data.photo_url ?? data.photoUrl;
  return {
    id,
    timestamp: String(data.timestamp ?? ''),
    item: String(data.item ?? ''),
    category: String(data.category ?? '其他'),
    amount_orig: Number(data.amount_orig ?? data.amountOrig) || 0,
    currency: String(data.currency ?? 'EUR'),
    rate_to_twd: Number(data.rate_to_twd ?? data.rateToTwd) || 35,
    amount_twd: Number(data.amount_twd ?? data.amountTwd) || 0,
    payment_type: String(data.payment_type ?? data.paymentType ?? 'Apple Pay'),
    lat: rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : null,
    lng: rawLng !== null && rawLng !== undefined && rawLng !== '' ? Number(rawLng) : null,
    location_name: String(data.location_name ?? data.locationName ?? ''),
    notes: String(data.notes ?? ''),
    photo_url: photo ? String(photo) : undefined,
  };
}

export class FirestoreRepository implements ItineraryRepository, ExpenseRepository {
  constructor(private tripId: string) {}

  private itineraryCol() {
    return firestore.collection('trips').doc(this.tripId).collection('itinerary');
  }

  private expensesCol() {
    return firestore.collection('trips').doc(this.tripId).collection('expenses');
  }

  async list(): Promise<ItineraryItem[]> {
    const snap = await this.itineraryCol().orderBy('position', 'asc').get();
    return snap.docs.map(doc => toItinerary(doc.data(), doc.id));
  }

  async add(item: NewItinerary): Promise<ItineraryItem> {
    const lastSnap = await this.itineraryCol().orderBy('position', 'desc').limit(1).get();
    const lastPos = lastSnap.empty ? -1 : Number(lastSnap.docs[0].data().position ?? -1);
    const id = randomUUID();
    const data = {
      id,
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
      position: lastPos + 1,
    };
    await this.itineraryCol().doc(id).set(data);
    return toItinerary(data, id);
  }

  async update(id: string, changes: Partial<NewItinerary>): Promise<void> {
    const docRef = this.itineraryCol().doc(id);
    const snap = await docRef.get();
    if (!snap.exists) throw new Error('Itinerary item not found');
    const cleanChanges: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(changes)) {
      if (v !== undefined) cleanChanges[k] = v;
    }
    await docRef.update(cleanChanges);
  }

  async delete(id: string): Promise<void> {
    const docRef = this.itineraryCol().doc(id);
    const snap = await docRef.get();
    if (!snap.exists) throw new Error('Itinerary item not found');
    await docRef.delete();
  }

  async reorder(sourceId: string, destinationId: string): Promise<void> {
    const snap = await this.itineraryCol().orderBy('position', 'asc').get();
    const docs = [...snap.docs];
    const from = docs.findIndex(d => d.id === sourceId);
    const to = docs.findIndex(d => d.id === destinationId);
    if (from < 0 || to < 0) throw new Error('Itinerary item not found');
    const [moved] = docs.splice(from, 1);
    docs.splice(to, 0, moved);

    const batch = firestore.batch();
    docs.forEach((doc, position) => {
      batch.update(doc.ref, { position });
    });
    await batch.commit();
  }

  async listExpenses(): Promise<ExpenseItem[]> {
    const snap = await this.expensesCol().orderBy('timestamp', 'desc').get();
    return snap.docs.map(doc => toExpense(doc.data(), doc.id));
  }

  async addExpense(item: NewExpense): Promise<ExpenseItem> {
    const id = randomUUID();
    const data = {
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
    };
    await this.expensesCol().doc(id).set(data);
    return toExpense(data, id);
  }
}
