import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { boutResult, countedBouts, COURT, CPU_HALF_LIFE, CPU_RATING, cpuWeight, MAX_CPU_BOUTS, ranked, ratings, standings, TITLE_IDS, validTitles, WEEK_MS, weekOf, weekStart } from './banzuke.mjs';
import { drawNameCode } from './player-names.mjs';
import { bindSeat, createRoomState, forceCloseRoom, handleMessage, nextDeadline, tickRoom, unbindSeat } from './room.mjs';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'cloudflare:workers') {
      return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {constructor(ctx, env) {this.env = env; this.ctx = ctx}}' };
    }
    return next(specifier, context);
  },
});
const { BanzukeDO, banzukeId } = await import('./banzuke-do.mjs');
const { dispatchBattle } = await import('./gateway.mjs');
hooks.deregister();

const monday = Date.UTC(2026, 11, 20, 15); // 2026-12-21 (Monday) 0:00 in Japan
const token = (n) => n.toString(16).padStart(64, '0');
const name = drawNameCode();

test('a week runs from Monday 0:00 to the next in Japan', () => {
  assert.equal(weekStart(weekOf(monday)), monday);
  assert.equal(weekOf(monday - 1), weekOf(monday) - 1);
  assert.equal(weekOf(monday + WEEK_MS - 1), weekOf(monday));
});

const cpu = (level, results) => Array.from(results, (result) => [null, result, level]);
const entry = (n, bouts) => ({ id: 'id' + n, name, cat: 1, record: bouts.map(([, result]) => result).join(''), bouts });
const table = (entries, ownId) => standings(ranked(entries), ownId);
/** Someone who beat a person who is not on the table, `level` setting how strong they turn out. */
const beater = (n, level) => entry(n, [['guest' + n, 'W'], ...cpu(level, 'WWWW')]);
const strength = (bouts) => ratings([entry(0, bouts)]).get('id0');

test('one person already makes a table, and everyone who played is named', () => {
  assert.deepEqual(table([]), { open: false, rows: [], me: null });
  const one = table([entry(0, cpu(1, 'W'))], 'id0');
  assert.equal(one.open, true);
  assert.equal(one.rows.length, 1);
  assert.equal(one.me.rank, one.rows[0].rank);
  const lost = table([entry(0, cpu(4, 'L'))], 'id0');
  assert.deepEqual([lost.open, lost.rows.length, lost.me.record], [true, 1, 'L']);
  const four = Array.from({ length: 4 }, (_, i) => entry(i, cpu(4, 'W')));
  assert.equal(table(four).me, null);
  assert.equal(table([...four, entry(4, cpu(4, 'L'))]).rows.length, 5);
});

test('a strong opponent counts for more, and beating a weak one again hardly counts', () => {
  assert.deepEqual([...CPU_RATING].sort((a, b) => a - b), [...CPU_RATING]);
  for (let level = 2; level <= 10; level++) assert.ok(strength(cpu(level, 'WWW')) > strength(cpu(level - 1, 'WWW')));
  assert.ok(strength(cpu(1, 'W'.repeat(15))) < strength(cpu(4, 'W')), 'fifteen wins at the first step against one at the fourth');
  assert.ok(strength(cpu(4, 'W'.repeat(15))) < strength(cpu(7, 'WWWL')));
  assert.ok(strength(cpu(10, 'LLL')) > strength(cpu(1, 'LLL')), 'losing to a strong one costs less');
  assert.ok(strength(cpu(5, 'LLLWW')) > strength(cpu(5, 'WWLLL')), 'the latest against the CPU weigh more');
  assert.equal(strength([['g', 'W'], ['h', 'L']]), strength([['h', 'L'], ['g', 'W']]), 'the order of matches with people does not matter');
  assert.ok(strength([['g', 'W']]) > strength(cpu(3, 'W')), 'a person weighs more than a CPU of the same strength');
});

