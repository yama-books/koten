import assert from 'node:assert/strict';
import test from 'node:test';
import { loadReadings, parseReadingTable, verifyRow } from '../../../tools/build-data/kanazukai/verify-readings.ts';

const rows = loadReadings().map(verifyRow);

test('600件: 100首の6欄をすべて照合し、件数の合計が600になる', () => {
  assert.equal(rows.length, 600);
  assert.equal(new Set(rows.map(({ number, field }) => `${number}:${field}`)).size, 600);
  const count = (verdict: string) => rows.filter((row) => row.verdict === verdict).length;
  assert.deepEqual([count('一致'), count('文脈を指定すれば一致'), count('残り')], [384, 199, 17]);
});

test('600件: 規則と文脈で説明できない残りは、作者名16件と44番二句だけである', () => {
  const rest = rows.filter(({ verdict }) => verdict === '残り');
  assert.deepEqual(rest.filter(({ field }) => field !== '作者').map(({ number, field }) => [number, field]), [[44, '二句']]);
  assert.deepEqual(rest.filter(({ field }) => field === '作者').map(({ number }) => number), [1, 2, 15, 20, 58, 63, 70, 72, 76, 79, 83, 89, 90, 91, 96, 99]);
});

test('読みの表: 途中の空行では止まらず、欠番・重複・欄の不足は止める', () => {
  const line = (number: number) => `| ${number} | あ | い | う | え | お | か |`;
  const all = Array.from({ length: 100 }, (_, index) => line(index + 1));
  assert.equal(parseReadingTable([...all.slice(0, 50), '', ...all.slice(50)].join('\n')).size, 100);
  assert.throws(() => parseReadingTable(all.slice(0, 50).join('\n')), /51番がありません/);
  assert.throws(() => parseReadingTable([...all, line(3)].join('\n')), /重複/);
  assert.throws(() => parseReadingTable([...all.slice(1), '| 1 | あ | い |'].join('\n')), /6つそろっていません/);
});
