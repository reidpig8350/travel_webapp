import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDelimitedText, inferColumnMapping, normalizeDate, normalizeTime } from '../src/lib/importers/parser';
import { extractGoogleSheetInfo } from '../src/lib/importers/publicSheet';

test('parseDelimitedText parses TSV with escaped quotes and embedded newlines correctly', () => {
  // 模擬 Excel 複製剪貼簿格式（包含換行與雙引號跳脫）
  const tsvInput = [
    '日期\t時間\t景點名稱\t備註',
    '2026-05-01\t09:00\t艾菲爾鐵塔\t"經典地標，建議提前上網預約登頂"',
    '2026-05-01\t14:00\t"羅浮宮 ""Louvre"" 博物館"\t"多行備註：\n1. 帶護照\n2. 參觀蒙娜麗莎"',
    '2026-05-02\t10:00\t聖母院\thttps://maps.app.goo.gl/xyz',
  ].join('\n');

  const result = parseDelimitedText(tsvInput, '\t');

  assert.equal(result.totalRows, 3);
  assert.deepEqual(result.headers, ['日期', '時間', '景點名稱', '備註']);

  // 第一筆
  assert.equal(result.rows[0][0], '2026-05-01');
  assert.equal(result.rows[0][1], '09:00');
  assert.equal(result.rows[0][2], '艾菲爾鐵塔');
  assert.equal(result.rows[0][3], '經典地標，建議提前上網預約登頂');

  // 第二筆：雙引號 "" 解開為 "，多行內容完整保留
  assert.equal(result.rows[1][2], '羅浮宮 "Louvre" 博物館');
  assert.equal(result.rows[1][3], '多行備註：\n1. 帶護照\n2. 參觀蒙娜麗莎');

  // 第三筆
  assert.equal(result.rows[2][2], '聖母院');
  assert.equal(result.rows[2][3], 'https://maps.app.goo.gl/xyz');
});

test('parseDelimitedText handles empty lines and trailing tabs gracefully', () => {
  const input = '\n  日期\t時間\t景點\t  \n2026-06-01\t10:00\t米蘭大教堂\t\n\n';
  const result = parseDelimitedText(input, '\t');
  assert.equal(result.totalRows, 1);
  assert.equal(result.rows[0][2], '米蘭大教堂');
});

test('inferColumnMapping accurately recognizes various column names in Chinese and English', () => {
  const headersZh = ['出發日期', '預定時間', '旅遊景點名稱', 'Google Maps 連結', '分類類別', '備註說明', '門票狀態', '預算花費'];
  const mappingZh = inferColumnMapping(headersZh);

  assert.equal(mappingZh.dateCol, 0);
  assert.equal(mappingZh.timeCol, 1);
  assert.equal(mappingZh.spotNameCol, 2);
  assert.equal(mappingZh.mapUrlCol, 3);
  assert.equal(mappingZh.categoryCol, 4);
  assert.equal(mappingZh.notesCol, 5);
  assert.equal(mappingZh.ticketStatusCol, 6);
  assert.equal(mappingZh.costEstimateCol, 7);

  const headersEn = ['Day', 'Time', 'Spot', 'Map URL', 'Category', 'Country', 'City', 'Latitude', 'Longitude', 'Notes'];
  const mappingEn = inferColumnMapping(headersEn);

  assert.equal(mappingEn.dateCol, 0);
  assert.equal(mappingEn.timeCol, 1);
  assert.equal(mappingEn.spotNameCol, 2);
  assert.equal(mappingEn.mapUrlCol, 3);
  assert.equal(mappingEn.categoryCol, 4);
  assert.equal(mappingEn.countryCol, 5);
  assert.equal(mappingEn.cityCol, 6);
  assert.equal(mappingEn.latCol, 7);
  assert.equal(mappingEn.lngCol, 8);
  assert.equal(mappingEn.notesCol, 9);
});

test('normalizeDate converts multiple date representations into YYYY-MM-DD', () => {
  assert.equal(normalizeDate('2026/5/1'), '2026-05-01');
  assert.equal(normalizeDate('2026.05.01'), '2026-05-01');
  assert.equal(normalizeDate('2026-05-01'), '2026-05-01');
  assert.equal(normalizeDate('5/1', 2026), '2026-05-01');
  assert.equal(normalizeDate('10月24日', 2026), '2026-10-24');
});

test('normalizeTime normalizes various time formats to HH:mm', () => {
  assert.equal(normalizeTime('9:00'), '09:00');
  assert.equal(normalizeTime('14:30'), '14:30');
  assert.equal(normalizeTime('14:00~16:00'), '14:00');
});

test('extractGoogleSheetInfo extracts spreadsheetId and gid correctly', () => {
  const url1 = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=1234567';
  const info1 = extractGoogleSheetInfo(url1);
  assert.equal(info1?.spreadsheetId, '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(info1?.gid, '1234567');

  const url2 = 'https://docs.google.com/spreadsheets/d/2CxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view?gid=9876';
  const info2 = extractGoogleSheetInfo(url2);
  assert.equal(info2?.spreadsheetId, '2CxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(info2?.gid, '9876');

  const plainId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  const info3 = extractGoogleSheetInfo(plainId);
  assert.equal(info3?.spreadsheetId, plainId);
  assert.equal(info3?.gid, undefined);

  assert.equal(extractGoogleSheetInfo('invalid-url'), null);
});