test('no number of matches against the CPU stops a win from counting', () => {
  assert.equal(cpuWeight(0), 2 * cpuWeight(CPU_HALF_LIFE), 'fifteen newer matches halve the weight');
  for (const n of [15, 30, 60, MAX_CPU_BOUTS - 1]) {
    const played = cpu(5, 'WL'.repeat(n).slice(0, n));
    const after = strength([...played, [null, 'W', 5]]);
    assert.ok(after > strength(played), `a win after ${n} still raises the strength`);
  }
  assert.ok(strength(cpu(5, 'W'.repeat(60))) > strength(cpu(5, 'W'.repeat(15))), 'playing on keeps rising a little');
  assert.ok(strength(cpu(5, 'W'.repeat(MAX_CPU_BOUTS))) < CPU_RATING[7], 'but wins at the fifth step never pass the eighth');
});

test('a person counts as strong as their own matches show', () => {
  const [strong, weak] = [cpu(9, 'WWW'), cpu(1, 'LLL')].map((bouts, i) => ratings([entry(1, [['id' + (2 + i), 'W']]), entry(2 + i, [['id1', 'L'], ...bouts])]).get('id1'));
  assert.ok(strong > weak + 1, `${strong} ${weak}`);
  // Two who play each other and never settle would show here.
  const won = (i, k) => (Math.min(i, k) * 7 + Math.max(i, k) * 3) % 5 < 2 === i < k;
  const many = Array.from({ length: 60 }, (_, i) => entry(i, Array.from({ length: 14 }, (_, k) => (i + (k < 7 ? k + 1 : 52 + k + 1 - 7)) % 60).map((other) => ['id' + other, won(i, other) ? 'W' : 'L'])));
  assert.ok([...ratings(many).values()].every((value) => Math.abs(value) < 15));
});

test('results kept before opponents were, or sent without a step, still count a little', () => {
  const old = { ...entry(0, []), record: 'WW' };
  assert.equal(ratings([old]).get('id0'), strength([[null, 'W', null], [null, 'W', null]]));
  assert.ok(ratings([old]).get('id0') > strength([]) && ratings([old]).get('id0') < strength(cpu(4, 'WW')));
});

test('equal people share an office, the next takes the office of their own place, and no strength is told', () => {
  const people = [beater(0, 9), beater(1, 9), beater(2, 7), beater(3, 5), entry(4, cpu(4, 'W')), ...Array.from({ length: 6 }, (_, i) => entry(5 + i, cpu(3, 'L')))];
  const { rows, me, open } = table(people, 'id4');
  assert.equal(open, true);
  assert.deepEqual(rows.map(({ rank }) => rank), ['太政大臣', '太政大臣', '右大臣', '内大臣', '大納言']);
  assert.equal(me.rank, '大納言');
  // The six who lost are one group past the ten names: unnamed, though each is told the office.
  assert.equal(table(people, 'id9').me.rank, '大納言');
  assert.ok(rows.every((row) => Object.keys(row).sort().join() === 'cat,name,rank,record,titles'));
});

test('only someone who beat a person becomes a minister', () => {
  const people = [entry(0, cpu(10, 'W'.repeat(15))), entry(1, cpu(9, 'WWW')), beater(2, 6), entry(3, [['g', 'L'], ...cpu(5, 'W')]), entry(4, cpu(2, 'L'))];
  assert.deepEqual(table(people).rows.map(({ rank }) => rank), ['太政大臣', '大納言', '大納言', '中納言', '中納言']);
  assert.deepEqual(table([entry(5, [['h', 'W'], ...cpu(5, 'W')]), ...people]).rows.map(({ rank }) => rank), ['太政大臣', '左大臣', '大納言', '大納言', '中納言', '中納言'], 'made-up wins against the CPU keep nobody from the top');
});

