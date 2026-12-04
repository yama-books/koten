import test from 'node:test';
import assert from 'node:assert/strict';
import { masteryRings, takeCounts } from '../../packages/hyakunin/src/karuta/mastery-rings.ts';

const many = (times: number, upTo = 100) => new Map(Array.from({ length: upTo }, (_, i) => [i + 1, times]));

test('takeCounts: かるた練習と習得の取った回数を合算し、中断は数えない', () => {
  const counts = takeCounts(
    [{ poemId: 'p001', outcome: 'taken' }, { poemId: 'p001', outcome: 'skipped' }, { poemId: 'p100', outcome: 'taken' }],
    [{ target: 1, outcome: 'taken', interrupted: false }, { target: 1, outcome: 'taken', interrupted: true }]);
  assert.deepEqual([...counts], [[1, 2], [100, 1]]);
});
test('masteryRings: 習得が100首未満なら輪は1つ', () => {
  assert.deepEqual(masteryRings(38, many(50)), [{ kind: '習得', count: 38 }]);
});
test('masteryRings: 習得100首で修練（10回）の輪が加わる', () => {
  assert.deepEqual(masteryRings(100, many(10, 42)), [{ kind: '習得', count: 100 }, { kind: '修練', count: 42 }]);
});
test('masteryRings: 修練100首で熟達（30回）の輪が加わる', () => {
  assert.deepEqual(masteryRings(100, many(30, 100)).map(r => r.kind), ['習得', '修練', '熟達']);
  assert.equal(masteryRings(100, many(29, 100))[2].count, 0);
});
