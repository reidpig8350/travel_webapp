import { FieldValue } from '@google-cloud/firestore';
import { firestore } from '@/lib/firestore';
import { getCurrentUser } from '@/lib/auth';

export type DataSourceType = 'APP_DB' | 'GOOGLE_SHEET';

export interface User {
  id: string;
  googleSub: string;
  email: string;
  name: string | null;
  picture: string | null;
  createdAt?: unknown;
}

export interface GoogleSheetConnection {
  id: string;
  ownerId: string;
  encryptedRefreshToken: string;
  spreadsheetId?: string | null;
  itineraryTab?: string | null;
  expensesTab?: string | null;
  createdAt?: unknown;
}

export interface DataSource {
  type: DataSourceType;
  connectionId?: string | null;
  connection: GoogleSheetConnection | null;
}

export interface OwnedTrip {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: unknown;
  dataSource: DataSource | null;
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof (val as { _seconds?: number })._seconds === 'number') {
    return (val as { _seconds: number })._seconds * 1000;
  }
  return 0;
}

async function hydrateTrip(docId: string, data: Record<string, unknown>): Promise<OwnedTrip> {
  const rawType = String(data.dataSourceType ?? 'APP_DB').toUpperCase();
  const dsType: DataSourceType = rawType === 'GOOGLE_SHEET' ? 'GOOGLE_SHEET' : 'APP_DB';
  let connection: GoogleSheetConnection | null = null;

  if (dsType === 'GOOGLE_SHEET' && data.connectionId && data.ownerId) {
    const connSnap = await firestore
      .collection('users')
      .doc(String(data.ownerId))
      .collection('connections')
      .doc(String(data.connectionId))
      .get();

    if (connSnap.exists) {
      const connData = connSnap.data()!;
      connection = {
        id: connSnap.id,
        ownerId: String(connData.ownerId ?? data.ownerId),
        encryptedRefreshToken: String(connData.encryptedRefreshToken ?? ''),
        spreadsheetId: String(connData.spreadsheetId ?? data.spreadsheetId ?? '') || null,
        itineraryTab: String(connData.itineraryTab ?? data.itineraryTab ?? '') || null,
        expensesTab: String(connData.expensesTab ?? data.expensesTab ?? '') || null,
        createdAt: connData.createdAt,
      };
    }
  }

  return {
    id: docId,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    createdAt: data.createdAt,
    dataSource: {
      type: dsType,
      connectionId: data.connectionId ? String(data.connectionId) : null,
      connection,
    },
  };
}

export async function requireDbUser(): Promise<User> {
  const session = await getCurrentUser();
  if (!session) throw new Error('Unauthorized');
  if (!session.googleSub) throw new Error('Please sign in again');

  const userRef = firestore.collection('users').doc(session.googleSub);
  const snap = await userRef.get();
  const userData: User = {
    id: session.googleSub,
    googleSub: session.googleSub,
    email: session.email.toLowerCase(),
    name: session.name ?? null,
    picture: session.picture ?? null,
  };

  await userRef.set(
    {
      ...userData,
      ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    },
    { merge: true }
  );

  return userData;
}

export async function listOwnedTrips(userId: string): Promise<OwnedTrip[]> {
  const snap = await firestore.collection('trips').where('ownerId', '==', userId).get();
  const sortedDocs = [...snap.docs].sort(
    (a, b) => toMillis(a.data().createdAt) - toMillis(b.data().createdAt)
  );
  return Promise.all(sortedDocs.map(doc => hydrateTrip(doc.id, doc.data())));
}

export async function ownedTrip(userId: string, selector?: string): Promise<OwnedTrip | null> {
  if (!selector) {
    const all = await listOwnedTrips(userId);
    return all[0] ?? null;
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selector);
  if (isUuid) {
    const byIdSnap = await firestore.collection('trips').doc(selector).get();
    if (byIdSnap.exists && byIdSnap.data()?.ownerId === userId) {
      return hydrateTrip(byIdSnap.id, byIdSnap.data()!);
    }
  }

  const byNameSnap = await firestore
    .collection('trips')
    .where('ownerId', '==', userId)
    .where('name', '==', selector)
    .limit(1)
    .get();

  if (byNameSnap.empty) return null;
  const doc = byNameSnap.docs[0];
  return hydrateTrip(doc.id, doc.data());
}

export function sourceType(trip: OwnedTrip): DataSourceType {
  return trip.dataSource?.type ?? 'APP_DB';
}