test('every office holds as many as it did at court, and only the upper half is named', () => {
  // A different number of draws and wins makes everyone's strength their own.
  const own = (i) => entry(i, [...(i % 9 ? [] : [['guest' + i, 'W']]), ...cpu(1 + Math.floor(i / 10), 'W' + 'D'.repeat(i % 10))]);
  const people = Array.from({ length: 100 }, (_, i) => own(i)).filter((person, i, all) => {
    const all1 = ratings(all); return all.findIndex(({ id }) => all1.get(id) === all1.get(person.id)) === i; });
  assert.ok(people.length >= 88, String(people.length));
  const named = table(people).rows.map(({ rank }) => rank);
  assert.deepEqual(named, COURT.flatMap(({ offices }) => offices.flatMap(([office, , seats]) => Array(seats).fill(office))).slice(0, 44));
  assert.equal(named.length, 44);
  assert.equal(table(people.slice(0, 12)).rows.length, 10);
  const alone = people.map((person) => entry(person.id.slice(2), person.bouts.filter(([opponent]) => opponent === null)));
  assert.ok(table(alone).rows.length <= 40 && table(alone).rows.every(({ rank }) => rank && !rank.endsWith('大臣')));
});

test('a group that would pass ten names is left out whole, with everyone below it', () => {
  const people = [beater(0, 9), ...Array.from({ length: 11 }, (_, i) => entry(i + 1, cpu(5, 'W'))), entry(20, cpu(3, 'D'))];
  assert.deepEqual(table(people).rows.map(({ rank }) => rank), ['太政大臣']);
  assert.equal(table(people, 'id5').me.rank, '大納言');
  assert.deepEqual(table(people.slice(1)).rows, []);
});

// One random room of two people, played by taps on the engine the service uses.
const ids = Array.from({ length: 12 }, (_, i) => 'k' + i);
function room(extra = {}) {
  let state = { ...createRoomState({ roomId: 'room', datasetVersion: 'fiction', matchId: 'match', createdAt: monday, capacity: 2,
    cards: ids.map((id) => ({ id, label: id, prompt: id })), order: ids, requireRoundAck: true }), random: true, ...extra };
  const links = [1, 2].map((seat) => { const bound = bindSeat(state, seat, monday); state = bound.state; return bound.connection; });
  let n = 0;
  const say = (seat, type, payload = {}) => {
    const { matchId, roundIndex } = state.game;
    const round = type === 'READY' ? {} : { matchId, roundId: String(roundIndex + 1), epoch: state.lifecycle.epoch };
    const { state: next, reply } = handleMessage(state, links[seat - 1], JSON.stringify({ v: 1, type, requestId: 'q' + ++n, payload, ...round }), state.observedAt);
    assert.notEqual(reply.type, 'ERROR', JSON.stringify(reply));
    state = next;
  };
  say(1, 'READY'); say(2, 'READY');
  /** Reads cards; `winner(i)` names the seat that takes card i. Returns the state before the last step. */
  const play = (cards, winner) => {
    let before = state;
    for (let i = 0; i < cards; i++) {
      say(1, 'ROUND_ACK'); say(2, 'ROUND_ACK');
      state = tickRoom(state, state.createdAt + state.game.until);
      say(winner(i), 'TAP', { poemId: state.game.order[state.game.roundIndex] });
      before = state;
      state = tickRoom(state, nextDeadline(state));
    }
    return before;
  };
  return { play, links, get state() { return state; }, set state(next) { state = next; } };
}

test('a finished random match gives a win and a loss, or two draws', () => {
  const won = room();
  const before = won.play(12, (i) => i < 7 ? 1 : 2);
  assert.equal(won.state.game.phase, 'RESULTS');
  assert.deepEqual(boutResult(before, won.state), ['W', 'L']);
  assert.equal(boutResult(won.state, tickRoom(won.state, won.state.observedAt + 5)), null, 'told once');
  const even = room();
  assert.deepEqual(boutResult(even.play(12, (i) => i % 2 + 1), even.state), ['D', 'D']);
  const friends = room({ random: undefined });
  assert.equal(boutResult(friends.play(12, () => 1), friends.state), null, 'a room of friends does not count');
});

