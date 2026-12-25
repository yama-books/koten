import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { archiveText, parseArchive, parseBattle, type BattleRecord } from '../../packages/hyakunin/src/karuta/records.ts';
import { readBattleSettings } from '../../packages/hyakunin/src/karuta/battle-settings.ts';
import { cpuLevels, levelOrder, readCpuLevel } from '../../packages/hyakunin/src/karuta/cpu/strength.ts';
import { calibrate, characterById, characters, characterWeights, chooseCharacter, CpuMind, lowerSpan, seeded, simulatedShare,
  type CpuCharacter } from '../../packages/hyakunin/src/karuta/cpu/character.ts';
import { battleThemes, MIN_CARDS, rangeContext, rangeNumbers } from '../../packages/hyakunin/src/karuta/battle-range.ts';
import { BOT_LEVELS, botPlan } from '../../tools/karuta-battle/room.mjs';
import { battleOutcome, cpuTakes, recentCharacters, recommendLevel, summarizeBattles } from '../../packages/hyakunin/src/karuta/cpu/recommend.ts';

const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')));
const cards = makeCards(poems);
const board = cards.filter((_, i) => i % 5 === 0);
const opts = { unitMs: 300, memorize: 15, hour: 14, day: '2026-12-20' };
const plain = characterById.get('c001')!;

test('ten steps, ordered from slow to fast, and old saved levels map onto them', () => {
  assert.deepEqual(levelOrder, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const step of levelOrder.slice(1)) {
    assert.ok(cpuLevels[step].delayMs < cpuLevels[(step - 1) as 1].delayMs);
    assert.ok(cpuLevels[step].missRate <= cpuLevels[(step - 1) as 1].missRate);
  }
  assert.deepEqual(['easy', 'normal', 'strong', 'master', 7, 11, 'x'].map(v => readCpuLevel(v, 4)), [2, 4, 6, 9, 7, 4, 4]);
  assert.equal(readBattleSettings({ level: 'strong' }).level, 6);
  assert.equal(readBattleSettings({}).intrusions, true);
  assert.equal(readBattleSettings({ intrusions: false }).intrusions, false);
});

test('there are over five hundred characters with unique ids and names', () => {
  assert.ok(characters.length >= 500);
  assert.equal(new Set(characters.map(c => c.id)).size, characters.length);
  assert.equal(new Set(characters.map(c => c.n)).size, characters.length);
});

test('every step offers many characters and none takes more than a fifth of the draws', () => {
  for (const level of levelOrder) {
    const weights = characterWeights({ level, random: Math.random, intrusions: false }, level);
    const total = [...weights.values()].reduce((a, b) => a + b, 0);
    assert.ok(weights.size >= 100, `level ${level}: ${weights.size}`);
    for (const w of weights.values()) assert.ok(w <= total * 0.2 + 1e-9);
  }
});

test('intrusions come rarely, move two or three steps, and stop when turned off', () => {
  const random = seeded(3);
  let up = 0, down = 0;
  for (let i = 0; i < 4000; i++) {
    const choice = chooseCharacter({ level: 5, random, intrusions: true });
    if (choice.intrusion === 'up') { up++; assert.ok(choice.level === 7 || choice.level === 8); }
    else if (choice.intrusion === 'down') { down++; assert.ok(choice.level === 2 || choice.level === 3); }
    else assert.equal(choice.level, 5);
  }
  assert.ok(up > 60 && up < 190, `up ${up}`);
  assert.ok(down > 30 && down < 140, `down ${down}`);
  for (let i = 0; i < 500; i++) assert.equal(chooseCharacter({ level: 5, random, intrusions: false }).intrusion, undefined);
  for (let i = 0; i < 500; i++) assert.notEqual(chooseCharacter({ level: 10, random, intrusions: true }).intrusion, 'up');
});

test('after tuning, each character takes about the same share of cards as the plain CPU of its step', () => {
  for (const level of [2, 6, 9] as const) {
    const base = simulatedShare(plain, level, board, opts, 1, 400, 11);
    const sample = characters.filter((_, i) => i % 25 === level);
    for (const character of sample) {
      const share = simulatedShare(character, level, board, opts, calibrate(character, level, board, opts), 400, 11);
      assert.ok(Math.abs(share - base) <= 0.06, `${character.id} at ${level}: ${share.toFixed(3)} vs ${base.toFixed(3)}`);
    }
  }
  // A waiting CPU cannot hurry past the verse to make up for cards it lets go, so a forgetful one may be weaker, never stronger.
  const full = { ...opts, lowerPauseMs: 1000 };
  for (const level of [1, 3] as const) {
    const base = simulatedShare(plain, level, board, full, 1, 400, 11);
    for (const character of characters.filter((c, i) => i % 25 === level && !c.x)) {
      const share = simulatedShare(character, level, board, full, calibrate(character, level, board, full), 400, 11);
      assert.ok(share <= base + 0.08 && share >= 0.25, `${character.id} at ${level} with the lower verse: ${share.toFixed(3)} vs ${base.toFixed(3)}`);
    }
  }
});

