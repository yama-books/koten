import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ADMISSION_LIMITS, DAY_MS, LOBBY_MS } from './admission-policy.mjs';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'cloudflare:workers') {
      return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {constructor(ctx, env) {this.env = env}}' };
    }
    return next(specifier, context);
  },
});
const { AdmissionDO } = await import('./admission-do.mjs');
hooks.deregister();

const origin = 'http://127.0.0.1';
const createBody = (digit) => ({ createRequestId: digit.repeat(32), requestProof: digit.repeat(64), settings: { capacity: 2 } });

function setup(t, start, shutdownFailures = 0) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let now = start;
  let alarm = null;
  let attempts = 0;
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
    setAlarm(value) { alarm = value; },
    sync() {},
  };
  const admission = new AdmissionDO({ storage }, { ROOM: { getByName: () => ({
    async shutdown() {
      if (++attempts <= shutdownFailures) throw new Error('Test shutdown failure');
    },
  }) } });
  admission.now = () => now;
  return {
    admission,
    create: (digit) => admission.dispatch('create', createBody(digit), origin),
    counts() {
      const count = (table) => db.prepare(`SELECT count(*) AS count FROM ${table}`).get().count;
      return {
        leases: count('lease'), creation: count('creation'),
        daily: db.prepare('SELECT rooms FROM daily ORDER BY day').all().map(({ rooms }) => rooms),
        attempts,
      };
    },
    alarm: () => alarm,
    async fireAt(expected) {
      assert.equal(alarm, expected, 'next scheduled alarm');
      now = alarm;
      alarm = null;
      await admission.alarm();
    },
  };
}

test('emergency alarms collect expired rows without requests and stop when no collection remains', async (t) => {
  const runtime = setup(t, DAY_MS);
  assert.equal((await runtime.create('a')).status, 200);
  assert.equal(runtime.alarm(), DAY_MS + LOBBY_MS);
  await runtime.admission.setMode('emergency');
  await runtime.fireAt(DAY_MS + 1_000);
  assert.deepEqual(runtime.counts(), { leases: 0, creation: 1, daily: [1], attempts: 1 });
  await runtime.fireAt(DAY_MS + ADMISSION_LIMITS.ttlMs);
  assert.deepEqual(runtime.counts(), { leases: 0, creation: 0, daily: [1], attempts: 1 });
  await runtime.fireAt(2 * DAY_MS);
  assert.deepEqual(runtime.counts(), { leases: 0, creation: 0, daily: [], attempts: 1 });
  assert.equal(runtime.alarm(), null);
});

test('emergency shutdown retries and keeps same-day budget and request identity on reopen', async (t) => {
  const start = 2 * DAY_MS - 1_500;
  const runtime = setup(t, start, 2);
  assert.equal((await runtime.create('a')).status, 200);
  await runtime.admission.setMode('emergency');
  assert.deepEqual(runtime.counts(), { leases: 1, creation: 1, daily: [1, 1], attempts: 1 });
  await runtime.fireAt(start + 1_000);
  assert.deepEqual(runtime.counts(), { leases: 1, creation: 1, daily: [1, 1], attempts: 2 });
  // The UTC boundary beats the second retry timer.
  await runtime.fireAt(2 * DAY_MS);
  assert.deepEqual(runtime.counts(), { leases: 0, creation: 1, daily: [1], attempts: 3 });
  assert.equal(runtime.alarm(), start + ADMISSION_LIMITS.ttlMs);
  await runtime.admission.setMode('open');
  assert.equal((await runtime.create('a')).status, 404);
  assert.deepEqual(runtime.counts(), { leases: 0, creation: 1, daily: [1], attempts: 3 });
  assert.equal((await runtime.create('b')).status, 200);
  assert.deepEqual(runtime.counts(), { leases: 1, creation: 2, daily: [2], attempts: 3 });
});