test('someone who leaves after ten cards loses; before that, or when the service closes the room, nothing counts', () => {
  for (const [cards, expected] of [[10, ['W', 'L']], [9, null]]) {
    const left = room();
    left.play(cards, () => 2);
    const paused = unbindSeat(left.state, left.links[1], left.state.observedAt);
    assert.equal(paused.game.phase, 'PAUSED');
    const closed = tickRoom(paused, paused.observedAt + 20_000);
    assert.equal(closed.game.phase, 'CLOSED');
    assert.deepEqual(boutResult(paused, closed), expected);
    assert.equal(boutResult(paused, forceCloseRoom(paused, paused.observedAt)), null);
  }
});

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const alarms = [];
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: async () => alarms.at(-1) ?? null, setAlarm: async (at) => { alarms.push(at); },
  };
  const s = { clock: monday, db, alarms, banzuke: new BanzukeDO({ storage }, {}) };
  s.banzuke.now = () => s.clock;
  s.bout = async (a, b, result) => s.banzuke.record([
    { ...(a !== null && { id: await banzukeId(token(a)) }), name, cat: 3, result },
    { ...(b !== null && { id: await banzukeId(token(b)) }), name: drawNameCode(), cat: 4, result: { W: 'L', L: 'W', D: 'D' }[result] }]);
  s.record = async (n) => (await s.banzuke.view(token(n))).body.now.me?.record;
  return s;
}

test('one opponent counts once a week, and every person met counts', async (t) => {
  const s = setup(t);
  await s.bout(1, 2, 'W');
  await s.bout(1, 2, 'L');
  assert.equal(await s.record(1), 'W');
  assert.equal(await s.record(2), 'L');
  for (let n = 10; n < 30; n++) await s.bout(1, n, 'D');
  assert.equal(await s.record(1), 'W' + 'D'.repeat(20));
  s.clock += WEEK_MS;
  await s.bout(1, 2, 'L');
  assert.equal(await s.record(1), 'L');
});

test('someone who did not choose the banzuke leaves nothing behind, and their opponent still counts', async (t) => {
  const s = setup(t);
  await s.bout(1, null, 'W');
  await s.bout(null, null, 'W');
  assert.equal(await s.record(1), 'W');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM entry').get().n, 1);
  await s.bout(1, 1, 'W');
  assert.equal(await s.record(1), 'W', 'a person does not play themselves');
});

test('withdrawing erases the record, and a match that ends later does not bring it back', async (t) => {
  const s = setup(t);
  await s.bout(1, 2, 'W');
  assert.equal((await s.banzuke.withdraw(token(1))).status, 200);
  assert.deepEqual(s.db.prepare('SELECT id, opponent FROM met').all(), []);
  await s.bout(1, 3, 'W');
  assert.equal(await s.record(1), undefined);
  assert.equal(await s.record(2), 'L');
});

test('a CPU step raises the place, and those who met someone who left keep the result', async (t) => {
  const s = setup(t);
  const cpuBout = (n, level) => s.banzuke.recordCpu({ token: token(n), matchId: n.toString(16).padStart(32, '0'), name, cat: 5, result: 'W', ...(level && { level }) }, 'c');
  for (const [n, level] of [[1, 2], [2, 9], [3, undefined], [4, 6], [5, 1]]) await cpuBout(n, level);
  const ranks = await Promise.all([1, 2, 3, 4, 5].map(async (n) => (await s.banzuke.view(token(n))).body.now.me.rank));
  assert.deepEqual(ranks, ['中納言', '大納言', '中納言', '大納言', '中納言']);
  await s.bout(1, 6, 'W');
  assert.equal((await s.banzuke.view(token(1))).body.now.me.rank, '太政大臣');
  const left = await banzukeId(token(6));
  await s.banzuke.withdraw(token(6));
  const kept = s.db.prepare('SELECT list FROM bouts').all().map(({ list }) => list).join();
  assert.ok(!kept.includes(left) && kept.includes('gone:'));
  assert.equal((await s.banzuke.view(token(1))).body.now.me.record, 'WW');
});

test('last week stays in view, the week before is gone, and the alarm clears what is left', async (t) => {
  const s = setup(t);
  for (let n = 0; n < 10; n += 2) await s.bout(n + 1, n + 2, 'W');
  s.clock += WEEK_MS;
  const { now, last } = (await s.banzuke.view(token(1))).body;
  assert.equal(now.open, false);
  assert.equal(last.open, true);
  assert.equal(last.rows.length, 10);
  assert.equal(last.me.rank, '太政大臣');
  assert.equal(s.alarms.at(-1), monday + WEEK_MS);
  s.clock += WEEK_MS;
  await s.banzuke.alarm();
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM entry').get().n, 0);
});

