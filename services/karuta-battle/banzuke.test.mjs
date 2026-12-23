import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { boutResult, MAX_BOUTS, standings, WEEK_MS, weekOf, weekStart } from './banzuke.mjs';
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

const entry = (n, record) => ({ id: 'id' + n, name, cat: 1, record });

test('fewer than five people make no table, and the own record still comes back', () => {
  const four = Array.from({ length: 4 }, (_, i) => entry(i, 'W'));
  assert.deepEqual(standings(four, 'id3'), { open: false, rows: [], me: { rank: null, record: 'W' } });
  assert.equal(standings(four).me, null);
  assert.equal(standings([...four, entry(4, 'L')]).rows.length, 4);
});

test('equal stars share an office, and the next group takes the office of its own place', () => {
  const people = [entry(0, 'WWW'), entry(1, 'WWLDD'), entry(2, 'WWD'), entry(3, 'WL'), entry(4, 'D'), entry(5, 'LDL'), ...Array.from({ length: 6 }, (_, i) => entry(6 + i, 'L'))];
  const { rows, me, open } = standings(people, 'id5');
  assert.equal(open, true);
  assert.deepEqual(rows.map(({ rank, stars }) => [rank, stars]), [['太政大臣', 3], ['太政大臣', 3], ['右大臣', 2.5], ['内大臣', 1], ['大納言', 0.5], ['大納言', 0.5]]);
  assert.equal(me.rank, '大納言');
  assert.equal(standings(people, 'id9').me.rank, '歌人');
  assert.ok(rows.every((row) => !('id' in row)));
});

test('every office holds as many as it did at court, and only the upper half is named', () => {
  // Fifteen wins at most make 31 different totals, so the lower places come in pairs of equal stars.
  const record = (halves) => 'W'.repeat(Math.floor(halves / 2)) + (halves % 2 ? 'D' : '');
  const people = Array.from({ length: 34 }, (_, i) => entry(i, record(i < 17 ? 30 - i : 5)));
  const { rows } = standings(people);
  assert.deepEqual(rows.map(({ rank }) => rank), ['太政大臣', '左大臣', '右大臣', '内大臣', ...Array(2).fill('大納言'), ...Array(3).fill('中納言'), ...Array(8).fill('参議')]);
  assert.equal(standings(people, 'id16').me.rank, '参議');
  assert.equal(standings(people, 'id20').me.rank, '歌人');
  const ten = standings(people.slice(0, 12), 'id11');
  assert.equal(ten.rows.length, 10);
  assert.equal(ten.me.rank, '歌人');
  const crowd = standings(Array.from({ length: 200 }, (_, i) => entry(i, record(i < 28 ? 30 - i : 1))));
  assert.equal(crowd.rows.length, 28);
  assert.deepEqual(crowd.rows.slice(17).map(({ rank }) => rank), ['蔵人頭', '蔵人頭', '大弁', '大弁', '中将', '中将', '中将', '中将', '中弁', '中弁', '少将']);
});

test('a group that would pass ten names is left out whole, with everyone below it', () => {
  const people = [entry(0, 'WW'), ...Array.from({ length: 11 }, (_, i) => entry(i + 1, 'W')), entry(20, 'D')];
  assert.deepEqual(standings(people).rows.map(({ rank }) => rank), ['太政大臣']);
  assert.equal(standings(people, 'id5').me.rank, '左大臣');
  assert.deepEqual(standings(people.slice(1)).rows, []);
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

test('one opponent counts once a week, and only fifteen matches count', async (t) => {
  const s = setup(t);
  await s.bout(1, 2, 'W');
  await s.bout(1, 2, 'L');
  assert.equal(await s.record(1), 'W');
  assert.equal(await s.record(2), 'L');
  for (let n = 10; n < 10 + MAX_BOUTS + 3; n++) await s.bout(1, n, 'D');
  assert.equal(await s.record(1), 'W' + 'D'.repeat(MAX_BOUTS - 1));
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

test('last week stays in view, the week before is gone, and the alarm clears what is left', async (t) => {
  const s = setup(t);
  for (let n = 0; n < 10; n += 2) await s.bout(n + 1, n + 2, 'W');
  s.clock += WEEK_MS;
  const { now, last } = (await s.banzuke.view(token(1))).body;
  assert.equal(now.open, false);
  assert.equal(last.open, true);
  assert.equal(last.rows.length, 5);
  assert.equal(last.me.rank, '太政大臣');
  assert.equal(s.alarms.at(-1), monday + WEEK_MS);
  s.clock += WEEK_MS;
  await s.banzuke.alarm();
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM entry').get().n, 0);
});

test('a CPU result counts once a match with the others, up to fifteen, and not after leaving', async (t) => {
  const s = setup(t);
  const cpu = (n, match, result = 'W') => s.banzuke.recordCpu({ token: token(n), matchId: match.toString(16).padStart(32, '0'), name, cat: 5, result }, 'c' + n);
  await s.bout(1, 2, 'L');
  assert.deepEqual(await cpu(1, 1), { status: 200, body: { recorded: true } });
  await cpu(1, 1);
  assert.equal(await s.record(1), 'LW');
  for (let i = 2; i < 20; i++) await cpu(1, i, 'D');
  assert.equal(await s.record(1), 'LW' + 'D'.repeat(MAX_BOUTS - 2));
  assert.equal(s.alarms.length, 1);
  await s.banzuke.withdraw(token(1));
  await cpu(1, 30);
  assert.equal(await s.record(1), undefined);
  const answers = [];
  for (let i = 0; i < 65; i++) answers.push((await cpu(3, i)).status);
  assert.equal(answers.filter((status) => status === 200).length, 60);
});

test('the operator sees counts a day: devices once, matches each, and nobody who left', async (t) => {
  const s = setup(t);
  const cpu = (n, match) => s.banzuke.recordCpu({ token: token(n), matchId: match.toString(16).padStart(32, '0'), name, cat: 5, result: 'W' }, 'c' + n);
  await s.bout(1, 2, 'W');
  await s.bout(1, null, 'W');
  await s.bout(null, null, 'W');
  await cpu(1, 1); await cpu(1, 1); await cpu(3, 2);
  assert.deepEqual(s.banzuke.operatorCounts(), { week: 3, lastWeek: 0, needed: 5, days: { '2026-12-21': { random: 2, people: 3, cpu: 2 } } });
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
  assert.deepEqual(seen, [['view', undefined, 'c'], ['view', token(1), 'c'], ['withdraw', token(1), 'c']]);
  assert.equal(await ask('banzuke-leave', {}), 400);
  assert.equal(await ask('banzuke', { token: 'x' }), 400);
  const cpu = { token: token(1), matchId: '1'.repeat(32), name, cat: 5, result: 'W' };
  assert.equal(await ask('banzuke-cpu', cpu), 200);
  for (const wrong of [{ token: 'x' }, { matchId: 'x' }, { name: 'x' }, { cat: 0 }, { result: 'X' }, { extra: 1 }]) assert.equal(await ask('banzuke-cpu', { ...cpu, ...wrong }), 400);
  assert.equal(await ask('banzuke', {}, { ADMISSION: env.ADMISSION }), 404);
});
