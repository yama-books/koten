import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { bindSeat } from './room.mjs';
import { ADMISSION_LIMITS, DAY_MS, LOBBY_MS } from './admission-policy.mjs';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'cloudflare:workers') {
      return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {constructor(ctx, env) {this.env = env; this.ctx = ctx}}' };
    }
    return next(specifier, context);
  },
});
const { AdmissionDO } = await import('./admission-do.mjs');
const { RoomDO } = await import('./room-do.mjs');
const { default: headToHead } = await import('./trial/m4b-head-to-head.mjs');
hooks.deregister();

const origin = 'http://127.0.0.1';
const createBody = (digit) => ({ createRequestId: digit.repeat(32), requestProof: digit.repeat(64), settings: { capacity: 2 } });

function setup(t, start, shutdownFailures = 0, profile) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let now = start;
  let alarm = null;
  let attempts = 0;
  let failAlarm = false;
  let renew = async () => 'inactive';
  let inspect = async () => null;
  const storage = {
    sql: {
      exec(query, ...params) {
        const rows = db.prepare(query).all(...params);
        return { one: () => rows[0], toArray: () => rows };
      },
    },
    transactionSync(run) {
      db.exec('BEGIN');
      try {
        const result = run();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    getAlarm: () => alarm,
    setAlarm(value) { if (failAlarm) throw Error("alarm error"); alarm = value; },
    sync() {},
  };
  const restart = () => new AdmissionDO({ storage }, { M4_B_DIRECT_STOP: "1", M4_B_TRIAL_ID: "fixture", M4_B_TRIAL_PROFILE: profile, ROOM: { getByName: () => ({
    renewOperatingLease: (until) => renew(until),
    admissionStatus: () => inspect(),
    async shutdown() {
      if (++attempts < shutdownFailures) throw new Error("Test shutdown failure"); return {closed: attempts > shutdownFailures};
    },
  }) } });
  let admission; const rehydrate = () => { admission=restart(); admission.now=()=>now; }; rehydrate();
  return {
    onRenew(run) { renew = run; },
    onInspect(run) { inspect = run; },
    get admission(){ return admission; }, rehydrate, advance(time) { now=time; }, failAlarm() { failAlarm=true; },
    create: (digit, capacity = 2) => admission.dispatch('create', { ...createBody(digit), settings: { capacity } }, origin),
    counts() {
      const count = (table) => db.prepare(`SELECT count(*) AS count FROM ${table}`).get().count;
      return {
        leases: count('lease'), creation: count('creation'),
        daily: db.prepare('SELECT rooms FROM daily ORDER BY day').all().map(({ rooms }) => rooms),
        attempts,
      };
    },
    alarm: () => alarm,
    async fireAt(expected, observedAt = expected) {
      assert.equal(alarm, expected, 'next scheduled alarm');
      now = observedAt;
      alarm = null;
      await admission.alarm();
    },
  };
}

const emergency = (now) => ({trialId:'fixture', mode:'emergency', operationId:'a'.repeat(32), expiresAt:now+60_000});

test('failed and unconfirmed room stays pending past expiry across restart; no automatic reopen', async t => {
  const r = setup(t, DAY_MS, 2);
  assert.equal((await r.create('a')).status,503);
  assert.equal((await r.admission.armTrial()).until,DAY_MS+24_000);
  assert.equal((await r.create('a')).status,200);
  assert.deepEqual(await r.admission.stopTrial(emergency(DAY_MS)),{mode:'emergency',pendingRooms:1});
  r.rehydrate();
  const afterExpiry = DAY_MS+ADMISSION_LIMITS.ttlMs+1;
  r.advance(afterExpiry);
  assert.equal((await r.create('b')).status,503);
  assert.equal(await r.admission.armTrial(),null);
  await r.fireAt(DAY_MS, afterExpiry);
  assert.equal((await r.admission.stopTrial(emergency(afterExpiry))).pendingRooms, 1);
  await r.fireAt(afterExpiry + 3_000);
  assert.equal((await r.admission.stopStatus()).pendingRooms, 0);
  assert.equal((await r.create('c')).status,503);
});

test('stored expiry refuses renewal after restart even when no stop request arrives', async t => {
  const r=setup(t,DAY_MS);
  const lease=await r.admission.armTrial();
  r.advance(lease.until);
  r.rehydrate();
  assert.equal(await r.admission.armTrial(),null);
  assert.equal((await r.admission.stopStatus()).mode,'emergency');
});

test('stop persists and attempts delivery even if recovery alarm cannot be set', async t => {
  const r=setup(t,DAY_MS);
  await r.admission.armTrial();
  assert.equal((await r.create('a')).status,200);
  r.failAlarm();
  assert.deepEqual(await r.admission.stopTrial(emergency(DAY_MS)),{mode:'emergency',pendingRooms:0});
  r.rehydrate();
  assert.equal((await r.create('b')).status,503);
});

test('a restarted admission sees only a committed grant even if renewal is interrupted after room receipt', async t => {
  const r = setup(t, DAY_MS);
  await r.admission.armTrial();
  assert.equal((await r.create('a')).status, 200);
  r.advance(DAY_MS + 1_000);
  let received;
  let finish;
  const reached = new Promise(resolve => { received = resolve; });
  r.onRenew(until => new Promise(resolve => { finish = resolve; received(until); }));
  const renewal = r.admission.armTrial();
  const until = await reached;
  r.rehydrate();
  assert.equal(await r.admission.operatingGrant(), until, 'room received an already committed grant');
  finish('renewed');
  assert.deepEqual(await renewal, { until });
});

test('emergency persists and is observable while a renewal and a gameplay room RPC are outstanding', async t => {
  const r = setup(t, DAY_MS);
  await r.admission.armTrial();
  assert.equal((await r.create('a')).status, 200);
  r.advance(DAY_MS + 1_000);
  let reachedInspect;
  let completeInspect;
  const inspectionStarted = new Promise(resolve => { reachedInspect = resolve; });
  r.onInspect(() => new Promise(resolve => { completeInspect = resolve; reachedInspect(); }));
  const gameplay = r.create('a');
  await inspectionStarted;
  let reached;
  let completeRoom;
  const deliveryStarted = new Promise(resolve => { reached = resolve; });
  r.onRenew(() => new Promise(resolve => { completeRoom = resolve; reached(); }));
  const renewal = r.admission.armTrial();
  await deliveryStarted;
  const stopping = r.admission.stopTrial(emergency(DAY_MS + 1_000));
  assert.equal((await r.admission.stopStatus()).mode, 'emergency');
  assert.equal(await r.admission.operatingGrant(), null);
  assert.deepEqual(await stopping, { mode: 'emergency', pendingRooms: 0 });
  completeInspect(null);
  completeRoom('renewed');
  assert.equal((await gameplay).status, 503);
  assert.equal(await renewal, null);
  r.rehydrate();
  assert.equal(await r.admission.armTrial(), null);
});

test('a failed room renewal leaves emergency durable and never rearms', async t => {
  const r = setup(t, DAY_MS);
  await r.admission.armTrial();
  assert.equal((await r.create('a')).status, 200);
  r.advance(DAY_MS + 1_000);
  r.onRenew(async () => { throw Error('delivery interrupted'); });
  assert.equal(await r.admission.armTrial(), null);
  r.rehydrate();
  assert.equal((await r.admission.stopStatus()).mode, 'emergency');
  assert.equal(await r.admission.operatingGrant(), null);
  assert.equal((await r.create('b')).status, 503);
});

test('only confirmed natural closes free the sole live slot; the cumulative budget remains two', async t => {
  const r = setup(t, DAY_MS);
  await r.admission.armTrial();
  const first = await r.create('a');
  assert.equal(first.status, 200);
  assert.equal(await r.admission.retire(first.body.roomId, false), false);
  assert.equal((await r.create('b')).body.code, 'SERVICE_BUSY');
  assert.equal(await r.admission.retire(first.body.roomId, true), true);
  const second = await r.create('b');
  assert.equal(second.status, 200);
  await r.admission.retire(second.body.roomId, true);
  r.rehydrate();
  assert.equal((await r.create('c')).body.code, 'TRIAL_LIMIT');
});

test('five stop attempts survive a restart; later stop requests consume no additional attempts', async t => {
  const r = setup(t, DAY_MS, Infinity);
  await r.admission.armTrial();
  const created = await r.create('a');
  assert.equal(created.status, 200);
  await r.admission.stopTrial(emergency(DAY_MS));
  for (const offset of [0, 1_000, 4_000, 10_000, 24_000, 25_000]) {
    if (r.alarm() !== DAY_MS + offset) continue;
    r.rehydrate();
    await r.fireAt(DAY_MS + offset);
    await r.admission.stopTrial(emergency(DAY_MS + offset));
  }
  assert.equal(r.counts().attempts, 5);
  assert.equal((await r.admission.stopStatus()).unconfirmedRooms, 1);
  assert.equal((await r.create('b')).status, 503);
  assert.equal(await r.admission.retire(created.body.roomId, true), true);
  assert.equal((await r.admission.stopStatus()).pendingRooms, 0);
});

test('expired room refuses a live-socket command while the reverse grant RPC and alarm are outstanding', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let now = DAY_MS;
  let alarm = null;
  const frames = [];
  const waits = [];
  const sockets = [];
  const storage = {
    sql: {
      exec(query, ...params) {
        const rows = db.prepare(query).all(...params);
        return { one: () => rows[0], toArray: () => rows, rowsWritten: db.prepare('SELECT changes() as count').get().count };
      },
    },
    transactionSync(run) {
      db.exec('BEGIN');
      try {
        const result = run();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    sync() {},
    getAlarm: () => alarm,
    setAlarm(value) { alarm = value; },
    deleteAlarm() { alarm = null; },
  };
  let enterGrant;
  let releaseGrant;
  const grantStarted = new Promise(resolve => { enterGrant = resolve; });
  const ctx = { storage, waitUntil: (task) => waits.push(task), getWebSockets: () => sockets };
  const room = new RoomDO(ctx, { M4_B_DIRECT_STOP: '1', ADMISSION: { getByName: () => ({
    operatingGrant() {
      return new Promise(resolve => { releaseGrant = resolve; enterGrant(); });
    },
    async retire() { return true; },
  }) } });
  room.now = () => now;
  room.operatingUntil = now + 24_000;
  const bound = bindSeat(room.initialRoom({ roomId: 'a'.repeat(32), createdAt: now, capacity: 4 }), 1, now);
  await room.persist(bound.state);
  const ws = {
    readyState: 1, deserializeAttachment: () => bound.connection,
    send: (frame) => frames.push(JSON.parse(frame)),
    close() { this.readyState = 3; },
  };
  sockets.push(ws);
  const ping = (seq) => JSON.stringify({ v: 1, type: 'CLOCK_PING', requestId: 'probe-' + seq,
    payload: { clientStamp: 43.25, seq } });
  await room.webSocketMessage(ws, ping(1));
  assert.deepEqual(frames.map(({ type }) => type), ['CLOCK_PONG']);
  now = room.operatingUntil - 1;
  const renewal = room.renewOperatingLease(now + 24_000);
  await grantStarted;
  now = room.operatingUntil;
  await room.webSocketMessage(ws, ping(2));
  for (const task of waits) await task;
  assert.deepEqual(frames.map(({ type }) => type), ['CLOCK_PONG', 'SNAPSHOT']);
  assert.equal(frames.at(-1).payload.phase, 'CLOSED');
  assert.equal(ws.readyState, 3);
  assert.equal(room.store.load(), null);
  releaseGrant(now + 24_000);
  assert.equal(await renewal, 'closed');
});

test('head-to-head admits only two seats and spends exactly one lifetime room across restart', async t => {
  const r = setup(t, DAY_MS, 0, 'head-to-head');
  assert.equal((await r.create('a')).status, 503);
  await r.admission.armTrial();
  assert.deepEqual(await r.create('a', 3), { status: 400, body: { code: 'TRIAL_REQUIRES_TWO_SEATS' } });
  assert.deepEqual(await r.create('a', 4), { status: 400, body: { code: 'TRIAL_REQUIRES_TWO_SEATS' } });
  const first = await r.create('a');
  assert.equal(first.status, 200);
  assert.equal((await r.create('b')).body.code, 'SERVICE_BUSY');
  assert.equal(await r.admission.retire(first.body.roomId, true), true);
  r.rehydrate();
  assert.deepEqual(await r.create('b'), { status: 429, body: { code: 'TRIAL_LIMIT' } });
});

test('the exact 180-second horizon survives rearming and restart and stops admission', async t => {
  const r = setup(t, DAY_MS, 0, 'head-to-head');
  const trialEndsAt = DAY_MS + 180_000;
  assert.deepEqual(await r.admission.armTrial(), { until: DAY_MS + 24_000, trialEndsAt });
  const first = await r.create('a');
  assert.equal(first.status, 200);
  r.onRenew(async () => 'renewed');
  for (let step = 10_000; step < 180_000; step += 10_000) {
    r.advance(DAY_MS + step);
    if (step % 20_000 === 0) r.rehydrate();
    assert.deepEqual(await r.admission.armTrial(), { until: Math.min(DAY_MS + step + 24_000, trialEndsAt), trialEndsAt });
  }
  r.advance(trialEndsAt - 1);
  r.rehydrate();
  assert.deepEqual(await r.admission.armTrial(), { until: trialEndsAt, trialEndsAt });
  assert.equal(await r.admission.operatingGrant(), trialEndsAt);
  r.advance(trialEndsAt);
  r.rehydrate();
  assert.equal(await r.admission.operatingGrant(), null);
  assert.equal(await r.admission.armTrial(), null);
  assert.equal((await r.admission.stopStatus()).trialEndsAt, trialEndsAt);
  assert.equal((await r.admission.stopStatus()).mode, 'emergency');
  assert.equal((await r.admission.dispatch('resume', first.body, origin)).status, 503);
  assert.equal((await r.create('b')).status, 503);
});

test('head-to-head ingress refuses an omitted or unexpected trial profile before dispatch', async () => {
  const request = new Request('https://trial.invalid/');
  for (const value of [undefined, '', 'other']) {
    const response = await headToHead.fetch(request, { M4_B_TRIAL_PROFILE: value });
    assert.equal(response.status, 503);
  }
});

test('head-to-head reserves at most 1,200 current-seat messages, including across restart', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = { sql: { exec(query, ...params) {
    const rows = db.prepare(query).all(...params);
    return { toArray: () => rows };
  } } };
  let closed = 0;
  function newRoom() {
    const room = new RoomDO({ storage }, { M4_B_DIRECT_STOP: '1', M4_B_TRIAL_PROFILE: 'head-to-head' });
    // This case tests the persistent allowance independently of the per-seat rate.
    room.buckets = { take: () => true };
    room.closeRoom = async () => { closed++; };
    return room;
  }
  const before = newRoom();
  const { state, connection } = bindSeat(before.initialRoom({
    roomId: 'b'.repeat(32), createdAt: DAY_MS, capacity: 2,
  }), 1, DAY_MS);
  for (let i = 0; i < 17; i++) assert.equal(await before.allowMessage(state, connection, '', DAY_MS), true);
  assert.equal(db.prepare('SELECT reserved FROM message_budget').get().reserved, 32);

  const after = newRoom();
  for (let i = 32; i < 1200; i++) assert.equal(await after.allowMessage(state, connection, '', DAY_MS), true);
  assert.equal(await after.allowMessage(state, connection, '', DAY_MS), false);
  assert.equal(db.prepare('SELECT reserved FROM message_budget').get().reserved, 1200);
  assert.equal(closed, 1);
});
