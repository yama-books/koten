import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import WebSocket from 'ws';
import { ROOM_TTL } from '../../../tools/karuta-battle/room.mjs';
import { command, distribution, isSnapshot, startLocal } from './m2d-runtime.mjs';

const ROOMS = 10;
const SEATS = 4;
const CARDS = 20;
const WAVES = 2;

async function socket(origin, room, seat, sockets) {
  const address = new URL(`/local/rooms/${room}/connect?seat=${seat}&deck=wide`, origin);
  address.protocol = 'ws:';
  const ws = new WebSocket(address, { handshakeTimeout: 35_000 });
  sockets.add(ws);
  ws.once('close', () => sockets.delete(ws));
  const frames = [];
  const waiters = new Set();
  let sent = 0;
  ws.on('message', (buffer) => {
    const frame = { at: performance.now(), message: JSON.parse(buffer.toString()), bytes: buffer.byteLength };
    frames.push(frame);
    for (const waiter of waiters) {
      if (waiter.accept(frame.message)) waiter.done(frame);
    }
  });
  // Unexpected socket closures surface through the bounded waits with room and seat.
  ws.on('error', () => {});
  await once(ws, 'open', { signal: AbortSignal.timeout(35_000) });
  return {
    ws, frames, sent: () => sent,
    send(message) {
      const at = performance.now();
      ws.send(JSON.stringify(message));
      sent++;
      return at;
    },
    wait(accept) {
      const frame = frames.find(({ message }) => accept(message));
      if (frame) return Promise.resolve(frame);
      return new Promise((resolve, reject) => {
        const waiter = { accept, done(frame) {
          clearTimeout(timer);
          waiters.delete(waiter);
          resolve(frame);
        } };
        const timer = setTimeout(() => {
          waiters.delete(waiter);
          reject(new Error(`${room} seat ${seat} timed out waiting for a frame`));
        }, 25_000);
        waiters.add(waiter);
      });
    },
  };
}

async function fixture(origin, room, action, method = 'POST') {
  const response = await fetch(`${origin}/local/rooms/${room}/${action}`, { method, signal: AbortSignal.timeout(35_000) });
  assert.equal(response.status, method === 'GET' ? 200 : 204, `${room} ${action}`);
  return method === 'GET' ? response.json() : undefined;
}

async function advance(origin, room, now, target) {
  assert.ok(Number.isInteger(target) && target > now, `${room} scheduled deadline`);
  await fixture(origin, room, `step?ms=${target - now}`);
}

async function allViews(peers, phase, roundId) {
  return Promise.all(peers.map((peer) => peer.wait((message) =>
    isSnapshot(phase)(message) && (roundId === undefined || message.roundId === roundId))));
}

function spread(frames) {
  const stamps = frames.map(({ at }) => at);
  return Math.max(...stamps) - Math.min(...stamps);
}

