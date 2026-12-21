import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindSeat, createRoomState, encodeRoomState, handleMessage, MAX_REQUESTS_PER_SEAT,
  nextDeadline, publicSnapshot, restoreRoomState, tickRoom } from './room.mjs';

const createdAt = 1_800_000_000_000;
const order = [...'cab'];
const cards = [...'abc'].map((id) => ({ id, label: id, prompt: `private-prompt-${id}` }));
const config = { roomId: 'room-local', datasetVersion: 'fiction-v1', createdAt, cards, order, matchId: 'match-local' };
const ready = (requestId = 'ready') => ({ v: 1, type: 'READY', requestId, payload: {} });
const tap = (requestId, poemId = 'c', overrides = {}) => ({ v: 1, type: 'TAP', requestId,
  matchId: config.matchId, roundId: '1', epoch: 1, payload: { poemId }, ...overrides });
const send = (state, connection, message, elapsed) =>
  handleMessage(state, connection, JSON.stringify(message), createdAt + elapsed);
const restore = (state) => restoreRoomState(encodeRoomState(state));

function setup(capacity, readyAt = 0) {
  let state = createRoomState({ ...config, capacity });
  const connections = [];
  for (let seat = 1; seat <= capacity; seat++) {
    const joined = bindSeat(state, seat, createdAt);
    connections.push(joined.connection);
    const result = send(joined.state, joined.connection, ready(), seat === capacity ? readyAt : 0);
    assert.equal(result.reply.type, 'PLAYER_STATE');
    assert.equal(result.publish, true);
    state = result.state;
    assert.equal(publicSnapshot(state).payload.phase, seat === capacity ? 'COUNTDOWN' : 'LOBBY');
  }
  assert.throws(() => bindSeat(state, capacity + 1, state.observedAt), RangeError);
  return { state, connections };
}

for (const capacity of [2, 3, 4]) {
  test(`${capacity} seats: 100 same-time taps award one point in server order`, () => {
    let { state, connections } = setup(capacity);
    assert.equal(nextDeadline(state), createdAt + 3000);
    const seatOrder = connections.slice().reverse();
    const firstRevision = state.game.revision;
    for (let i = 0; i < 100; i++) {
      const result = send(state, seatOrder[i % capacity], tap(`tap-${i}`), 3000);
      assert.equal(result.publish, i === 0);
      assert.deepEqual(result.reply.payload, i === 0 ? { outcome: 'CORRECT' } : { code: 'STALE_ROUND' });
      state = result.state;
    }
    const view = publicSnapshot(state);
    assert.equal(view.revision, firstRevision + 2);
    assert.equal(view.payload.phase, 'ROUND_REVIEW');
    assert.deepEqual(view.payload.slots.map(({ id }) => id), [...'abc']);
    assert.equal(view.payload.slots.find(({ id }) => id === 'c').owner, capacity);
    assert.deepEqual(view.payload.players.map(({ score }) => score), [...Array(capacity - 1).fill(0), 1]);
  });
}

test('binds the room, seat and current generation across restore and socket replacement', () => {
  const { state, connections: [first, second] } = setup(2);
  const replacement = bindSeat(restore(state), first.seat, createdAt);
  assert.equal(replacement.connection.generation, first.generation + 1);
  assert.equal(state.game.revision, replacement.state.game.revision);
  let current = restore(replacement.state);
  const forged = [first, { ...second, roomId: 'other-room' }, { ...second, seat: 3 }, null];
  for (const connection of forged) {
    const result = send(current, connection, tap('old'), 3000);
    assert.deepEqual(result.reply.payload, { code: 'RECONNECT_REQUIRED' });
    assert.equal(result.reply.matchId, undefined);
    current = result.state;
  }
  const obsolete = [{ matchId: 'old-match' }, { roundId: '2' }, { epoch: 0 }, { epoch: 2 }];
  for (const [index, metadata] of obsolete.entries()) {
    const rejected = send(current, replacement.connection, tap(`old-${index}`, 'c', metadata), 3000);
    assert.deepEqual(rejected.reply.payload, { code: 'STALE_ROUND' });
  }
  const accepted = send(current, replacement.connection, tap('new'), 3000);
  assert.equal(accepted.state.game.players[0].score, 1);
});

