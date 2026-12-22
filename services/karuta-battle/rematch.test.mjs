import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worstCaseMatchDuration } from '../../tools/karuta-battle/room.mjs';
import { bindSeat, createRoomState, encodeRoomState, handleMessage, publicSnapshot, restoreRoomState, unbindSeat } from './room.mjs';

const cards = Array.from({ length: 20 }, (_, i) => ({ id: String(i), label: String(i), prompt: 'fiction-' + i }));
const vote = (state, connection, at = state.observedAt, requestId = 'vote-' + connection.seat, matchId = state.game.matchId) =>
  handleMessage(state, connection, JSON.stringify({ v: 1, requestId, type: 'REMATCH_READY', matchId, payload: {} }), at);

function finishedMatch() {
  let state = createRoomState({ roomId: 'room', datasetVersion: 'fiction', matchId: 'first', createdAt: 1000, capacity: 4,
    cards, order: cards.map(({ id }) => id), requireRoundAck: true });
  const connections = [];
  for (let seat = 1; seat <= 4; seat++) {
    const bound = bindSeat(state, seat, state.createdAt);
    state = bound.state;
    connections.push(bound.connection);
  }
  state = { ...state, game: { ...state.game, phase: 'RESULTS', roundIndex: 19 } };
  return { state, connections };
}

test('the exclusive remaining-time boundary denies a twenty-card rematch without consuming consent', () => {
  const { state, connections } = finishedMatch();
  assert.equal(worstCaseMatchDuration(20), 242_000);
  const boundary = state.expiresAt - 242_000;
  let eligible = state;
  for (const connection of connections.slice(0, 3)) {
    eligible = vote(eligible, connection, boundary - 1).state;
  }
  const denied = vote(eligible, connections[3], boundary);
  assert.equal(denied.reply.payload.code, 'NOT_ENOUGH_TIME');
  assert.equal(denied.state.game.matchId, 'first');
  assert.deepEqual(publicSnapshot(denied.state).payload.rematchReadySeats, [1, 2, 3]);
  const accepted = vote(eligible, connections[3], boundary - 1);
  assert.equal(accepted.state.game.phase, 'COUNTDOWN');
  assert.equal(accepted.state.expiresAt, state.expiresAt);
});

test('results consent survives serialization but clears after a disconnect or a live socket replacement', () => {
  const { state, connections: [a, b] } = finishedMatch();
  const voted = vote(state, a).state;
  const persisted = restoreRoomState(encodeRoomState(voted));
  assert.deepEqual(publicSnapshot(persisted).payload.rematchReadySeats, [1]);
  assert.deepEqual(publicSnapshot(vote(persisted, a, persisted.observedAt, 'other-id').state).payload.rematchReadySeats, [1]);
  const disconnected = unbindSeat(persisted, b, persisted.observedAt);
  assert.deepEqual(publicSnapshot(disconnected).payload.rematchReadySeats, []);
  assert.equal(vote(disconnected, a, persisted.observedAt, 'later').reply.payload.code, 'NOT_READY');
  const replacement = bindSeat(persisted, 2, persisted.observedAt);
  assert.deepEqual(publicSnapshot(replacement.state).payload.rematchReadySeats, []);
  assert.equal(vote(replacement.state, b, persisted.observedAt, 'retired').reply.payload.code, 'RECONNECT_REQUIRED');
  assert.equal(vote(replacement.state, a, persisted.observedAt, 'stale', 'older').reply.payload.code, 'STALE_MATCH');
});

for (const capacity of [2, 3]) {
  test(`${capacity} people play five matches in one room, and the room counts who won each`, () => {
    let state = createRoomState({ roomId: 'room', datasetVersion: 'fiction', matchId: 'first', createdAt: 1000, capacity,
      cards, order: cards.map(({ id }) => id), requireRoundAck: true });
    const connections = [];
    for (let seat = 1; seat <= capacity; seat++) {
      const bound = bindSeat(state, seat, state.createdAt);
      state = bound.state;
      connections.push(bound.connection);
    }
    const finish = (scores) => {
      state = { ...state, game: { ...state.game, phase: 'RESULTS', until: null, roundIndex: 19,
        players: Array.from({ length: capacity }, (_, i) => ({ seat: i + 1, ready: true, score: scores[i], attempted: false, requestIds: [] })) } };
    };
    const results = [[12, 8, 0], [5, 15, 0], [10, 10, 0], [0, 0, 0]];
    const wins = [[1], [2], [1, 2], capacity === 2 ? [1, 2] : [1, 2, 3]];
    for (const [index, scores] of results.entries()) {
      finish(scores);
      assert.deepEqual(publicSnapshot(state).payload.series, index ? wins.slice(0, index) : undefined);
      for (const connection of connections) {
        const voted = vote(state, connection, state.observedAt, `vote-${index}-${connection.seat}`);
        assert.equal(voted.reply.type, 'PLAYER_STATE');
        state = voted.state;
      }
      assert.equal(state.game.phase, 'COUNTDOWN');
      assert.equal(state.lifecycle.firstMatchId, 'first');
      state = restoreRoomState(encodeRoomState(state));
    }
    finish([1, 2, 3]);
    assert.deepEqual(publicSnapshot(state).payload.series, wins);
    assert.equal(vote(state, connections[0], state.observedAt, 'sixth').reply.payload.code, 'REMATCH_LIMIT');
  });
}
