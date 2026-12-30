import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { BattleRecords, overallRecord, recordLine } from '../../packages/hyakunin/src/karuta/BattleRecords.tsx';
import type { BattleCard, BattleRecord, RoomRecord } from '../../packages/hyakunin/src/karuta/records.ts';

// 総合戦績: CPU との対戦と人との対戦を合わせた勝ち負けと、取った札の総数（2026-12-24 利用者指示）.
let root: HTMLDivElement;
beforeEach(() => { localStorage.clear(); root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); });

const card = (n: number, owner: BattleCard['owner']): BattleCard => ({ poemId: 'p' + n, owner, ms: null });
const cpuGame = (id: string, date: string, mine: number, theirs: number): BattleRecord => ({
  id, date, kind: 'cpu', level: 3, fightLevel: 3, cpu: { id: 'c001', v: 1 }, mine, theirs, mistakes: 0, cpuFaults: 0, memorize: 0,
  cards: [...Array.from({ length: mine }, (_, i) => card(i, 'me')), ...Array.from({ length: theirs }, (_, i) => card(50 + i, 'cpu'))] });
const room = (id: string, date: string, cards: number, result?: RoomRecord['result'], people = 2): RoomRecord => ({
  id, date, kind: 'room', people, cpus: 0, total: 10, cards: Array.from({ length: cards }, (_, i) => 'r' + i), ...(result ? { result } : {}) });

const battles = [cpuGame('a', '2026-12-20T01:00:00.000Z', 6, 4), cpuGame('b', '2026-12-21T01:00:00.000Z', 3, 7)];
const rooms = [room('r1', '2026-12-22T01:00:00.000Z', 5, 'win'), room('r2', '2026-12-23T01:00:00.000Z', 5, 'draw'), room('old', '2026-12-19T01:00:00.000Z', 2)];

it('adds games with people to those against the CPU, and every card taken', () => {
  const overall = overallRecord(battles, rooms);
  expect(overall).toMatchObject({ games: 5, cpu: 2, people: 3, win: 2, lose: 1, draw: 1, cards: 6 + 3 + 5 + 5 + 2 });
  expect(overall.recent.map(({ id }) => id)).toEqual(['r2', 'r1', 'b', 'a']);
  expect(recordLine(battles, rooms)).toBe('5戦 2勝');
  expect(recordLine([], [])).toBe('まだなし');
});

it('counts a room with nobody else as no game with people, but keeps its cards', () => {
  const alone = room('solo', '2026-12-22T01:00:00.000Z', 4, 'win', 1);
  expect(overallRecord(battles, [alone])).toMatchObject({ games: 2, people: 0, win: 1, cards: 6 + 3 + 4 });
});

it('shows the totals first, and games with people alone without the CPU parts', async () => {
  await act(async () => { render(<BattleRecords battles={battles} rooms={rooms} />, root); });
  const total = root.querySelector('.karuta-records__total')!;
  expect(total.querySelector('h3')!.textContent).toBe('これまで');
  expect(total.textContent).toContain('2勝1敗1分け');
  expect(total.textContent).toContain('CPU 2戦・人間 3戦');
  expect(total.textContent).toContain('取った札21枚');
  expect(total.querySelectorAll('.karuta-records__stars > :not(.sr-only)')).toHaveLength(4);
  expect(root.querySelector('.karuta-records__levels')).not.toBeNull();
  await act(async () => { render(<BattleRecords battles={[]} rooms={rooms} />, root); });
  expect(root.querySelector('.karuta-records__total')!.textContent).toContain('1勝0敗1分け');
  expect(root.querySelector('.karuta-records__levels')).toBeNull();
  await act(async () => { render(<BattleRecords battles={[]} rooms={[]} />, root); });
  expect(root.textContent).toContain('ここに戦績が残ります');
});