test('exclusive round deadline, early inputs, late and duplicate ticks preserve scheduled time', () => {
  const { state, connections: [first] } = setup(2);
  const early = send(state, first, tap('early'), 2999);
  assert.deepEqual(early.reply.payload, { code: 'TOO_EARLY' });
  const retried = send(restore(early.state), first, tap('early'), 3000);
  assert.deepEqual(retried.reply, early.reply);
  assert.equal(publicSnapshot(retried.state).payload.phase, 'ROUND_OPEN');
  assert.equal(publicSnapshot(retried.state).payload.startAt, createdAt + 3000);
  assert.equal(publicSnapshot(retried.state).payload.deadlineAt, createdAt + 13000);
  assert.equal(send(state, first, tap('on-time'), 12999).reply.payload.outcome, 'CORRECT');

  const expired = send(state, first, tap('late'), 13000);
  assert.deepEqual(expired.reply.payload, { code: 'TOO_LATE' });
  assert.equal(expired.state.game.slots.find(({ id }) => id === 'c').missed, true);
  assert.equal(nextDeadline(expired.state), createdAt + 14000);
  const delayed = tickRoom(restore(expired.state), createdAt + 15500);
  const direct = tickRoom(state, createdAt + 15500);
  assert.deepEqual(publicSnapshot(delayed), publicSnapshot(direct));
  assert.equal(nextDeadline(delayed), createdAt + 25000);
  assert.strictEqual(tickRoom(delayed, createdAt + 15500), delayed);
  assert.strictEqual(tickRoom(delayed, createdAt + 15000), delayed);
});

test('JSON restart yields the same deadline, revision, replay responses and next result', () => {
  const { state, connections: [first, second] } = setup(2);
  const won = send(state, first, tap('won'), 3005);
  const originalReply = structuredClone(won.reply);
  won.reply.payload.outcome = 'external-edit';
  const resumed = restore(won.state);
  assert.notStrictEqual(resumed, won.state);
  assert.deepEqual(resumed, won.state);
  const replayed = send(resumed, first, tap('won'), 3005);
  assert.deepEqual(replayed.reply, originalReply);
  assert.strictEqual(replayed.state, resumed);
  assert.equal(replayed.publish, false);

  const nextRound = tap('won', 'a', { roundId: '2' });
  const advance = (previous) => send(previous, first, nextRound, 5005);
  const reused = advance(resumed);
  assert.deepEqual(reused, advance(won.state));
  assert.deepEqual(reused.reply.payload, { code: 'REQUEST_ID_REUSED' });
  const award = send(reused.state, second, nextRound, 5005);
  assert.equal(award.reply.payload.outcome, 'CORRECT');
  assert.deepEqual(publicSnapshot(restore(award.state)), publicSnapshot(award.state));
  assert.deepEqual(award.state.game.players.map(({ score }) => score), [1, 1]);
});

test('wrong attempt locks one seat and all wrong picks resolve with no score', () => {
  const { state, connections: [first, second] } = setup(2);
  const invalid = send(state, first, tap('unknown', 'z'), 3000);
  assert.deepEqual(invalid.reply.payload, { code: 'INVALID_CARD' });
  const wrong = send(invalid.state, first, tap('wrong', 'a'), 3000);
  assert.equal(wrong.reply.payload.outcome, 'WRONG');
  const attempted = send(wrong.state, first, tap('again'), 3000);
  assert.deepEqual(attempted.reply.payload, { code: 'ALREADY_ATTEMPTED' });
  const allWrong = send(attempted.state, second, tap('wrong', 'b'), 3000);
  const { phase, players, slots } = publicSnapshot(allWrong.state).payload;
  assert.equal(phase, 'ROUND_REVIEW');
  assert.ok(players.every(({ attempted, score }) => attempted && score === 0));
  assert.equal(slots.find(({ id }) => id === 'c').missed, true);
});