test('a CPU result counts once a match, the latest hundred are kept beside every match with a person, and not after leaving', async (t) => {
  const s = setup(t);
  const cpu = (n, match, result = 'W', client = 'c' + n) => s.banzuke.recordCpu({ token: token(n), matchId: match.toString(16).padStart(32, '0'), name, cat: 5, result }, client);
  await s.bout(1, 2, 'L');
  assert.deepEqual(await cpu(1, 1), { status: 200, body: { recorded: true } });
  await cpu(1, 1);
  assert.equal(await s.record(1), 'LW');
  const last = MAX_CPU_BOUTS + 4;
  for (let i = 2; i <= last; i++) await cpu(1, i, 'D', 'c1:' + i);
  assert.equal(await s.record(1), 'L' + 'D'.repeat(MAX_CPU_BOUTS), 'the first win against the CPU made room, the loss to a person stayed');
  await cpu(1, last, 'W', 'c1:again');
  assert.equal(await s.record(1), 'L' + 'D'.repeat(MAX_CPU_BOUTS), 'sent again');
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM met WHERE opponent LIKE 'cpu:%'").get().n, MAX_CPU_BOUTS);
  await s.bout(1, 3, 'W');
  assert.equal(await s.record(1), 'L' + 'D'.repeat(MAX_CPU_BOUTS) + 'W', 'a person counts after a hundred against the CPU');
  assert.equal(s.alarms.length, 1);
  await s.banzuke.withdraw(token(1));
  await cpu(1, 30);
  assert.equal(await s.record(1), undefined);
  const answers = [];
  for (let i = 0; i < 65; i++) answers.push((await cpu(3, i)).status);
  assert.equal(answers.filter((status) => status === 200).length, 60);
});

test('results kept without their opponent make room like those against the CPU', async (t) => {
  const s = setup(t);
  const id = await banzukeId(token(1));
  s.db.prepare('INSERT INTO entry VALUES (?, ?, ?, ?, ?)').all(weekOf(monday), id, name, 3, 'L'.repeat(MAX_CPU_BOUTS));
  s.db.prepare('INSERT INTO bouts VALUES (?, ?, ?)').all(weekOf(monday), id, '[[null,"L",3]]');
  await s.bout(1, 2, 'W');
  assert.equal(await s.record(1), 'L'.repeat(MAX_CPU_BOUTS) + 'W');
  await s.banzuke.recordCpu({ token: token(1), matchId: '1'.repeat(32), name, cat: 3, result: 'D', level: 4 }, 'c');
  assert.equal(await s.record(1), 'L'.repeat(MAX_CPU_BOUTS - 1) + 'WD');
  assert.equal(JSON.parse(s.db.prepare('SELECT list FROM bouts WHERE id = ?').get(id).list).length, MAX_CPU_BOUTS + 1);
});

test('the matches kept keep their order', () => {
  const cpu = Array.from({ length: MAX_CPU_BOUTS + 2 }, (_, i) => 'c' + i);
  const isCpu = (bout) => bout.startsWith('c');
  assert.deepEqual(countedBouts(['p0', ...cpu, 'p1'], isCpu), ['p0', ...cpu.slice(2), 'p1']);
  assert.deepEqual(countedBouts(['p0', 'c0'], isCpu), ['p0', 'c0']);
});

test('the operator sees counts a day: devices once, matches each, and nobody who left', async (t) => {
  const s = setup(t);
  const cpu = (n, match) => s.banzuke.recordCpu({ token: token(n), matchId: match.toString(16).padStart(32, '0'), name, cat: 5, result: 'W' }, 'c' + n);
  await s.bout(1, 2, 'W');
  await s.bout(1, null, 'W');
  await s.bout(null, null, 'W');
  await cpu(1, 1); await cpu(1, 1); await cpu(3, 2);
  assert.deepEqual(s.banzuke.operatorCounts(), { week: 3, lastWeek: 0, needed: 1, days: { '2026-12-21': { random: 2, people: 3, cpu: 2 } } });
  await s.banzuke.withdraw(token(3));
  await cpu(3, 3);
  assert.equal(s.banzuke.operatorCounts().days['2026-12-21'].cpu, 2);
  assert.ok(!JSON.stringify(s.banzuke.operatorCounts()).includes(await banzukeId(token(1))));
  s.clock += WEEK_MS;
  await cpu(1, 4);
  const counts = s.banzuke.operatorCounts();
  assert.deepEqual([counts.week, counts.lastWeek, counts.days['2026-12-28']], [1, 2, { people: 1, cpu: 1 }]);
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM today WHERE day < '2026-12-28'").get().n, 0);
  s.clock += 91 * 86_400_000;
  await cpu(1, 5);
  assert.equal(Object.keys(s.banzuke.operatorCounts().days).length, 1);
});

