import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join as joinPath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { unstable_startWorker } from 'wrangler';
import WebSocket from 'ws';
import { bindSeat, createRoomState, encodeRoomState, handleMessage } from '../room.mjs';
import { LOCAL_RECEIPTS_PER_SEAT } from '../room-store.mjs';

const config = fileURLToPath(new URL('../wrangler.local.jsonc', import.meta.url));
const parent = tmpdir();
const root = await mkdtemp(joinPath(parent, 'karuta-room-local-'));
const liveSockets = new Set();
let worker;
let origin;

async function start() {
  worker = await unstable_startWorker({ config, dev: { server: { hostname: '127.0.0.1', port: 0 }, remote: false,
    persist: root, inspector: false, watch: false } });
  await worker.ready;
  const url = await worker.url;
  assert.equal(url.hostname, '127.0.0.1');
  origin = url.origin;
}

async function stop() {
  for (const ws of liveSockets) ws.terminate();
  if (worker) await worker.dispose();
  worker = undefined;
}

before(start, { timeout: 30_000 });
after(async () => {
  await stop();
  assert.equal(dirname(root).toLowerCase(), parent.toLowerCase());
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

const path = (room, action) => `/local/rooms/${room}/${action}`;
const phase = (name) => (message) => message.type === 'SNAPSHOT' && message.payload.phase === name;
const byId = (id) => (message) => message.requestId === id;

async function fixtureRequest(room, action, expected = 204) {
  const response = await fetch(`${origin}${path(room, action)}`, { method: expected === 200 ? 'GET' : 'POST' });
  assert.equal(response.status, expected, await response.clone().text());
  return expected === 200 ? response.json() : undefined;
}

async function connect(room, seat, wide = false) {
  const endpoint = new URL(path(room, `connect?seat=${seat}${wide ? '&deck=wide' : ''}`), origin);
  endpoint.protocol = 'ws:';
  const ws = new WebSocket(endpoint);
  const buffer = [];
  const waiting = new Set();
  ws.on('message', (data) => {
    const message = JSON.parse(data.toString());
    for (const waiter of waiting) {
      if (!waiter.accept(message)) continue;
      waiting.delete(waiter);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
      return;
    }
    buffer.push(message);
  });
  liveSockets.add(ws);
  ws.once('close', () => liveSockets.delete(ws));
  try {
    await once(ws, 'open', { signal: AbortSignal.timeout(8000) });
  } catch (error) {
    throw new Error(`${room} seat ${seat} failed to open`, { cause: error });
  }
  return {
    ws,
    send: (message) => ws.send(JSON.stringify(message)),
    wait: (accept, timeout = 8000) => {
      const index = buffer.findIndex(accept);
      if (index !== -1) return Promise.resolve(buffer.splice(index, 1)[0]);
      return new Promise((resolve, reject) => {
        const waiter = { accept, resolve, timer: setTimeout(() => {
          waiting.delete(waiter);
          const last = buffer.slice(-5).map(({ type, requestId, payload }) => [type, requestId, payload.phase, payload.code]);
          reject(new Error(`${room} seat ${seat} timed out at ${accept}; recent messages ${JSON.stringify(last)}`));
        }, timeout) };
        waiting.add(waiter);
      });
    },
    seen: (accept) => buffer.some(accept),
    close: async () => {
      if (ws.readyState === 3) return;
      const closed = once(ws, 'close', { signal: AbortSignal.timeout(8000) });
      ws.terminate();
      await closed.catch((error) => { throw new Error(`${room} seat ${seat} failed to close`, { cause: error }); });
    },
  };
}

function command(type, requestId, payload = {}, round) {
  const { matchId, roundId, epoch } = round ?? {};
  return { v: 1, type, requestId, payload, ...(round ? { matchId, roundId, epoch } : {}) };
}

async function request(peer, message, timeout) {
  peer.send(message);
  return peer.wait(byId(message.requestId), timeout);
}

async function join(room, wide = false) {
  const peers = [];
  for (let seat = 1; seat <= 4; seat++) peers.push(await connect(room, seat, wide));
  await peers[0].wait((view) => phase('LOBBY')(view) && view.payload.connectedSeats.length === 4);
  return peers;
}

async function ready(peers, id, expect = () => true) {
  await Promise.all(peers.map(async (peer) => assert.equal((await request(peer, command('READY', id))).type, 'PLAYER_STATE')));
  return peers[0].wait((view) => phase('COUNTDOWN')(view) && expect(view));
}

async function ack(peers, round, id) {
  await Promise.all(peers.map(async (peer) => {
    const reply = await request(peer, command('ROUND_ACK', id, {}, round));
    assert.equal(reply.type, 'PHASE', JSON.stringify(reply));
  }));
}

const tap = (id, round, poemId = 'a') => command('TAP', id, { poemId }, round);
const score = (view) => view.payload.players.reduce((sum, player) => sum + player.score, 0);

test('four loopback WebSockets follow a real alarm and award once across four contenders and 96 replays', { timeout: 40_000 }, async () => {
  const room = 'actual-alarm';
  const peers = await join(room);
  const reserved = await ready(peers, 'ready');
  assert.equal(reserved.payload.prompt, null);
  assert.equal(reserved.payload.ackBy, reserved.payload.startAt - 300);
  await ack(peers, reserved, 'ack');
  const opened = await Promise.all(peers.map((peer) => peer.wait(phase('ROUND_OPEN'))));
  assert.ok(opened.every((view) => view.payload.prompt === 'fiction-a' && view.revision === opened[0].revision));
  for (let j = 0; j < 100; j++) peers[j % 4].send(tap(`race-${j % 4}`, opened[0]));
  const replies = await Promise.all(Array.from({ length: 100 }, (_, j) => peers[j % 4].wait(byId(`race-${j % 4}`), 22_000)));
  const awards = replies.filter(({ type, payload }) => type === 'TAP_RESULT' && payload.outcome === 'CORRECT');
  assert.equal(awards.length, 25);
  assert.equal(new Set(awards.map(({ requestId }) => requestId)).size, 1);
  const won = await Promise.all(peers.map((peer) => peer.wait(phase('ROUND_REVIEW'))));
  assert.ok(won.every((view) => score(view) === 1 && view.payload.slots[0].owner === won[0].payload.slots[0].owner));
  const metrics = await fixtureRequest(room, 'metrics', 200);
  assert.equal(metrics.receipts, 12);
  await Promise.all(peers.map((peer) => peer.close()));
});

test('missing ACK reschedules, duplicate wake does not advance, and disconnect discards a shown question',
  { timeout: 25_000 }, async () => {
    const room = 'interruptions';
    const peers = await join(room);
    const reserved = await ready(peers, 'ready');
    await ack(peers.slice(0, 3), reserved, 'partial-ack');
    await fixtureRequest(room, 'step?ms=2800');
    const retry = await peers[0].wait((view) => phase('COUNTDOWN')(view) && view.epoch === reserved.epoch + 1);
    assert.equal(retry.roundId, reserved.roundId);
    assert.equal(retry.payload.prompt, null);
    assert.equal((await request(peers[3], command('ROUND_ACK', 'obsolete', {}, reserved))).payload.code, 'STALE_ROUND');
    await ack(peers, retry, 'retry-ack');
    await fixtureRequest(room, 'step?ms=1100');
    const opened = await peers[0].wait(phase('ROUND_OPEN'));
    assert.equal((await request(peers[3], tap('obsolete-epoch', reserved))).payload.code, 'STALE_ROUND');
    const beforeDuplicate = await fixtureRequest(room, 'metrics', 200);
    await fixtureRequest(room, 'step?ms=0');
    const afterDuplicate = await fixtureRequest(room, 'metrics', 200);
    assert.equal(afterDuplicate.writes.snapshotRows, beforeDuplicate.writes.snapshotRows);
    await peers[3].close();
    const paused = await peers[0].wait(phase('PAUSED'));
    assert.equal(paused.payload.slots[0].missed, true);
    assert.equal(paused.payload.prompt, null);
    assert.equal((await request(peers[0], command('READY', 'before-reconnect'))).payload.code, 'NOT_READY');
    peers[3] = await connect(room, 4);
    const next = await ready(peers, 'after-reconnect', (view) => view.roundId === '2');
    assert.equal(next.epoch, retry.epoch + 1);
    assert.equal((await request(peers[1], tap('old-round', opened))).payload.code, 'STALE_ROUND');
    await ack(peers, next, 'new-ack');
    await fixtureRequest(room, 'step?ms=1100');
    const nextOpen = await peers[0].wait((view) => phase('ROUND_OPEN')(view) && view.roundId === '2');
    assert.equal(nextOpen.payload.prompt, 'fiction-b');
    assert.equal(score(nextOpen), 0);
    await Promise.all(peers.map((peer) => peer.close()));
  });

test('loopback recovery requires fresh READY from every seat after a second disconnect or live replacement',
  { timeout: 30_000 }, async () => {
    const room = 'prepare-again';
    const peers = await join(room);
    const reserved = await ready(peers, 'ready');
    await ack(peers, reserved, 'ack');
    await fixtureRequest(room, 'step?ms=3100');
    const round = await peers[0].wait(phase('ROUND_OPEN'));
    assert.equal((await request(peers[0], tap('won', round))).payload.outcome, 'CORRECT');
    await peers[3].close();
    const firstPause = await peers[1].wait((view) => phase('PAUSED')(view) && !view.payload.connectedSeats.includes(4));
    peers[3] = await connect(room, 4);
    const originalReady = await request(peers[0], command('READY', 'partial-ready'));
    assert.equal(originalReady.type, 'PLAYER_STATE');
    await peers[0].close();
    await peers[1].wait((view) => phase('PAUSED')(view) && view.revision > firstPause.revision &&
      !view.payload.connectedSeats.includes(1));
    peers[0] = await connect(room, 1);
    for (const peer of peers.slice(1)) assert.equal((await request(peer, command('READY', 'only-other-seats'))).type, 'PLAYER_STATE');
    const replay = await request(peers[0], command('READY', 'partial-ready'));
    assert.deepEqual(replay, originalReady);
    const sync = (id) => request(peers[0], command('SYNC_REQUEST', id, { lastRevision: 0 }));
    const waiting = await sync('still-paused');
    assert.equal(waiting.payload.phase, 'PAUSED');
    assert.deepEqual(waiting.payload.players.map(({ ready }) => ready), [false, true, true, true]);
    assert.equal(score(waiting), 1);

    const replaced = peers[1];
    peers[1] = await connect(room, 2);
    await replaced.wait((message) => message.payload.code === 'RECONNECT_REQUIRED');
    await replaced.close();
    const reset = await sync('after-replacement');
    assert.equal(reset.payload.phase, 'PAUSED');
    assert.deepEqual(reset.payload.players.map(({ ready }) => ready), [false, false, false, false]);
    assert.deepEqual(reset.payload.connectedSeats, [1, 2, 3, 4]);
    const next = await ready(peers, 'all-fresh', (view) => view.roundId === '2');
    assert.equal(next.epoch, round.epoch + 1);
    assert.equal(score(next), 1);
    await Promise.all(peers.map((peer) => peer.close()));
  });

test('pre-commit rollback and post-commit loss recover through SQLite across a local runtime restart',
  { timeout: 45_000 }, async () => {
    const room = 'durable-faults';
    let peers = await join(room);
    const reserved = await ready(peers, 'ready');
    await ack(peers, reserved, 'ack');
    const opened = await peers[0].wait(phase('ROUND_OPEN'));
    const submit = tap('same-request', opened);
    const beforeFault = await fixtureRequest(room, 'metrics', 200);
    await fixtureRequest(room, 'fault?when=before-commit&seat=1');
    const failed = await request(peers[0], submit);
    assert.equal(failed.payload.code, 'SERVICE_UNAVAILABLE');
    const rolledBack = await fixtureRequest(room, 'metrics', 200);
    assert.equal(rolledBack.writes.snapshotRows, beforeFault.writes.snapshotRows);
    assert.equal(rolledBack.receipts, beforeFault.receipts);
    const fresh = await request(peers[1], command('SYNC_REQUEST', 'check-rollback', { lastRevision: 0 }));
    assert.equal(score(fresh), 0);
    assert.equal(peers[1].seen(phase('ROUND_REVIEW')), false);

    await fixtureRequest(room, 'fault?when=after-commit&seat=1');
    const terminated = once(peers[0].ws, 'close', { signal: AbortSignal.timeout(8000) });
    peers[0].send(submit);
    await terminated;
    assert.equal(peers[0].seen(byId(submit.requestId)), false);
    const committed = await fixtureRequest(room, 'metrics', 200);
    assert.equal(committed.receipts, beforeFault.receipts + 1);
    await stop();
    await start();
    peers = await joinAfterRestart(room);
    const recovered = await request(peers[0], command('SYNC_REQUEST', 'recover', { lastRevision: 0 }));
    assert.equal(score(recovered), 1);
    assert.equal(recovered.payload.slots[0].owner, 1);
    const replay = await request(peers[0], submit);
    assert.equal(replay.payload.outcome, 'CORRECT');
    assert.ok(replay.revision < recovered.revision);
    assert.equal((await fixtureRequest(room, 'metrics', 200)).receipts, beforeFault.receipts + 1);
    const next = await ready(peers, 'resume', (view) => view.roundId === '2');
    assert.equal(score(next), 1);
    await Promise.all(peers.map((peer) => peer.close()));
  });

async function joinAfterRestart(room) {
  const peers = [];
  for (let seat = 1; seat <= 4; seat++) peers.push(await connect(room, seat));
  return peers;
}

test('replacement survives with an unchanged revision, and reconnect grace and room TTL clean SQLite',
  { timeout: 25_000 }, async () => {
    const room = 'retention';
    const first = await connect(room, 1);
    const initial = await first.wait(phase('LOBBY'));
    const oldMetrics = await fixtureRequest(room, 'metrics', 200);
    const replacement = await connect(room, 1);
    const revoked = await first.wait((message) => message.payload.code === 'RECONNECT_REQUIRED');
    assert.equal(revoked.matchId, undefined);
    await first.close();
    assert.equal((await replacement.wait(phase('LOBBY'))).revision, initial.revision);
    assert.equal((await fixtureRequest(room, 'metrics', 200)).writes.snapshotRows, oldMetrics.writes.snapshotRows + 1);
    const second = await connect(room, 2);
    await request(replacement, command('READY', 'reusable'));
    await replacement.close();
    await second.wait((view) => phase('LOBBY')(view) && !view.payload.connectedSeats.includes(1));
    await fixtureRequest(room, 'step?ms=20001');
    const released = await second.wait((view) => phase('LOBBY')(view) && !view.payload.players.some(({ seat }) => seat === 1));
    const newMember = await connect(room, 1);
    assert.equal((await request(newMember, command('READY', 'reusable'))).type, 'PLAYER_STATE');
    assert.equal(released.payload.players[0].ready, false);
    assert.equal((await fixtureRequest(room, 'metrics', 200)).receipts, 2);
    await fixtureRequest(room, 'step?ms=879999');
    const closed = await second.wait(phase('CLOSED'));
    assert.equal(closed.payload.nextDeadlineAt, null);
    const cleaned = await fixtureRequest(room, 'metrics', 200);
    assert.equal(cleaned.receipts, 0);
    assert.equal(cleaned.stateBytes, 0);
    assert.equal(cleaned.deckBytes, 0);
    assert.equal(cleaned.alarm, null);

    const inPlay = await join('grace-ended');
    await ready(inPlay, 'ready');
    await inPlay[3].close();
    await inPlay[0].wait(phase('PAUSED'));
    await fixtureRequest('grace-ended', 'step?ms=20000');
    await inPlay[0].wait(phase('CLOSED'));
    assert.equal((await fixtureRequest('grace-ended', 'metrics', 200)).stateBytes, 0);
  });

test('wide-board replay flood caps storage, avoids rewriting snapshots and cleans every receipt',
  { timeout: 110_000 }, async (t) => {
    const room = 'storage-budget';
    const peers = await join(room, true);
    const lobby = await request(peers[0], command('SYNC_REQUEST', 'wide-board', { lastRevision: 0 }));
    await Promise.all(peers.slice(0, 3).map((peer) => request(peer, command('READY', 'ready'))));
    const baseline = await fixtureRequest(room, 'metrics', 200);
    const badTap = (index) => tap(`r${String(index).padStart(127, '0')}`, { ...lobby, epoch: 1, roundId: 'u'.repeat(128) },
      lobby.payload.slots[0].id);
    for (const peer of peers) for (let i = 0; i < 499; i++) peer.send(badTap(i));
    const final = await Promise.all(peers.map((peer) => peer.wait(byId(badTap(498).requestId), 95_000)));
    assert.ok(final.every(({ payload }) => payload.code === 'RATE_LIMIT'));
    const flooded = await fixtureRequest(room, 'metrics', 200);
    assert.equal(flooded.receipts, LOCAL_RECEIPTS_PER_SEAT * 4);
    assert.equal(flooded.writes.snapshotRows, baseline.writes.snapshotRows);
    assert.equal(flooded.writes.snapshotBytes, baseline.writes.snapshotBytes);
    assert.equal(flooded.writes.deckRows, 1);
    assert.equal(flooded.writes.receiptRows - baseline.writes.receiptRows, LOCAL_RECEIPTS_PER_SEAT * 4 - 3);
    assert.equal((await request(peers[0], badTap(0))).payload.code, 'STALE_ROUND');
    assert.ok(flooded.stateBytes + flooded.deckBytes + flooded.receiptBytes < 260_000);
    t.diagnostic(`wide-board SQLite: ${JSON.stringify(flooded)}`);

    // Reproduce the accepted M2-A storage mode with the same wide-board dimensions and 4 × 499 requests.
    const fixture = { roomId: room, datasetVersion: 'fiction-v1', matchId: lobby.matchId, createdAt: 1_800_000_000_000, capacity: 4,
      order: lobby.payload.slots.map(({ id }) => id),
      cards: lobby.payload.slots.map(({ id, label }) => ({ id, label, prompt: 'q'.repeat(1022) })) };
    let state = createRoomState(fixture);
    for (let seat = 1; seat <= 4; seat++) {
      const bound = bindSeat(state, seat, fixture.createdAt);
      state = handleMessage(bound.state, bound.connection, JSON.stringify(command('READY', 'ready')), fixture.createdAt).state;
    }
    for (let seat = 1; seat <= 4; seat++) for (let i = 0; i < 499; i++) {
      state = handleMessage(state, { roomId: room, seat, generation: 1 }, JSON.stringify(badTap(i)), fixture.createdAt + 3000).state;
    }
    const oldBytes = Buffer.byteLength(encodeRoomState(state));
    assert.ok(oldBytes >= 1_900_000 && oldBytes <= 2_100_000);
    t.diagnostic(`M2-A compatible inline JSON: ${oldBytes} bytes`);

    // Expire from the current offset; the absolute deadline cannot move on any retry.
    await fixtureRequest(room, 'step?ms=900000');
    const cleaned = await fixtureRequest(room, 'metrics', 200);
    assert.equal(cleaned.receipts, 0);
    assert.equal(cleaned.stateBytes, 0);
    assert.equal(cleaned.deckBytes, 0);
    assert.equal(cleaned.alarm, null);
    const total = cleaned.writes.deckRows + cleaned.writes.snapshotRows + cleaned.writes.receiptRows +
      cleaned.writes.cleanupRows + cleaned.alarmWrites;
    assert.ok(total < 1000, JSON.stringify(cleaned));
    t.diagnostic(`wide-board cleanup: ${JSON.stringify(cleaned)}; tracked row/alarm writes: ${total}`);
  });