test('room expiry is absolute even after JSON restart and takes precedence over a round', () => {
  const { state, connections: [first] } = setup(2, 896_999);
  const before = tickRoom(state, createdAt + 899_999);
  assert.equal(publicSnapshot(before).payload.phase, 'ROUND_OPEN');
  assert.equal(nextDeadline(restore(before)), createdAt + 900_000);
  assert.equal(publicSnapshot(before).payload.deadlineAt, createdAt + 900_000);
  const expired = send(restore(before), first, tap('expiry'), 900_000);
  assert.deepEqual(expired.reply.payload, { code: 'ROOM_EXPIRED' });
  assert.equal(publicSnapshot(expired.state).payload.phase, 'CLOSED');
  assert.equal(expired.state.game.players[0].score, 0);
  assert.equal(nextDeadline(restore(expired.state)), null);
  assert.strictEqual(tickRoom(expired.state, createdAt + 930_000), expired.state);
  assert.throws(() => bindSeat(expired.state, 1, createdAt + 930_000), RangeError);
  assert.throws(() => restoreRoomState(JSON.stringify({ ...state, expiresAt: state.expiresAt + 1 })), TypeError);
  assert.throws(() => restoreRoomState(JSON.stringify({ ...state, storageVersion: 2 })), TypeError);
});

test('public snapshot reveals the current prompt only, including in sync after restore', () => {
  const { state, connections: [first] } = setup(2);
  const sync = { v: 1, type: 'SYNC_REQUEST', requestId: 'sync', payload: { lastRevision: 0 } };
  const countdown = send(state, first, sync, 0).reply;
  assert.equal(countdown.payload.prompt, null);
  const retry = send(state, first, tap('private-receipt'), 2999);
  const reply = send(restore(retry.state), first, sync, 3000).reply;
  assert.equal(reply.type, 'SNAPSHOT');
  assert.equal(reply.requestId, 'sync');
  assert.equal(reply.payload.prompt, 'private-prompt-c');
  const wire = JSON.stringify(reply);
  assert.doesNotMatch(wire, /private-prompt-[ab]|private-receipt|"order"|generation|connections|digest|secret|storageVersion/i);
  assert.ok(reply.payload.slots.every((slot) => !Object.hasOwn(slot, 'prompt')));
  reply.payload.slots[0].id = 'tamper';
  assert.equal(publicSnapshot(state).payload.slots[0].id, 'a');
});

test('bounded receipts never evict a request and survive restore', () => {
  let { state, connections: [first] } = setup(2);
  for (let i = 1; i < MAX_REQUESTS_PER_SEAT; i++) {
    state = send(state, first, tap(`early-${i}`), 1).state;
  }
  const limited = send(restore(state), first, tap('fresh'), 3000);
  assert.deepEqual(limited.reply.payload, { code: 'RATE_LIMIT' });
  const replay = send(limited.state, first, tap('early-1'), 3000);
  assert.deepEqual(replay.reply.payload, { code: 'TOO_EARLY' });
  assert.equal(publicSnapshot(replay.state).payload.players[0].score, 0);
});

test('server clock regression cannot accept a tap or rewind observed time on restore', () => {
  const { state, connections: [first] } = setup(2);
  const observed = tickRoom(state, createdAt + 3001);
  const rejected = send(restore(observed), first, tap('regressed'), 3000);
  assert.deepEqual(rejected.reply.payload, { code: 'CLOCK_REGRESSION' });
  assert.deepEqual(rejected.state, observed);
  assert.equal(send(rejected.state, first, tap('fresh'), 3001).reply.payload.outcome, 'CORRECT');
});