test('visits to the sister app are added up a day, without anything about the visitor', async (t) => {
  const s = setup(t);
  for (const first of [true, false, true]) assert.equal(s.banzuke.visit({ app: 'vintage-kana', event: 'open', first }, 'c').status, 200);
  s.banzuke.visit({ app: 'vintage-kana', event: 'answer', count: 5 }, 'c');
  s.banzuke.visit({ app: 'vintage-kana', event: 'answer', count: 2 }, 'c');
  for (const event of ['convert', 'image', 'convert']) assert.equal(s.banzuke.visit({ app: 'vintage-kana', event }, 'c').status, 200);
  s.banzuke.visit({ app: 'conj', event: 'open', first: true }, 'c');
  s.banzuke.visit({ app: 'conj', event: 'answer', count: 4 }, 'c');
  const counts = s.banzuke.operatorCounts();
  assert.deepEqual(counts, { week: 0, lastWeek: 0, needed: 1, days: { '2026-12-21': { kanaViews: 3, kanaDevices: 2, kanaAnswers: 7, kanaConversions: 2, kanaImages: 1, conjViews: 1, conjDevices: 1, conjAnswers: 4 } } });
  for (const table of ['today', 'entry', 'met']) assert.equal(s.db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0);
  const answers = Array.from({ length: 70 }, () => s.banzuke.visit({ app: 'conj', event: 'open', first: false }, 'flood').status);
  assert.equal(answers.filter((status) => status === 200).length, 60);
  assert.equal((await s.banzuke.view(undefined, 'flood')).status, 200, 'the banzuke goes on');
});