async function play(origin, room, peers) {
  const tapRtt = [];
  const openSpread = [];
  const resultSpread = [];
  const lobby = await Promise.all(peers.map((peer) => peer.wait((message) =>
    isSnapshot('LOBBY')(message) && message.payload.connectedSeats.length === SEATS)));
  const ids = lobby[0].message.payload.slots.map(({ id }) => id);
  assert.equal(ids.length, CARDS);
  assert.ok(lobby.every(({ message }) => message.payload.slots.map(({ id }) => id).join(',') === ids.join(',')));
  for (const peer of peers) peer.send(command('READY', 'ready'));
  let countdown = (await allViews(peers, 'COUNTDOWN'))[0].message;

  for (const [index, poemId] of ids.entries()) {
    const ackId = `ack-${index}`;
    for (const peer of peers) peer.send(command('ROUND_ACK', ackId, {}, countdown));
    const acks = await Promise.all(peers.map((peer) => peer.wait((m) => m.requestId === ackId)));
    assert.ok(acks.every(({ message }) => message.type === 'PHASE'));
    await advance(origin, room, countdown.serverNow, countdown.payload.startAt);
    const opened = await allViews(peers, 'ROUND_OPEN', countdown.roundId);
    openSpread.push(spread(opened));
    const tapId = `tap-${index}`;
    const started = peers.map((peer) => peer.send(command('TAP', tapId, { poemId }, opened[0].message)));
    const replies = await Promise.all(peers.map((peer) => peer.wait((m) => m.requestId === tapId)));
    assert.equal(replies.filter(({ message }) => message.payload.outcome === 'CORRECT').length, 1, `${room} round ${index + 1}`);
    for (const [i, reply] of replies.entries()) tapRtt.push(reply.at - started[i]);
    const settled = await allViews(peers, 'ROUND_REVIEW', countdown.roundId);
    resultSpread.push(spread(settled));
    const review = settled[0].message;
    const owner = review.payload.slots[index].owner;
    assert.ok(owner >= 1 && owner <= SEATS);
    assert.ok(settled.every(({ message }) => message.revision === review.revision && message.payload.slots[index].owner === owner));
    await advance(origin, room, review.serverNow, review.payload.nextDeadlineAt);
    if (index + 1 < CARDS) {
      countdown = (await peers[0].wait((m) => isSnapshot('COUNTDOWN')(m) && m.revision > review.revision)).message;
    }
  }

  const results = await allViews(peers, 'RESULTS');
  for (const { message } of results) {
    assert.equal(message.payload.players.reduce((sum, player) => sum + player.score, 0), CARDS);
    assert.ok(message.payload.slots.every(({ owner }) => owner >= 1 && owner <= SEATS));
  }
  const before = await fixture(origin, room, 'metrics', 'GET');
  assert.equal(before.receipts, SEATS * (1 + 2 * CARDS));
  const state = results[0].message;
  assert.equal(state.payload.expiresAt - lobby[0].message.serverNow, ROOM_TTL);
  await advance(origin, room, state.serverNow, state.payload.expiresAt);
  await allViews(peers, 'CLOSED');
  const after = await fixture(origin, room, 'metrics', 'GET');
  assert.equal(after.stateBytes + after.deckBytes + after.receipts + after.receiptBytes, 0);
  assert.equal(after.alarm, null);
  for (const peer of peers) peer.ws.terminate();
  return {
    tapRtt, openSpread, resultSpread, before, after,
    sent: peers.reduce((sum, peer) => sum + peer.sent(), 0),
    received: peers.reduce((sum, peer) => sum + peer.frames.length, 0),
    receivedBytes: peers.reduce((sum, peer) => sum + peer.frames.reduce((n, frame) => n + frame.bytes, 0), 0),
  };
}

test('two ten-room waves of real loopback RoomDO sockets play 20 cards and clear SQLite at TTL', { timeout: 600_000 }, async (t) => {
  const sockets = new Set();
  let origin;
  try {
    origin = await startLocal(t, new URL('./wrangler.m2d-load.jsonc', import.meta.url));
    for (let wave = 1; wave <= WAVES; wave++) {
      const began = performance.now();
      const rooms = Array.from({ length: ROOMS }, (_, index) => `wave-${wave}-room-${index + 1}`);
      const peersByRoom = await Promise.all(rooms.map((room) =>
        Promise.all(Array.from({ length: SEATS }, (_, index) => socket(origin, room, index + 1, sockets)))));
      const active = peersByRoom.flat().filter(({ ws }) => ws.readyState === WebSocket.OPEN).length;
      assert.equal(active, ROOMS * SEATS);
      const results = await Promise.all(rooms.map((room, index) => play(origin, room, peersByRoom[index])));
      const sum = (get) => results.reduce((total, result) => total + get(result), 0);
      t.diagnostic(JSON.stringify({
        wave, rooms: ROOMS, peakSockets: active, completedMatches: results.length, cardsPerMatch: CARDS,
        wallMs: Math.round(performance.now() - began), runnerRssBytes: process.memoryUsage().rss,
        sent: sum((r) => r.sent), received: sum((r) => r.received), receivedBytes: sum((r) => r.receivedBytes),
        tapReplyMs: distribution(results.flatMap((r) => r.tapRtt)),
        openReceiveSpreadMs: distribution(results.flatMap((r) => r.openSpread)),
        resultReceiveSpreadMs: distribution(results.flatMap((r) => r.resultSpread)),
        sqliteRows: sum(({ after: { writes } }) => writes.deckRows + writes.snapshotRows + writes.receiptRows + writes.cleanupRows),
        sqliteRowsMaxPerRoom: Math.max(...results.map(({ after: { writes } }) =>
          writes.deckRows + writes.snapshotRows + writes.receiptRows + writes.cleanupRows)),
        sqliteAllocatedBytesBefore: sum(({ before }) => before.allocatedBytes),
        sqliteAllocatedBytesAfter: sum(({ after }) => after.allocatedBytes),
        alarmWritesObserved: sum(({ after }) => after.alarmWrites),
      }));
    }
  } finally {
    for (const ws of sockets) ws.terminate();
  }
});
