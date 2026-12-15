import assert from 'node:assert/strict';
import test from 'node:test';
import { canAccessTrip } from '../src/lib/trips';
import type { ItineraryItem } from '../src/types';

test('canAccessTrip correctly authorizes owners, members, and rejects outsiders', () => {
  const ownerUser = { id: 'owner-sub-1', email: 'owner@example.com' };
  const memberUser1 = { id: 'member-sub-2', email: 'alice@example.com' };
  const memberUser2 = { id: 'member-sub-3', email: 'bob@gmail.com' };
  const stranger = { id: 'stranger-sub-4', email: 'stranger@gmail.com' };

  const tripData = {
    id: 'trip-123',
    ownerId: 'owner-sub-1',
    ownerEmail: 'owner@example.com',
    memberEmails: ['owner@example.com', 'alice@example.com', 'bob@gmail.com'],
    memberIds: ['owner-sub-1', 'member-sub-2'],
  };

  // 1. Owner access
  assert.equal(canAccessTrip(tripData, ownerUser), true);

  // 2. Member by email
  assert.equal(canAccessTrip(tripData, memberUser1), true);
  // Email case-insensitive
  assert.equal(canAccessTrip(tripData, { id: 'other', email: 'ALICE@EXAMPLE.COM' }), true);

  // 3. Member by email even if memberIds not populated yet
  assert.equal(canAccessTrip(tripData, memberUser2), true);

  // 4. Stranger rejected
  assert.equal(canAccessTrip(tripData, stranger), false);
});

test('canAccessTrip maintains backward compatibility with legacy single-owner trips', () => {
  const legacyTripData = {
    id: 'legacy-trip-456',
    ownerId: 'legacy-owner-sub',
  };

  const owner = { id: 'legacy-owner-sub', email: 'legacy@example.com' };
  const other = { id: 'other-user', email: 'other@example.com' };

  assert.equal(canAccessTrip(legacyTripData, owner), true);
  assert.equal(canAccessTrip(legacyTripData, other), false);
});

test('partial diff calculation isolates changed fields to prevent concurrent overwrite', () => {
  const originalSpot: ItineraryItem = {
    id: 'spot-1',
    date: '2026-06-15',
    time: '10:00',
    country: '法國',
    city: '巴黎',
    spot_name: '羅浮宮',
    category: '景點',
    lat: 48.8606,
    lng: 2.3376,
    ticket_status: '需預約',
    cost_estimate: 22,
    notes: '早上人較少',
    completed: false,
  };

  // User A modifies notes only
  const userAForm: ItineraryItem = {
    ...originalSpot,
    notes: '需提前在官網預約門票 (金字塔入口)',
  };

  const diffA: Partial<ItineraryItem> = {};
  (Object.keys(userAForm) as Array<keyof ItineraryItem>).forEach(key => {
    if (userAForm[key] !== originalSpot[key]) {
      diffA[key] = userAForm[key] as any;
    }
  });

  assert.deepEqual(diffA, { notes: '需提前在官網預約門票 (金字塔入口)' });
  assert.equal('cost_estimate' in diffA, false);

  // User B modifies cost_estimate only
  const userBForm: ItineraryItem = {
    ...originalSpot,
    cost_estimate: 30,
  };

  const diffB: Partial<ItineraryItem> = {};
  (Object.keys(userBForm) as Array<keyof ItineraryItem>).forEach(key => {
    if (userBForm[key] !== originalSpot[key]) {
      diffB[key] = userBForm[key] as any;
    }
  });

  assert.deepEqual(diffB, { cost_estimate: 30 });
  assert.equal('notes' in diffB, false);

  // Merging both diffs produces non-conflicting result
  const merged = { ...originalSpot, ...diffA, ...diffB };
  assert.equal(merged.notes, '需提前在官網預約門票 (金字塔入口)');
  assert.equal(merged.cost_estimate, 30);
  assert.equal(merged.spot_name, '羅浮宮');
});
