import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Buckets, capacityError, DAY_MS, reservationDays } from './admission-policy.mjs';

test('seat cap blocks the 41st reserved seat independently of the ten-room cap', () => {
  assert.equal(capacityError({ rooms: 9, seats: 37 }, 4), 'SERVICE_BUSY');
  assert.equal(capacityError({ rooms: 9, seats: 36 }, 4), null);
  assert.equal(capacityError({ rooms: 10, seats: 20 }, 2), 'SERVICE_BUSY');
});

test('UTC lease reservation includes both days but excludes the end instant', () => {
  assert.deepEqual(reservationDays(DAY_MS - 1, DAY_MS), [0]);
  assert.deepEqual(reservationDays(DAY_MS - 1, DAY_MS + 1), [0, 1]);
});

test('buckets refill, cap identities, and never refill from a regressed clock', () => {
  const limit = new Buckets(1);
  assert.equal(limit.take('A', 1000, 2, 2), true);
  assert.equal(limit.take('A', 1000, 2, 2), true);
  assert.equal(limit.take('A', 999, 2, 2), false);
  assert.equal(limit.take('A', 1499, 2, 2), false);
  assert.equal(limit.take('A', 1500, 2, 2), true);
  assert.equal(limit.take('new', 1500, 2, 2), false);
  assert.equal(limit.take('new', 61_500, 2, 2), true);
});
