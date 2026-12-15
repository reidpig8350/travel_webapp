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

export interface TripMember {
  email: string;
  userId?: string | null;
  name?: string | null;
  picture?: string | null;
  role: 'owner' | 'editor';
  addedAt?: unknown;
}

export interface OwnedTrip {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: unknown;
  dataSource: DataSource | null;
  memberEmails?: string[];
  memberIds?: string[];
  members?: TripMember[];
  currentUserRole?: 'owner' | 'editor';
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

async function hydrateTrip(
  docId: string,
  data: Record<string, unknown>,
  currentUserId?: string,
  currentUserEmail?: string
): Promise<OwnedTrip> {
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

  const memberEmails = Array.isArray(data.memberEmails)
    ? (data.memberEmails as string[]).map(e => String(e).toLowerCase().trim())
    : [];
  const memberIds = Array.isArray(data.memberIds)
    ? (data.memberIds as string[])
    : [];
  const members = Array.isArray(data.members)
    ? (data.members as TripMember[])
    : [];

  const ownerId = String(data.ownerId ?? '');
  let currentUserRole: 'owner' | 'editor' = 'editor';
  if (currentUserId && ownerId === currentUserId) {
    currentUserRole = 'owner';
  } else if (currentUserEmail) {
    const normalizedEmail = currentUserEmail.toLowerCase().trim();
    const found = members.find(m => m.email?.toLowerCase().trim() === normalizedEmail);
    if (found?.role === 'owner') currentUserRole = 'owner';
  }

  return {
    id: docId,
    ownerId,
    name: String(data.name ?? ''),
    createdAt: data.createdAt,
    dataSource: {
      type: dsType,
      connectionId: data.connectionId ? String(data.connectionId) : null,
      connection,
    },
    memberEmails,
    memberIds,
    members,
    currentUserRole,
  };
}

export async function requireDbUser(): Promise<User> {
  const session = await getCurrentUser();
  if (!session) throw new Error('Unauthorized');
  if (!session.googleSub) throw new Error('Please sign in again');

  const userRef = firestore.collection('users').doc(session.googleSub);
  const snap = await userRef.get();
  const isNewUser = !snap.exists;
  const userData: User = {
    id: session.googleSub,
    googleSub: session.googleSub,
    email: session.email.toLowerCase().trim(),
    name: session.name ?? null,
    picture: session.picture ?? null,
  };

  await userRef.set(
    {
      ...userData,
      ...(isNewUser ? { createdAt: new Date().toISOString() } : {}),
    },
    { merge: true }
  );

  // 若為新建立的使用者，自動回填受邀行程中的 memberIds 與 members 資訊
  if (isNewUser) {
    try {
      const tripsSnap = await firestore
        .collection('trips')
        .where('memberEmails', 'array-contains', userData.email)
        .get();

      for (const tripDoc of tripsSnap.docs) {
        const tripData = tripDoc.data();
        const members: TripMember[] = Array.isArray(tripData.members) ? tripData.members : [];
        const memberIds: string[] = Array.isArray(tripData.memberIds) ? tripData.memberIds : [];

        let changed = false;
        const updatedMembers = members.map(m => {
          if (m.email?.toLowerCase().trim() === userData.email) {
            changed = true;
            return {
              ...m,
              userId: userData.id,
              name: m.name || userData.name,
              picture: m.picture || userData.picture,
            };
          }
          return m;
        });

        const updatedMemberIds = memberIds.includes(userData.id)
          ? memberIds
          : [...memberIds, userData.id];

        if (changed || updatedMemberIds.length !== memberIds.length) {
          await tripDoc.ref.update({
            members: updatedMembers,
            memberIds: updatedMemberIds,
          });
        }
      }
    } catch (err) {
      console.warn('Failed to sync new user to invited trips:', err);
    }
  }

  return userData;
}

export function canAccessTrip(data: Record<string, unknown>, user: { id: string; email: string }): boolean {
  if (data.ownerId === user.id) return true;
  const emails = Array.isArray(data.memberEmails)
    ? (data.memberEmails as string[]).map(e => String(e).toLowerCase().trim())
    : [];
  if (emails.includes(user.email.toLowerCase().trim())) return true;
  const ids = Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [];
  if (ids.includes(user.id)) return true;
  return false;
}

export async function listAccessibleTrips(user: User): Promise<OwnedTrip[]> {
  const email = user.email.toLowerCase().trim();
  const [ownerSnap, memberSnap] = await Promise.all([
    firestore.collection('trips').where('ownerId', '==', user.id).get(),
    firestore.collection('trips').where('memberEmails', 'array-contains', email).get(),
  ]);

  const docMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  ownerSnap.docs.forEach(doc => docMap.set(doc.id, doc));
  memberSnap.docs.forEach(doc => docMap.set(doc.id, doc));

  const sortedDocs = [...docMap.values()].sort(
    (a, b) => toMillis(a.data().createdAt) - toMillis(b.data().createdAt)
  );
  return Promise.all(sortedDocs.map(doc => hydrateTrip(doc.id, doc.data(), user.id, user.email)));
}

export async function listOwnedTrips(userId: string): Promise<OwnedTrip[]> {
  const snap = await firestore.collection('trips').where('ownerId', '==', userId).get();
  const sortedDocs = [...snap.docs].sort(
    (a, b) => toMillis(a.data().createdAt) - toMillis(b.data().createdAt)
  );
  return Promise.all(sortedDocs.map(doc => hydrateTrip(doc.id, doc.data(), userId)));
}

export async function accessibleTrip(user: User, selector?: string): Promise<OwnedTrip | null> {
  if (!selector) {
    const all = await listAccessibleTrips(user);
    return all[0] ?? null;
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selector);
  if (isUuid) {
    const byIdSnap = await firestore.collection('trips').doc(selector).get();
    if (byIdSnap.exists && canAccessTrip(byIdSnap.data()!, user)) {
      return hydrateTrip(byIdSnap.id, byIdSnap.data()!, user.id, user.email);
    }
  }

  const all = await listAccessibleTrips(user);
  return all.find(t => t.name === selector) ?? null;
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
      return hydrateTrip(byIdSnap.id, byIdSnap.data()!, userId);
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
  return hydrateTrip(doc.id, doc.data(), userId);
}

export function sourceType(trip: OwnedTrip): DataSourceType {
  return trip.dataSource?.type ?? 'APP_DB';
}
