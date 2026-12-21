import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindSeat, createRoomState, encodeRoomState, handleMessage, publicSnapshot, restoreRoomState, tickRoom } from './room.mjs';
import { parseClientMessage } from './protocol.mjs';

// When friends do not all come, the person who made the room fills the empty seats with CPUs and starts (2026-12-21 利用者指示).
const epochMs = 1_800_000_000_000;
const cards = Array.from('abcd', (id) => ({ id, label: id, prompt: id.toUpperCase() }));
const room = (capacity, bots = []) => createRoomState({ roomId: 'room', datasetVersion: 'fiction', matchId: 'match', createdAt: epochMs,
  capacity, cards, order: ['a', 'b', 'c', 'd'], requireRoundAck: true, bots, botSeed: bots.length ? 7 : undefined });

function send(state, connection, type, requestId, at, payload = {}) {
  return handleMessage(state, connection, JSON.stringify({ v: 1, type, requestId, payload }), epochMs + at);
}
const code = (result) => result.reply.payload.code;

test('the host fills both empty seats of a four-person room and the match starts', () => {
  const host = bindSeat(room(4), 1, epochMs);
  const friend = bindSeat(host.state, 2, epochMs);
  let state = send(friend.state, host.connection, 'READY', 'r1', 0).state;
  state = send(state, friend.connection, 'READY', 'r2', 0).state;
  assert.equal(state.game.phase, 'LOBBY', 'two of four people cannot start alone');
  const result = send(state, host.connection, 'FILL_CPUS', 'fill', 10, { cpus: [{ id: 'c010', level: 4 }, { id: 'c200', level: 9 }] });
  assert.equal(result.reply.type, 'PLAYER_STATE');
  state = result.state;
  assert.equal(state.game.phase, 'COUNTDOWN');
  const view = publicSnapshot(state).payload;
  assert.deepEqual(view.bots, [{ seat: 3, id: 'c010', level: 4 }, { seat: 4, id: 'c200', level: 9 }]);
  assert.deepEqual(view.connectedSeats, [1, 2, 3, 4]);
  assert.deepEqual(restoreRoomState(encodeRoomState(state)), state);
  // The CPUs play: the round opens and the room keeps ticking.
  assert.equal(tickRoom(state, epochMs + 10_000).game.phase !== 'LOBBY', true);
});

test('one person alone can fill three seats; a room already made with a CPU keeps it', () => {
  const host = bindSeat(room(4), 1, epochMs);
  let state = send(host.state, host.connection, 'READY', 'r1', 0).state;
  const three = [{ id: 'c001', level: 1 }, { id: 'c002', level: 2 }, { id: 'c003', level: 3 }];
  state = send(state, host.connection, 'FILL_CPUS', 'fill', 5, { cpus: three }).state;
  assert.deepEqual(state.game.bots.map(({ seat }) => seat), [2, 3, 4]);
  assert.deepEqual(restoreRoomState(encodeRoomState(state)), state);

  const withCpu = bindSeat(room(3, [{ id: 'c050', level: 5 }]), 1, epochMs);
  let other = send(withCpu.state, withCpu.connection, 'READY', 'r1', 0).state;
  other = send(other, withCpu.connection, 'FILL_CPUS', 'fill', 5, { cpus: [{ id: 'c051', level: 5 }] }).state;
  assert.deepEqual(other.game.bots.map(({ seat, id }) => [seat, id]), [[2, 'c051'], [3, 'c050']]);
});

test('only the host, only when everyone present is ready, and only one CPU per empty seat', () => {
  const host = bindSeat(room(3), 1, epochMs);
  const friend = bindSeat(host.state, 2, epochMs);
  let state = send(friend.state, host.connection, 'READY', 'r1', 0).state;
  const one = { cpus: [{ id: 'c010', level: 4 }] };
  assert.equal(code(send(state, host.connection, 'FILL_CPUS', 'f1', 5, one)), 'NOT_READY');
  state = send(state, friend.connection, 'READY', 'r2', 0).state;
  assert.equal(code(send(state, friend.connection, 'FILL_CPUS', 'f2', 5, one)), 'NOT_HOST');
  assert.equal(code(send(state, host.connection, 'FILL_CPUS', 'f3', 5, { cpus: [{ id: 'c010', level: 4 }, { id: 'c011', level: 4 }] })), 'INVALID_CPUS');
  assert.equal(code(send(state, host.connection, 'FILL_CPUS', 'f4', 5, { cpus: [{ id: 'nope', level: 4 }] })), 'INVALID_CPUS');
  assert.equal(send(state, host.connection, 'FILL_CPUS', 'f5', 5, one).state.game.phase, 'COUNTDOWN');
  assert.equal(parseClientMessage(JSON.stringify({ v: 1, type: 'FILL_CPUS', requestId: 'x', payload: { cpus: [] } })).error, 'INVALID_MESSAGE');
  assert.equal(parseClientMessage(JSON.stringify({ v: 1, type: 'FILL_CPUS', requestId: 'x', payload: { cpus: [{}, {}, {}, {}] } })).error, 'INVALID_MESSAGE');
});

test('a full room and a started match refuse to fill', () => {
  const a = bindSeat(room(2), 1, epochMs);
  const b = bindSeat(a.state, 2, epochMs);
  let state = send(b.state, a.connection, 'READY', 'r1', 0).state;
  assert.equal(code(send(state, a.connection, 'FILL_CPUS', 'f1', 5, { cpus: [{ id: 'c010', level: 4 }] })), 'NOT_READY');
  state = send(state, b.connection, 'READY', 'r2', 0).state;
  assert.equal(state.game.phase, 'COUNTDOWN');
  assert.equal(code(send(state, a.connection, 'FILL_CPUS', 'f2', 5, { cpus: [{ id: 'c010', level: 4 }] })), 'INVALID_PHASE');
});