test('when the lower verse is read, steps 1 to 3 mostly wait for it and step 4 does not', () => {
  const full = { ...opts, unitMs: 400, lowerPauseMs: 1000 };
  const people = characters.filter((c, i) => (c.b === 'low' || c.b === 'all') && !c.c && i % 6 === 0);
  const parts = (level: 1 | 2 | 3 | 4) => {
    let upper = 0, end = 0, all = 0;
    for (const [i, character] of people.entries()) {
      const mind = new CpuMind(character, level, board, i, full, calibrate(character, level, board, full));
      for (const [index, card] of board.entries()) {
        const { takeAt } = mind.plan(card, { index, total: board.length, mine: 0, theirs: 0 });
        const span = lowerSpan(card, 400, 1000);
        if (takeAt === null) continue;
        // Every waiting take lands before the card is given up (3 seconds after the poem).
        assert.ok(takeAt < span.end + 3000);
        all++; if (takeAt < span.start) upper++; else if (takeAt >= span.end) end++;
      }
    }
    return { upper: upper / all, end: end / all };
  };
  const [one, two, three, four] = [parts(1), parts(2), parts(3), parts(4)];
  assert.ok(one.upper < 0.2 && one.end > 0.25, JSON.stringify(one));
  assert.ok(two.upper > one.upper && two.upper < 0.3, JSON.stringify(two));
  assert.ok(three.upper > two.upper && three.upper < 0.5, JSON.stringify(three));
  assert.ok(four.upper > 0.95, JSON.stringify(four));
  // Three CPUs together go early no more often than one does.
  const trio = [0, 1, 2].map(seed => new CpuMind(plain, 3, board, seed, { ...full, seats: 3 }, 1));
  let early = 0;
  for (let i = 0; i < 2000; i++) {
    const card = board[i % board.length];
    const first = Math.min(...trio.map(mind => mind.plan(card, { index: i % board.length, total: board.length, mine: 0, theirs: 0 }).takeAt ?? Infinity));
    if (first < lowerSpan(card, 400, 1000).start) early++;
  }
  assert.ok(early / 2000 < 0.45, `early ${early / 2000}`);
});

test('the cat appears only at the top step and beats every other CPU there', () => {
  const cat = characters.find(c => c.n === '猫')!;
  const met = (level: 9 | 10) => characterWeights({ level, random: Math.random, intrusions: false }, level);
  assert.equal(met(9).has(cat), false);
  const weights = met(10);
  const share = weights.get(cat)! / [...weights.values()].reduce((a, b) => a + b, 0);
  assert.ok(share > 0.05 && share < 0.15, `share ${share}`);
  assert.equal(calibrate(cat, 10, board, opts), 1);
  const strength = simulatedShare(cat, 10, board, opts, 1, 200, 11);
  for (const other of weights.keys()) if (other.c === 'level:10' && other !== cat) {
    assert.ok(strength > simulatedShare(other, 10, board, opts, calibrate(other, 10, board, opts), 200, 11) + 0.1, other.n);
  }
  // In a room the server gives the cat its own timing, at the top step only.
  const at = (id: string, level: number) => Array.from({ length: 200 }, (_, i) => botPlan({ botSeed: i, matchId: 'm', roundIndex: 0, roundStartAt: 0,
    order: ['a'], slots: [{ id: 'a', readAt: 1000 }] }, { seat: 2, id, level })?.after ?? Infinity);
  assert.ok(Math.max(...at('c504', 10)) <= 1130);
  assert.ok(Math.min(...at('c001', 10).filter(Number.isFinite)) > 400);
  assert.deepEqual(at('c504', 4), at('c001', 4));
  assert.equal(BOT_LEVELS[10][0], 220);
});