test('the gateway takes only the known visit shapes', async () => {
  const seen = [];
  const env = { ADMISSION: { getByName: () => ({}) }, BANZUKE: { getByName: () => ({ visit: async (body) => { seen.push(body); return { status: 200, body: {} }; } }) } };
  const ask = async (body) => (await dispatchBattle(new Request('https://play.invalid/v1/visit', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env, 'visit', 'https://play.invalid', 'c')).status;
  const app = 'vintage-kana';
  assert.equal(await ask({ app, event: 'open', first: true }), 200);
  assert.equal(await ask({ app, event: 'answer', count: 5 }), 200);
  assert.equal(await ask({ app: 'conj', event: 'open', first: false }), 200);
  for (const event of ['convert', 'image']) assert.equal(await ask({ app, event }), 200);
  for (const body of [{ app: 'conj', event: 'convert' }, { app, event: 'convert', count: 1 }, { app, event: 'convert', text: 'そら' }, { app, event: 'toString' }, { app, event: ['convert'] }, null, {}, { app, event: 'open' }, { app: 'other', event: 'open', first: true }, { app: 'toString', event: 'open', first: true }, { app: ['conj'], event: 'open', first: true }, { app, event: 'open', first: 1 }, { app, event: 'open', first: true, id: 'x' },
    { app, event: 'answer', count: 0 }, { app, event: 'answer', count: 6 }, { app, event: 'answer', count: 1.5 }]) assert.equal(await ask(body), 400, JSON.stringify(body));
  assert.equal(seen.length, 5);
});

test('one client cannot flood the service', async (t) => {
  const s = setup(t);
  const answers = [];
  for (let i = 0; i < 25; i++) answers.push((await s.banzuke.view(undefined, 'a'.repeat(32))).status);
  assert.equal(answers.filter((status) => status === 200).length, 20);
  assert.equal((await s.banzuke.view(undefined, 'b'.repeat(32))).status, 200);
});

test('the gateway takes a token or nothing, and says so when there is no banzuke', async () => {
  const origin = 'https://play.invalid';
  const seen = [];
  const banzuke = { view: async (...args) => { seen.push(['view', ...args]); return { status: 200, body: {} }; }, withdraw: async (...args) => { seen.push(['withdraw', ...args]); return { status: 200, body: {} }; }, recordCpu: async () => ({ status: 200, body: {} }) };
  const env = { ADMISSION: { getByName: () => ({}) }, BANZUKE: { getByName: () => banzuke } };
  const ask = async (action, body, over = env) => (await dispatchBattle(new Request(origin + '/v1/x', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), over, action, origin, 'c')).status;
  assert.equal(await ask('banzuke', {}), 200);
  assert.equal(await ask('banzuke', { token: token(1) }), 200);
  assert.equal(await ask('banzuke-leave', { token: token(1) }), 200);
  assert.equal(await ask('banzuke', { token: token(1), titles: [[TITLE_IDS[0], 4]] }), 200);
  assert.deepEqual(seen, [['view', undefined, 'c', undefined], ['view', token(1), 'c', undefined], ['withdraw', token(1), 'c'], ['view', token(1), 'c', [[TITLE_IDS[0], 4]]]]);
  for (const wrong of [{ titles: [[TITLE_IDS[0], 4]] }, { token: token(1), titles: [['made.up', 1]] }, { token: token(1), titles: [[TITLE_IDS[0], 5]] },
    { token: token(1), titles: [[TITLE_IDS[0], 1], [TITLE_IDS[0], 2]] }, { token: token(1), titles: 'x' }]) assert.equal(await ask('banzuke', wrong), 400);
  assert.equal(await ask('banzuke-leave', {}), 400);
  assert.equal(await ask('banzuke', { token: 'x' }), 400);
  const cpu = { token: token(1), matchId: '1'.repeat(32), name, cat: 5, result: 'W' };
  assert.equal(await ask('banzuke-cpu', cpu), 200);
  assert.equal(await ask('banzuke-cpu', { ...cpu, level: 10 }), 200);
  assert.equal(await ask('banzuke-cpu', { ...cpu, cat: 817 }), 200);
  for (const level of [0, 11, 1.5, '3', null]) assert.equal(await ask('banzuke-cpu', { ...cpu, level }), 400);
  for (const wrong of [{ token: 'x' }, { matchId: 'x' }, { name: 'x' }, { cat: 0 }, { cat: 5101 }, { result: 'X' }, { extra: 1 }]) assert.equal(await ask('banzuke-cpu', { ...cpu, ...wrong }), 400);
  assert.equal(await ask('banzuke', {}, { ADMISSION: env.ADMISSION }), 404);
});

test('learning titles a device sends show on its row, the last list wins, a wrong one is kept out, and leaving erases them (2026-12-26)', async (t) => {
  const s = setup(t);
  await s.bout(1, 2, 'W');
  const row = async (n) => (await s.banzuke.view(token(n))).body.now.rows.find(({ record }) => record === (n === 1 ? 'W' : 'L'));
  assert.deepEqual((await row(1)).titles, []);
  await s.banzuke.view(token(1), undefined, [[TITLE_IDS[0], 1], [TITLE_IDS[1], 3]]);
  assert.deepEqual((await row(1)).titles, [[TITLE_IDS[0], 1], [TITLE_IDS[1], 3]]);
  await s.banzuke.view(token(1), undefined, [[TITLE_IDS[1], 4]]);
  await s.banzuke.view(token(1), undefined, [['made.up', 1]]);
  assert.deepEqual((await row(1)).titles, [[TITLE_IDS[1], 4]]);
  assert.deepEqual((await row(2)).titles, []);
  assert.equal(validTitles([[TITLE_IDS[0], 0]]), null);
  assert.equal(validTitles(TITLE_IDS.map((id) => [id, 1]).concat([[TITLE_IDS[0], 1]])), null);
  await s.banzuke.withdraw(token(1));
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM titles').get().n, 0);
});
