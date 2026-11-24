import assert from 'node:assert/strict';
import test from 'node:test';
import type { sheets_v4 } from 'googleapis';
import type { GoogleSheetConnection } from '../src/lib/trips';
import { GoogleSheetsRepository } from '../src/lib/repositories/sheets';

const uuid = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i;

function fixture() {
  const itineraryRows = [
    ['2026-06-01', '09:00', 'A', 'City', 'First', '景點', '1', '2', '免門票', '0', '', 'FALSE'],
    ['2026-06-02', '10:00', 'B', 'City', 'Second', '景點', '3', '4', '免門票', '0', '', 'FALSE'],
  ];
  const expenseRows = [['2026-06-01 11:00', 'Lunch', '美食', '10', 'EUR', '35', '350', '現金', '', '', '', '']];
  const updates: Array<{ range: string; values: unknown[][] }> = [];
  const dimensions: unknown[] = [];
  const client = { spreadsheets: {
    get: async () => ({ data: { sheets: [{ properties: { title: 'Trip', sheetId: 77 } }, { properties: { title: 'Trip_Expenses', sheetId: 78 } }] } }),
    batchUpdate: async (request: { requestBody: { requests: unknown[] } }) => { dimensions.push(...request.requestBody.requests); return { data: {} }; },
    values: {
      get: async ({ range }: { range: string }) => ({ data: { values: range.includes('Trip_Expenses') ? expenseRows : itineraryRows } }),
      batchUpdate: async ({ requestBody }: { requestBody: { data: Array<{ range: string; values: unknown[][] }> } }) => {
        for (const write of requestBody.data) updates.push(write);
        return { data: {} };
      },
      update: async ({ range, requestBody }: { range: string; requestBody: { values: unknown[][] } }) => {
        updates.push({ range, values: requestBody.values });
        return { data: {} };
      },
      append: async () => ({ data: { updates: { updatedRange: "'Trip_Expenses'!A3:N3" } } }),
    },
  } } as unknown as sheets_v4.Sheets;
  const connection = { spreadsheetId: 'spreadsheet', itineraryTab: 'Trip', expensesTab: 'Trip_Expenses' } as GoogleSheetConnection;
  return { repository: new GoogleSheetsRepository(connection, client), itineraryRows, expenseRows, updates, dimensions };
}

test('backfills stable IDs, then finds the same itinerary after manual row sorting', async () => {
  const { repository, itineraryRows, updates, dimensions } = fixture();
  const original = await repository.list();
  assert.match(original[0].id, uuid);
  assert.notEqual(original[0].id, original[1].id);
  assert.deepEqual(updates.map(write => write.range), ["'Trip'!M2", "'Trip'!M3"]);

  itineraryRows.reverse();
  assert.deepEqual((await repository.list()).map(item => item.id), [original[1].id, original[0].id]);
  await repository.update(original[0].id, { notes: 'Edited after sort' });
  assert.equal(updates.at(-1)?.range, "'Trip'!A3:M3");
  assert.equal(updates.at(-1)?.values[0][10], 'Edited after sort');
  await repository.delete(original[1].id);
  assert.deepEqual(dimensions.at(-1), { deleteDimension: { range: { sheetId: 77, dimension: 'ROWS', startIndex: 1, endIndex: 2 } } });
});

test('reorders by IDs and gives legacy expenses fixed IDs', async () => {
  const { repository, dimensions, expenseRows, updates } = fixture();
  const items = await repository.list();
  await repository.reorder(items[0].id, items[1].id);
  assert.deepEqual(dimensions.at(-1), { moveDimension: { source: { sheetId: 77, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, destinationIndex: 3 } });
  const expenses = await repository.listExpenses();
  assert.match(expenses[0].id, uuid);
  assert.equal(expenseRows[0][12], expenses[0].id);
  assert.equal(updates.at(-1)?.range, "'Trip_Expenses'!M2");
});