test('a battle range holds the chosen numbers or theme, and tells the characters only when it is narrowed', () => {
  const base = { scope: 'number' as const, rangeFrom: 1, rangeTo: 100, theme: 'haru' as const };
  assert.equal(rangeNumbers(base).length, 100);
  assert.deepEqual(rangeContext(base, Math.random), {});
  assert.deepEqual(rangeContext({ ...base, rangeFrom: 3, rangeTo: 6 }, Math.random), { range: [3, 4, 5, 6] });
  // A poem's number is the digits of its id, which the pool of a room relies on.
  for (const card of cards) assert.equal(Number(card.poem.poemId.slice(1)), card.poem.cardNo);
  for (const { key } of battleThemes) {
    const numbers = rangeNumbers({ ...base, scope: 'theme', theme: key });
    assert.ok(numbers.length >= MIN_CARDS && new Set(numbers).size === numbers.length, key);
  }
  assert.deepEqual(rangeContext({ ...base, scope: 'theme', theme: 'tabi' }, () => 0.9).theme, 'theme.wakare');
  const saved = readBattleSettings({ scope: 'theme', theme: 'koi', rangeFrom: 20, rangeTo: 10 });
  assert.deepEqual([saved.scope, saved.theme, saved.rangeFrom, saved.rangeTo], ['theme', 'koi', 1, 100]);
  assert.deepEqual([readBattleSettings({ theme: 'x' }).theme, readBattleSettings({ rangeFrom: 11, rangeTo: 30 }).rangeTo], ['haru', 30]);
});

test('a CPU fault means it does not take that card', () => {
  const faulty: CpuCharacter = { ...plain, id: 'test', t: { fs: 40 } };
  const mind = new CpuMind(faulty, 1, board, 5, opts, 1);
  let faults = 0;
  for (let i = 0; i < 200; i++) {
    const plan = mind.plan(board[i % board.length], { index: i % board.length, total: board.length, mine: 0, theirs: 0 });
    if (plan.faultAt !== null) { faults++; assert.equal(plan.takeAt, null); }
  }
  assert.ok(faults > 0);
});

const battle = (over: Partial<BattleRecord> = {}): BattleRecord => ({
  id: 'b1', date: '2026-12-20T09:00:00.000Z', kind: 'cpu', level: 4, fightLevel: 4, cpu: { id: 'c001', v: 1 },
  mine: 2, theirs: 1, mistakes: 1, cpuFaults: 1, memorize: 15,
  cards: [
    { poemId: cards[0].poem.poemId, owner: 'me', ms: 420 },
    { poemId: cards[1].poem.poemId, owner: 'me', ms: 900, mistakes: 1 },
    { poemId: cards[2].poem.poemId, owner: 'cpu', ms: null },
    { poemId: cards[3].poem.poemId, owner: 'none', ms: null, cpuFault: true },
  ],
  ...over,
});

test('battle records round-trip through the backup and reject inconsistent rows', () => {
  const records = { practice: [], recall: [], battle: [battle(), battle({ id: 'b2', level: 4, fightLevel: 7, intrusion: 'up' })] };
  const text = archiveText(parseArchive(archiveText(records)));
  assert.equal(archiveText(parseArchive(text)), text);
  assert.throws(() => parseBattle(battle({ mine: 3 })));
  assert.throws(() => parseBattle(battle({ fightLevel: 6 })));
  assert.throws(() => parseBattle(battle({ intrusion: 'up' })));
  assert.throws(() => parseBattle(battle({ cpuFaults: 0 })));
  // Older backups without battles still load.
  const old = JSON.stringify({ format: 'koten-hyakunin-karuta-preview', version: 4, practice: [], recall: [] });
  assert.deepEqual(parseArchive(old).battle, []);
  assert.throws(() => parseArchive(JSON.stringify({ format: 'koten-hyakunin-karuta-preview', version: 4, practice: [], recall: [], battle: [] })));
});

test('the suggested step follows recent games, ignores intrusions, and falls back to practice times', () => {
  const won = (id: string, level: number) => battle({ id, level, fightLevel: level, date: `2026-12-${id}T00:00:00.000Z`,
    mine: 4, theirs: 0, cpuFaults: 0, cards: cards.slice(0, 4).map(card => ({ poemId: card.poem.poemId, owner: 'me' as const, ms: 300 })) });
  assert.deepEqual(recommendLevel([won('10', 4), won('11', 4), won('12', 4)], []), { level: 5, basis: 'battle' });
  const intruded = { ...won('13', 4), fightLevel: 2, intrusion: 'down' as const };
  assert.deepEqual(recommendLevel([intruded], []), { level: 3, basis: 'none' });
  const practice = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, date: '2026-12-01T00:00:00.000Z', poemId: cards[i].poem.poemId,
    outcome: 'taken', afterPrefix: 1000, mistakes: 0 })) as never[];
  assert.deepEqual(recommendLevel([], practice), { level: 5, basis: 'practice' });
});

