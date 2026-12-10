import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateClock, stampClockPong } from './clock.mjs';
import { bindSeat, createRoomState, handleMessage } from './room.mjs';

const offset = 1_800_000_000_000;

function samples(links) {
  return links.map(([up, down], index) => {
    const c0 = index * 1000 + 0.5;
    const s0 = c0 + offset + up;
    return { c0, s0, s1: s0 + 2, c1: c0 + up + down + 2 };
  });
}

test('clock probe echoes monotonic stamps and uses trusted server receipt and send times', () => {
  const initial = createRoomState({ roomId: 'r', matchId: 'm', datasetVersion: 'test', createdAt: offset,
    capacity: 2, cards: [{ id: '1', prompt: 'sample', label: 'card' }], order: ['1'] });
  const { state, connection } = bindSeat(initial, 1, offset);
  const ping = { v: 1, type: 'CLOCK_PING', requestId: 'probe', payload: { clientStamp: 43.25, seq: 2 } };
  const result = handleMessage(state, connection, JSON.stringify(ping), offset + 10);
  const pong = stampClockPong(result.reply, offset + 12);
  assert.equal(pong.type, 'CLOCK_PONG');
  assert.equal(pong.requestId, 'probe');
  assert.deepEqual(pong.payload, { ...ping.payload, serverReceiveAt: offset + 10, serverSendAt: offset + 12 });
  assert.equal(pong.revision, state.game.revision);
  assert.equal(result.publish, false);
  assert.throws(() => stampClockPong(result.reply, offset + 9), RangeError);
});

test('clock estimate removes server processing and follows client monotonic time across wall-clock changes', () => {
  const traces = samples([[20, 20], [15, 15], [14, 14], [25, 25], [16, 16], [17, 17]]);
  const estimate = estimateClock(traces.map((trace, i) => ({ ...trace, wallTime: offset - i * 50_000 })));
  assert.equal(estimate.offset, offset);
  assert.equal(estimate.medianRtt, 33);
  assert.equal(estimate.jitter, 17);
  assert.equal(estimate.uncertainty, 16);
  assert.equal(estimate.stable, true);
  assert.equal(5000.5 + estimate.offset, offset + 5000.5);
});

test('asymmetric latency biases the estimate, while high RTT and jitter fail the provisional thresholds', () => {
  const asymmetric = estimateClock(samples(Array.from({ length: 5 }, () => [30, 10])));
  assert.equal(asymmetric.offset, offset + 10);
  assert.equal(asymmetric.uncertainty, 20);
  const jitter = estimateClock(samples([[10, 10], [10, 10], [10, 10], [10, 10], [80, 80]]));
  assert.equal(jitter.jitter, 140);
  assert.equal(jitter.stable, false);
  const slow = estimateClock(samples(Array.from({ length: 5 }, () => [110, 110])));
  assert.equal(slow.stable, false);
  assert.throws(() => estimateClock([]), RangeError);
  const bad = samples(Array.from({ length: 5 }, () => [10, 10]));
  bad[0].c1 = bad[0].c0 + 1;
  assert.throws(() => estimateClock(bad), RangeError);
});
