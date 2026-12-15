import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDividerItem,
  parseDividerNotes,
  formatDividerNotes,
  ItineraryItem,
} from '../src/types';

test('isDividerItem correctly detects visual dividers and headings', () => {
  const divider: ItineraryItem = {
    id: '1',
    date: '',
    time: '',
    country: '',
    city: '',
    spot_name: 'Day 1 · 漫步巴黎',
    category: '分隔線',
    lat: 0,
    lng: 0,
    ticket_status: '',
    cost_estimate: 0,
    notes: '[style:line-tag]',
  };

  const heading: ItineraryItem = {
    ...divider,
    id: '2',
    category: '標題',
  };

  const regularSpot: ItineraryItem = {
    ...divider,
    id: '3',
    spot_name: '艾菲爾鐵塔',
    category: '景點',
    lat: 48.8584,
    lng: 2.2945,
  };

  assert.equal(isDividerItem(divider), true);
  assert.equal(isDividerItem(heading), true);
  assert.equal(isDividerItem(regularSpot), false);
});

test('parseDividerNotes and formatDividerNotes serialize and deserialize styles cleanly', () => {
  const serialized1 = formatDividerNotes('banner', '抵達巴黎 & Check-in');
  assert.equal(serialized1, '[style:banner] 抵達巴黎 & Check-in');

  const parsed1 = parseDividerNotes(serialized1);
  assert.equal(parsed1.style, 'banner');
  assert.equal(parsed1.subtitle, '抵達巴黎 & Check-in');

  const serialized2 = formatDividerNotes('simple-line');
  assert.equal(serialized2, '[style:simple-line]');

  const parsed2 = parseDividerNotes(serialized2);
  assert.equal(parsed2.style, 'simple-line');
  assert.equal(parsed2.subtitle, '');

  const fallback = parseDividerNotes('Legacy plain text note');
  assert.equal(fallback.style, 'line-tag');
  assert.equal(fallback.subtitle, 'Legacy plain text note');
});