// Two CPUs at the table: the second CPU's cards carry by: 1 (2026-12-21).
const table = (over: Partial<BattleRecord> = {}): BattleRecord => battle({
  id: 't1', others: [{ id: 'c002', v: 1, fightLevel: 4 }], mine: 1, theirs: 2, cpuFaults: 1,
  cards: [
    { poemId: cards[0].poem.poemId, owner: 'me', ms: 420 },
    { poemId: cards[1].poem.poemId, owner: 'cpu', ms: null, by: 1 },
    { poemId: cards[2].poem.poemId, owner: 'cpu', ms: null },
    { poemId: cards[3].poem.poemId, owner: 'none', ms: null, cpuFault: true },
  ],
  ...over,
});

test('games with several CPUs round-trip, count each CPU, and keep one-on-one rows as before', () => {
  const text = archiveText(parseArchive(archiveText({ practice: [], recall: [], battle: [table(), table({ id: 't2', others: [{ id: 'c003', v: 1, fightLevel: 7, intrusion: 'up' }] })] })));
  assert.equal(archiveText(parseArchive(text)), text);
  assert.deepEqual(parseArchive(text).battle[1].others, [{ id: 'c003', v: 1, fightLevel: 7, intrusion: 'up' }]);
  assert.equal('others' in parseBattle(battle()), false);
  assert.deepEqual(cpuTakes(table()), [1, 1]);
  assert.equal(battleOutcome(table()), 'draw');
  assert.equal(battleOutcome(battle()), 'win');
  assert.throws(() => parseBattle(table({ cards: table().cards.map(card => card.owner === 'cpu' ? { ...card, by: 2 } : card) })));
  assert.throws(() => parseBattle(battle({ cards: battle().cards.map(card => card.owner === 'me' ? { ...card, by: 1 } : card) })));
  assert.throws(() => parseBattle(table({ others: [{ id: 'c002', v: 1, fightLevel: 6 }] })));
  assert.throws(() => parseBattle(table({ others: [] })));
  assert.deepEqual(recentCharacters([table()]), ['c001', 'c002']);
});

test('the records screen totals games, steps and characters met; several-CPU games move the suggested step by a fair share', () => {
  const lost = battle({ id: 'b3', date: '2026-12-21T09:00:00.000Z', level: 6, fightLevel: 6, mine: 0, theirs: 1, mistakes: 0, cpuFaults: 0,
    cards: [{ poemId: cards[0].poem.poemId, owner: 'cpu', ms: null }] });
  const summary = summarizeBattles([battle(), table(), lost]);
  assert.deepEqual([summary.games, summary.win, summary.lose, summary.draw, summary.met], [3, 1, 1, 1, 2]);
  assert.deepEqual(summary.byLevel, [{ level: 4, games: 2, win: 1 }, { level: 6, games: 1, win: 0 }]);
  assert.equal(summary.recent[0].id, 'b3');
  // With two CPUs, a third of the cards is an even game; two thirds is a clear win (2026-12-26 利用者指示).
  assert.deepEqual(recommendLevel([table()], []), { level: 4, basis: 'battle' });
  assert.deepEqual(recommendLevel([table({ mine: 2, theirs: 1 })], []), { level: 5, basis: 'battle' });
  // With three CPUs, a quarter is even, and none is a clear loss.
  const three = { others: [{ id: 'c002', v: 1, fightLevel: 4 }, { id: 'c003', v: 1, fightLevel: 4 }] };
  assert.deepEqual(recommendLevel([table({ ...three, mine: 1, theirs: 3 })], []), { level: 4, basis: 'battle' });
  assert.deepEqual(recommendLevel([table({ ...three, mine: 0, theirs: 4 })], []), { level: 3, basis: 'battle' });
  assert.equal(readBattleSettings({ cpuCount: 3 }).cpuCount, 3);
  // CPUs in a room with friends: none by default, at most two, at a step of their own.
  assert.equal(readBattleSettings({}).roomCpus, 0);
  assert.equal(readBattleSettings({ roomCpus: 2, roomLevel: 9 }).roomCpus, 2);
  assert.equal(readBattleSettings({ roomCpus: 3 }).roomCpus, 0);
  assert.equal(readBattleSettings({ roomLevel: 'master' }).roomLevel, 9);
  assert.equal(readBattleSettings({ cpuCount: 5 }).cpuCount, 1);
});
