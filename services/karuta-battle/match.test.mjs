import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { DAY_MS } from './admission-policy.mjs';
import { decodePool, drawHyakuninRoom, encodePool, HYAKUNIN_VERSION, PUBLIC_LIMITS } from './hyakunin-deck.mjs';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'cloudflare:workers') {
      return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {constructor(ctx, env) {this.env = env; this.ctx = ctx}}' };
    }
    return next(specifier, context);
  },
});
const { AdmissionDO } = await import('./admission-do.mjs');
const { dispatchBattle } = await import('./gateway.mjs');
hooks.deregister();

const origin = 'https://play.invalid';
const hex = (n, length) => n.toString(16).padStart(length, '0');

function setup(t, env = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: () => null, setAlarm() {}, sync() {},
  };
  const live = new Map();
  const connected = [];
  const room = { getByName: (id) => ({
    admissionStatus: async () => live.get(id) ?? null,
    fetch: async (request) => { connected.push(Object.fromEntries(request.headers)); return { status: 101 }; },
  }) };
  const state = { clock: DAY_MS * 3, live, connected, db };
  const admission = new AdmissionDO({ storage }, { HYAKUNIN_DECK: 'full', ROOM: room, ...env });
  admission.now = () => state.clock;
  state.admission = admission;
  state.match = (n, client) => admission.dispatch('match', { matchRequestId: hex(n, 32), requestProof: hex(n, 64) }, origin, client);
  state.create = (n, settings) => admission.dispatch('create', { createRequestId: hex(n, 32), requestProof: hex(n, 64), settings }, origin);
  state.enter = (ticket) => admission.fetch(new Request('http://admission.internal/upgrade', { headers: { 'X-Ticket': ticket, 'X-Origin': origin } }));
  return state;
}

test('a pool survives its encoding, and small or malformed pools are refused', () => {
  assert.deepEqual(decodePool(encodePool([1, 2, 99, 100])), ['p001', 'p002', 'p099', 'p100']);
  assert.equal(decodePool(encodePool([1, 2, 3])), null);
  for (const bad of ['', 'F'.repeat(25), 'f'.repeat(24), 'f'.repeat(26), 7, null]) assert.equal(decodePool(bad), null);
  assert.equal(decodePool('f'.repeat(25)).length, 100);
  assert.throws(() => encodePool([0]), RangeError);
});

test('a room draws only from its pool and plays every poem of a small one', () => {
  const pool = decodePool(encodePool([2, 36, 81, 98]));
  const small = drawHyakuninRoom(20, pool);
  assert.deepEqual([...small.order].sort(), pool);
  assert.deepEqual(small.cards.map(({ id }) => id).sort(), pool);
  const wide = decodePool(encodePool(Array.from({ length: 30 }, (_, i) => i + 1)));
  for (let i = 0; i < 50; i++) {
    const { order } = drawHyakuninRoom(20, wide);
    assert.equal(new Set(order).size, 20);
    assert.ok(order.every((id) => wide.includes(id)));
  }
});

test('the pool the host chose reaches the room, and a retry must repeat it', async (t) => {
  const s = setup(t);
  const pool = encodePool([2, 36, 81, 98]);
  const settings = { capacity: 2, orientation: 'upright', pool };
  const made = await s.create(1, settings);
  assert.equal(made.status, 200);
  assert.equal((await s.create(1, settings)).status, 200);
  assert.equal((await s.create(1, { capacity: 2, orientation: 'upright' })).status, 409);
  assert.equal((await s.enter(made.body.ticket)).status, 101);
  assert.equal(s.connected[0]['x-pool'], pool);
});

test('the gateway accepts a match and a pool, and refuses anything else in them', async () => {
  const seen = [];
  const env = { HYAKUNIN_DECK: 'full', ADMISSION: { getByName: () => ({ dispatch: async (action) => { seen.push(action); return { status: 200, body: {} }; } }) } };
  const send = async (action, body) => (await dispatchBattle(new Request(origin + '/v1/x', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION, requestProof: hex(1, 64), ...body }) }),
  env, action, origin)).status;
  assert.equal(await send('match', { matchRequestId: hex(1, 32) }), 200);
  assert.equal(await send('match', { matchRequestId: 'x' }), 400);
  assert.equal(await send('match', { matchRequestId: hex(1, 32), settings: { capacity: 2 } }), 400);
  const room = (settings) => send('create', { createRequestId: hex(1, 32), settings });
  const pool = encodePool([1, 2, 3, 4]);
  const cpus = [{ id: 'c001', level: 4 }];
  assert.equal(await room({ capacity: 2, orientation: 'upright', pool }), 200);
  assert.equal(await room({ capacity: 2, orientation: 'upright', cpus, pool }), 200);
  assert.equal(await room({ capacity: 2, orientation: 'upright', cpus }), 200);
  assert.equal(await room({ capacity: 2 }), 200);
  assert.equal(await room({ capacity: 2, pool }), 400);
  assert.equal(await room({ capacity: 2, orientation: 'upright', pool: encodePool([1, 2, 3]) }), 400);
  assert.equal(await room({ capacity: 2, orientation: 'upright', extra: 1 }), 400);
  assert.equal(await room(null), 400);
  assert.deepEqual(seen, ['match', 'create', 'create', 'create', 'create']);
});

