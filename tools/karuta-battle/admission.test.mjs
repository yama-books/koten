import assert from "node:assert/strict";
import test from "node:test";
import { ADMISSION_LIMITS, AdmissionSimulation } from "./admission.mjs";

const midnight = Date.UTC(2026, 11, 11);
const { ttlMs } = ADMISSION_LIMITS;
const request = (number, seats = 4) => ({
  requestId: `request-${number}`,
  roomId: `room-${number}`,
  seats,
});

test("reserves both capacity limits, with one winner for the final room", async () => {
  const now = midnight;
  const admission = new AdmissionSimulation();
  for (let index = 0; index < 9; index++) {
    assert.equal(admission.reserve(request(index, 2), now).ok, true);
  }
  const attempts = await Promise.all([9, 10].map(async (index) => {
    await Promise.resolve();
    return admission.reserve(request(index), now);
  }));
  assert.deepEqual(attempts.map(({ ok }) => ok), [true, false]);
  assert.equal(attempts[1].reason, "room-limit");
  assert.equal(admission.inspect(now).dailyRooms, 10);

  const full = new AdmissionSimulation();
  for (let index = 0; index < 10; index++) {
    assert.equal(full.reserve(request(index), now).ok, true);
  }
  assert.equal(full.inspect(now).seats, 40);
  assert.equal(full.reserve(request(10), now).reason, "seat-limit");
});

test("replays without extending TTL or charging again, and never resurrects a room", () => {
  const admission = new AdmissionSimulation();
  const input = request(1);
  const created = admission.reserve(input, midnight);
  assert.equal(created.ok, true);
  const end = midnight + ttlMs;
  assert.deepEqual(admission.reserve(input, end - 1), created);
  assert.equal(admission.reserve({ ...input, seats: 2 }, end - 1).reason, "request-conflict");
  assert.equal(admission.inspect(end - 1).dailyRooms, 1);
  assert.equal(admission.room(input.roomId, end), null);
  assert.equal(admission.inspect(end).seats, 0);
  assert.equal(admission.reserve(input, end).reason, "room-id-used");
});

test("charges both UTC days for a crossing lease, but excludes its end instant", () => {
  const admission = new AdmissionSimulation();
  assert.equal(admission.reserve(request(1), midnight - ttlMs).ok, true);
  assert.equal(admission.inspect(midnight - ttlMs).nextDayRooms, 0);

  const crossing = midnight - ttlMs + 1;
  assert.equal(admission.reserve(request(2), crossing).ok, true);
  assert.equal(admission.inspect(crossing).nextDayRooms, 1);
  assert.equal(admission.inspect(midnight).dailyRooms, 1);
  assert.equal(admission.inspect(midnight).rooms, 1);
  assert.equal(admission.inspect(midnight + 1).rooms, 0);
  assert.equal(admission.inspect(midnight + 1).dailyRooms, 1);
});

test("blocks the 41st daily booking and keeps failed initialization charges", () => {
  const admission = new AdmissionSimulation();
  const now = midnight - 1;
  for (let index = 0; index < 40; index++) {
    const input = request(index);
    assert.equal(admission.reserve(input, now).ok, true);
    assert.equal(admission.close(input.roomId, now), true);
    assert.equal(admission.close(input.roomId, now), false);
    assert.equal(admission.reserve(input, now).reason, "room-closed");
  }
  assert.equal(admission.reserve(request(40), now).reason, "daily-limit");
  assert.equal(admission.inspect(now).nextDayRooms, 40);
  assert.equal(admission.reserve(request(40), midnight).reason, "daily-limit");
  assert.equal(admission.reserve(request(40), Date.UTC(2026, 11, 12)).ok, true);
});

test("drains admitted rooms and force-closes them in emergency mode", () => {
  const admission = new AdmissionSimulation();
  const input = request(1);
  const created = admission.reserve(input, midnight);
  admission.setMode("drain", midnight);
  assert.equal(admission.reserve(request(2), midnight).reason, "drain");
  assert.deepEqual(admission.reserve(input, midnight), created);
  admission.setMode("emergency", midnight);
  assert.equal(admission.room(input.roomId, midnight), null);
  assert.equal(admission.reserve(input, midnight).reason, "room-closed");
  assert.equal(admission.reserve(request(2), midnight).reason, "emergency");
  assert.equal(admission.inspect(midnight).seats, 0);
  assert.equal(admission.inspect(midnight).dailyRooms, 1);
  admission.setMode("open", midnight);
  assert.equal(admission.reserve(request(2), midnight).ok, true);
});
