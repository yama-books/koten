import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import { projectBattleTitles, titlesFromGame } from '../../packages/hyakunin/src/achievements/battle-titles.ts';
import { BATTLE_TAKE_POINTS, battlePoints } from '../../packages/hyakunin/src/karuta/battle-points.ts';
import { CAT_NAMES, catFor, catParts, catUrl, cpuCats, flowerCatPath } from '../../packages/hyakunin/src/karuta/player-cat.ts';
import type { BattleCard, BattleRecord, RoomRecord } from '../../packages/hyakunin/src/karuta/records.ts';
import { jstDay } from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';

const card = (no: number, owner: BattleCard['owner'], extra: Partial<BattleCard> = {}): BattleCard =>
  ({ poemId: 'p' + String(no).padStart(3, '0'), owner, ms: owner === 'me' ? 1500 : null, ...extra });
function game(id: string, cards: BattleCard[], extra: Partial<BattleRecord> = {}): BattleRecord {
  return { id, date: '2026-12-20T03:00:00.000Z', kind: 'cpu', level: 1, fightLevel: 1, cpu: { id: 'c001', v: 1 },
    mine: cards.filter(({ owner }) => owner === 'me').length, theirs: cards.filter(({ owner }) => owner === 'cpu').length,
    mistakes: 0, cpuFaults: 0, memorize: 0, cards, ...extra };
}
const room = (id: string, cards: number[], people = 2): RoomRecord =>
  ({ id, date: '2026-12-21T03:00:00.000Z', kind: 'room', people, cpus: 4 - people, total: 10, cards: cards.map((no) => 'p' + String(no).padStart(3, '0')) });
const steps = (battle: BattleRecord[], rooms: RoomRecord[] = []) => Object.fromEntries(projectBattleTitles(battle, rooms).map(({ id, step }) => [id.replace('battle.', ''), step]));

test('battle points: two for each card the player took in either kind of battle, and none for a later date', () => {
  const battle = [game('a', [card(1, 'me'), card(2, 'cpu'), card(3, 'none'), card(4, 'me')])];
  const rooms = [room('r', [5, 6, 7])];
  assert.equal(BATTLE_TAKE_POINTS, 2);
  assert.equal(battlePoints(battle, rooms, jstDay('2026-12-22T00:00:00.000Z')), 10);
  assert.equal(battlePoints(battle, rooms, jstDay('2026-12-20T03:00:00.000Z')), 4);
  assert.equal(battlePoints([], [], 0), 0);
});

test('battle titles: nothing at first, and each counts what the player did', () => {
  assert.ok(Object.values(steps([])).every((step) => step === 0));
  const five = [1, 2, 3, 4, 5].map((no) => card(no, 'me', { ms: 1000 }));
  assert.deepEqual(steps([game('a', [...five, card(6, 'cpu')])]), { takes: 0, quick: 1, clean: 1, wins: 1, met: 0, people: 0 });
  assert.equal(steps([game('a', five.map((row) => ({ ...row, ms: 1001 })))]).quick, 0);
  assert.equal(steps([game('a', five, { mistakes: 1 })]).clean, 0);
  assert.equal(steps([game('a', five.slice(1))]).clean, 0);
  assert.equal(steps([game('a', five)], [room('r', [1, 2, 3, 4, 5])]).takes, 1);
  assert.equal(steps([], [room('r', [1], 1)]).people, 0);
  assert.equal(steps([], [room('r', [])]).people, 1);
});

test('battle titles: a win needs more cards than every CPU, one by one', () => {
  const others = [{ id: 'c002', v: 1, fightLevel: 1 }];
  const cards = [card(1, 'me'), card(2, 'me'), card(3, 'cpu'), card(4, 'cpu', { by: 1 })];
  assert.equal(steps([game('a', cards, { others })]).wins, 1);
  assert.equal(steps([game('a', [...cards, card(5, 'cpu')], { others })]).wins, 0);
  assert.equal(steps([game('a', [card(1, 'none')])]).wins, 0);
});

test('battle titles: the result shows only what this one game raised', () => {
  const nine = game('a', Array.from({ length: 9 }, (_, i) => card(i + 1, 'me')));
  const last = game('b', [card(1, 'me')]);
  assert.deepEqual(titlesFromGame('b', [nine, last], []).map(({ id, step }) => [id, step]), [['battle.takes', 1]]);
  assert.deepEqual(titlesFromGame('missing', [nine, last], []), []);
});

test('cats: 30 pictures and names, a steady cat for each id, and no two alike at a CPU table', () => {
  assert.equal(new Set(CAT_NAMES).size, 30);
  for (let cat = 1; cat <= 30; cat++) assert.ok(existsSync(fileURLToPath(catUrl(cat))));
  const given = Array.from({ length: 500 }, (_, i) => catFor('c' + String(i).padStart(3, '0')));
  assert.equal(new Set(given).size, 30);
  assert.equal(catFor('c001'), catFor('c001'));
  for (let mine = 1; mine <= 30; mine++) assert.equal(new Set([mine, ...cpuCats(['c001', 'c001', 'c002'], mine)]).size, 4);
});

test('CPU cats: a flower cat for each CPU, its coat neither the player\'s nor another CPU\'s, and all 1500 pictures present', () => {
  const ids = Array.from({ length: 500 }, (_, i) => 'c' + String(i).padStart(3, '0'));
  const flowers = new Set(ids.map((id) => catParts(cpuCats([id], 1)[0]).flower));
  assert.equal(flowers.size, 50);
  assert.deepEqual(cpuCats(['c001'], 1), cpuCats(['c001'], 1));
  for (let mine = 1; mine <= 30; mine++) {
    const coats = cpuCats(['c001', 'c002', 'c003'], mine).map((cat) => catParts(cat).coat);
    assert.equal(new Set([mine, ...coats]).size, 4);
  }
  for (let coat = 1; coat <= 30; coat++) for (let flower = 1; flower <= 50; flower++) {
    assert.ok(existsSync(fileURLToPath(new URL('../../assets/' + flowerCatPath(coat, flower), import.meta.url))), flowerCatPath(coat, flower));
  }
});

test('a player who has only battled still sees the points in the records', () => {
  const only = (points: number) => summarizeHistory({ events: [], poemIds: ['p001'], support: { byPoem: new Map(), points } });
  assert.equal(only(0).isEmpty, true);
  assert.equal(only(8).isEmpty, false);
  assert.equal(only(8).points, 8);
});
