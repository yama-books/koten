import test from 'node:test';
import assert from 'node:assert/strict';
import { masteryRings, takeCounts } from '../../packages/hyakunin/src/karuta/mastery-rings.ts';
import { archiveText, battleTakes, parseArchive, parseRoom } from '../../packages/hyakunin/src/karuta/records.ts';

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

const room = { id: 'room-m-1', date: '2026-12-22T00:00:00.000Z', kind: 'room' as const, people: 2, cpus: 1, total: 20, cards: ['p001', 'p002'] };
const cpuGame = { id: 'b', date: '2026-12-21T00:00:00.000Z', kind: 'cpu' as const, level: 4, fightLevel: 4, cpu: { id: 'c001', v: 1 },
  mine: 1, theirs: 1, mistakes: 0, cpuFaults: 0, memorize: 0,
  cards: [{ poemId: 'p001', owner: 'me' as const, ms: 900 }, { poemId: 'p003', owner: 'cpu' as const, ms: null }] };
test('battleTakes: CPU 対戦と友だちとの部屋で自分が取った札だけを数える', () => {
  const takes = battleTakes([cpuGame], [room]);
  assert.deepEqual(takes.map(row => row.poemId), ['p001', 'p001', 'p002']);
  assert.deepEqual([...takeCounts(takes, [])], [[1, 2], [2, 1]]);
  assert.deepEqual(battleTakes(), []);
});
test('部屋の記録はバックアップを往復し、形の合わない行は拒む', () => {
  const back = parseArchive(archiveText({ practice: [], recall: [], battle: [cpuGame], room: [room] }));
  assert.deepEqual(back.room, [room]);
  assert.deepEqual(back.battle, [cpuGame]);
  assert.equal('room' in JSON.parse(archiveText({ practice: [], recall: [] })), false);
  for (const bad of [{ cards: ['p001', 'p001'] }, { cards: ['x'] }, { people: 0 }, { people: 4 }, { total: 1 }, { kind: 'cpu' }])
    assert.throws(() => parseRoom({ ...room, ...bad }));
});
