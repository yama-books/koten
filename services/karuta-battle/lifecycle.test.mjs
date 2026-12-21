import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindSeat, createRoomState, encodeRoomState, handleMessage, isCurrentConnection, nextDeadline,
  publicSnapshot, restoreRoomState, tickRoom, unbindSeat } from './room.mjs';

const epochMs = 1_800_000_000_000;
const options = { roomId: 'room', datasetVersion: 'fiction', matchId: 'match', createdAt: epochMs,
  capacity: 2, cards: Array.from('ab', (id) => ({ id, label: id, prompt: id.toUpperCase() })),
  order: ['a', 'b'], requireRoundAck: true };

function send(state, connection, type, requestId, at, round, payload = {}) {
  const { matchId, roundId, epoch } = round ?? {};
  return handleMessage(state, connection, JSON.stringify({ v: 1, type, requestId, payload,
    ...(round ? { matchId, roundId, epoch } : {}),
  }), epochMs + at);
}

function readyRoom() {
  const first = bindSeat(createRoomState(options), 1, epochMs);
  const second = bindSeat(first.state, 2, epochMs);
  const oneReady = send(second.state, first.connection, 'READY', 'ready', 0).state;
  const state = send(oneReady, second.connection, 'READY', 'ready', 0).state;
  return { state, a: first.connection, b: second.connection };
}

test('ACK deadline is exclusive, a delayed wake reserves one new epoch, and hard TTL stays fixed', () => {
  const { state, a, b } = readyRoom();
  const cancelled = publicSnapshot(state);
  const one = send(state, a, 'ROUND_ACK', 'one', 2699, cancelled).state;
  const late = send(one, b, 'ROUND_ACK', 'late', 2700, cancelled);
  assert.equal(late.reply.payload.code, 'STALE_ROUND');
  assert.equal(late.state.lifecycle.epoch, 2);
  const delayed = tickRoom(state, epochMs + 25_000);
  assert.equal(delayed.lifecycle.epoch, 2);
  assert.equal(publicSnapshot(delayed).payload.startAt, epochMs + 26_000);
  const closed = tickRoom(state, epochMs + 900_000);
  assert.equal(closed.game.phase, 'CLOSED');
  assert.equal(nextDeadline(closed), null);
  assert.deepEqual(restoreRoomState(encodeRoomState(closed)), closed);
});

test('disconnect before display re-reserves the same round and rejects the old connection and epoch', () => {
  const { state, a, b } = readyRoom();
  const old = publicSnapshot(state);
  const paused = unbindSeat(state, b, epochMs + 100);
  assert.equal(paused.game.phase, 'PAUSED');
  assert.equal(paused.game.slots[0].missed, false);
  assert.equal(nextDeadline(paused), epochMs + 20_100);
  const rebound = bindSeat(restoreRoomState(encodeRoomState(paused)), 2, epochMs + 20_099);
  assert.equal(isCurrentConnection(rebound.state, b), false);
  assert.equal(isCurrentConnection(rebound.state, rebound.connection), true);
  const one = send(rebound.state, a, 'READY', 'again', 20_099).state;
  const both = send(one, rebound.connection, 'READY', 'again', 20_099).state;
  const reservation = publicSnapshot(both);
  assert.equal(reservation.roundId, old.roundId);
  assert.equal(reservation.epoch, old.epoch + 1);
  assert.equal(send(both, a, 'TAP', 'old', 20_099, old, { poemId: 'a' }).reply.payload.code, 'STALE_ROUND');
  assert.equal(tickRoom(paused, epochMs + 20_100).game.phase, 'CLOSED');
});

for (const replaceLive of [false, true]) {
  const scenario = replaceLive ? 'live socket replacement' : 'second disconnect and reconnect';
  test(`${scenario} invalidates READY during recovery across JSON restore`, () => {
    const { state, a, b } = readyRoom();
    const original = publicSnapshot(state);
    const firstPause = unbindSeat(state, b, epochMs + 100);
    const resumedB = bindSeat(firstPause, 2, epochMs + 200);
    const earlierReady = send(resumedB.state, a, 'READY', 'previous-recovery', 300);
    const recovering = replaceLive ? earlierReady.state : unbindSeat(earlierReady.state, a, epochMs + 400);
    if (!replaceLive) assert.equal(nextDeadline(recovering), epochMs + 20_400);
    const restored = restoreRoomState(encodeRoomState(recovering));
    const resumedA = bindSeat(restored, 1, epochMs + 500);
    const onlyB = send(resumedA.state, resumedB.connection, 'READY', 'second-recovery', 600);
    assert.equal(onlyB.state.game.phase, 'PAUSED');
    assert.deepEqual(onlyB.state.game.players.map(({ ready }) => ready), [false, true]);
    const oldGeneration = send(onlyB.state, a, 'READY', 'from-old-generation', 600);
    assert.equal(oldGeneration.reply.payload.code, 'RECONNECT_REQUIRED');
    assert.strictEqual(oldGeneration.state, onlyB.state);
    const replay = send(onlyB.state, resumedA.connection, 'READY', 'previous-recovery', 600);
    assert.deepEqual(replay.reply, earlierReady.reply);
    assert.strictEqual(replay.state, onlyB.state);
    assert.equal(replay.publish, false);
    const both = send(replay.state, resumedA.connection, 'READY', 'second-recovery', 700).state;
    const reservation = publicSnapshot(both);
    assert.equal(reservation.payload.phase, 'COUNTDOWN');
    assert.equal(reservation.roundId, original.roundId);
    assert.equal(reservation.epoch, original.epoch + 1);
    assert.equal(both.lifecycle.interruptions, 1);
    assert.equal(reservation.payload.prompt, null);
  });
}

test('lobby seat expiry resets readiness, starts a new membership and rejects delayed disconnects', () => {
  const first = bindSeat(createRoomState(options), 1, epochMs);
  const second = bindSeat(first.state, 2, epochMs);
  const ready = send(second.state, second.connection, 'READY', 'ready', 0).state;
  const paused = unbindSeat(ready, first.connection, epochMs + 20);
  assert.equal(publicSnapshot(paused).payload.players[1].ready, false);
  const released = tickRoom(paused, epochMs + 20_020);
  const replacement = bindSeat(released, 1, epochMs + 20_020);
  assert.notEqual(replacement.state.connections[0].member, first.state.connections[0].member);
  assert.strictEqual(unbindSeat(replacement.state, first.connection, epochMs + 20_020), replacement.state);
});