test('a name code and a cat number reach the seat of whoever sent them, and anything else is refused', async (t) => {
  const s = setup(t);
  const send = async (action, body) => dispatchBattle(new Request(origin + '/v1/x', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION, ...body }) }),
  { HYAKUNIN_DECK: 'full', ADMISSION: { getByName: () => s.admission } }, action, origin);
  const named = await (await send('match', { matchRequestId: hex(1, 32), requestProof: hex(1, 64), name: '0101', cat: 17 })).json();
  const older = await (await send('match', { matchRequestId: hex(2, 32), requestProof: hex(2, 64) })).json();
  assert.equal(named.roomId, older.roomId);
  await s.enter(named.ticket);
  await s.enter(older.ticket);
  assert.deepEqual(s.connected.map((headers) => headers['x-name']), ['0101', undefined]);
  assert.deepEqual(s.connected.map((headers) => headers['x-cat']), ['17', undefined]);
  for (const name of ['猫の少将', '9999', '', 101, null]) {
    assert.equal((await send('match', { matchRequestId: hex(3, 32), requestProof: hex(3, 64), name })).status, 400);
  }
  for (const cat of [0, 31, 1.5, '17', null]) {
    assert.equal((await send('match', { matchRequestId: hex(3, 32), requestProof: hex(3, 64), cat })).status, 400);
  }
  const host = await (await send('create', { createRequestId: hex(4, 32), requestProof: hex(4, 64), name: '0203', cat: 5, settings: { capacity: 2 } })).json();
  await s.enter(host.ticket);
  assert.equal(s.connected.at(-1)['x-name'], '0203');
  assert.equal(s.connected.at(-1)['x-cat'], '5');
});

test('two strangers meet in one room, the third waits in another, and no code is shown', async (t) => {
  const s = setup(t);
  const [first, second, third] = [await s.match(1), await s.match(2), await s.match(3)];
  assert.deepEqual([first.body.seat, second.body.seat, third.body.seat], [1, 2, 1]);
  assert.equal(second.body.roomId, first.body.roomId);
  assert.notEqual(third.body.roomId, first.body.roomId);
  for (const { body } of [first, second, third]) {
    assert.equal(body.random, true);
    assert.equal('code' in body || 'invitation' in body, false);
    assert.ok(body.ticket);
  }
  // Repeating a request returns the same seat; another proof does not.
  const again = await s.match(2);
  assert.deepEqual([again.body.roomId, again.body.seat], [second.body.roomId, 2]);
  assert.equal((await s.admission.dispatch('match', { matchRequestId: hex(2, 32), requestProof: hex(9, 64) }, origin)).status, 409);
});

test('a random match never enters a room made for friends, a started one, an old one or an empty one', async (t) => {
  const s = setup(t);
  const friends = await s.create(1, { capacity: 2 });
  const a = await s.match(2);
  assert.notEqual(a.body.roomId, friends.body.roomId);
  await s.enter(a.body.ticket);
  const id = JSON.parse(s.db.prepare('SELECT body FROM lease WHERE id = ?').get(a.body.roomId).body).members[0].id;
  const status = (phase, connected) => s.live.set(a.body.roomId, { phase, members: [{ id, occupied: true, connected }, { id: null, occupied: false, connected: false }] });
  status('COUNTDOWN', true);
  const b = await s.match(3);
  assert.notEqual(b.body.roomId, a.body.roomId);
  s.db.prepare('DELETE FROM lease WHERE id = ?').run(b.body.roomId);
  status('LOBBY', false);
  const c = await s.match(4);
  assert.notEqual(c.body.roomId, a.body.roomId);
  s.db.prepare('DELETE FROM lease WHERE id = ?').run(c.body.roomId);
  status('LOBBY', true);
  s.clock += 170_000;
  const d = await s.match(5);
  assert.notEqual(d.body.roomId, a.body.roomId);
  s.db.prepare('DELETE FROM lease WHERE id = ?').run(d.body.roomId);
  s.clock -= 100_000;
  assert.equal((await s.match(6)).body.roomId, a.body.roomId);
});

test('opening waiting rooms has a budget per network, joining does not, and friends keep rooms of the day', async (t) => {
  const s = setup(t, { KARUTA_PUBLIC: 'open' });
  const client = 'a'.repeat(32);
  const drop = () => s.db.prepare('DELETE FROM lease').run();
  for (let i = 0; i < PUBLIC_LIMITS.match.burst; i++) {
    assert.equal((await s.match(100 + i, client)).status, 200);
    drop();
  }
  assert.equal((await s.match(200, client)).body.code, 'RATE_LIMIT');
  assert.equal((await s.match(201, 'b'.repeat(32))).body.seat, 1);
  assert.equal((await s.match(202, client)).body.seat, 2);
  drop();
  s.db.prepare('UPDATE daily SET rooms = 30').run();
  assert.equal((await s.match(203, 'c'.repeat(32))).body.code, 'DAILY_LIMIT');
  assert.equal((await s.admission.dispatch('create', { createRequestId: hex(204, 32), requestProof: hex(204, 64), settings: { capacity: 2 } }, origin, 'c'.repeat(32))).status, 200);
});

test('without the full deck there is no random match', async (t) => {
  const s = setup(t, { HYAKUNIN_DECK: undefined });
  assert.equal((await s.match(1)).status, 404);
});
