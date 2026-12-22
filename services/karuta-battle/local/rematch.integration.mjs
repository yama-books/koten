import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import WebSocket from 'ws';
import { LOCAL_RECEIPTS_PER_SEAT } from '../room-store.mjs';
import { command, isSnapshot, startLocal } from './m2d-runtime.mjs';

const id = () => randomBytes(16).toString('hex');
const grant = (fields) => ({ protocolVersion: 1, datasetVersion: 'fiction-v1',
  requestProof: randomBytes(32).toString('hex'), ...fields });

async function connect(origin, ticket, sockets) {
  const ws = new WebSocket(origin.replace(/^http/, 'ws') + '/v1/ws', ['karuta-v1', 'ticket.' + ticket],
    { origin, handshakeTimeout: 15_000 });
  sockets.add(ws);
  ws.once('close', () => sockets.delete(ws));
  const frames = [];
  ws.on('error', () => {});
  ws.on('message', (data) => frames.push(JSON.parse(data.toString())));
  await once(ws, 'open', { signal: AbortSignal.timeout(15_000) });
  assert.equal(ws.protocol, 'karuta-v1');
  async function wait(predicate, from = 0) {
    for (let i = 0; i < 800; i++) {
      const found = frames.find((frame, index) => index >= from && predicate(frame));
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail('Expected WebSocket frame did not arrive');
  }
  return {
    ws, wait,
    request(message) {
      const from = frames.length;
      ws.send(JSON.stringify(message));
      return wait((m) => m.requestId === message.requestId, from);
    },
  };
}

async function views(peers, phase, matchId, roundId, epoch) {
  return Promise.all(peers.map((peer) => peer.wait((m) => isSnapshot(phase)(m) && m.matchId === matchId &&
    (roundId === undefined || m.roundId === roundId) && (epoch === undefined || m.epoch === epoch))));
}

const score = ({ payload }) => payload.players.reduce((sum, p) => sum + p.score, 0);

async function play(peers, advance, initial, beforeFirstTap = async () => {}) {
  const { matchId, epoch } = initial;
  const order = [];
  let originalWinner;
  for (let round = 1; round <= 20; round++) {
    const roundId = String(round);
    const [countdown] = await views(peers, 'COUNTDOWN', matchId, roundId, epoch);
    assert.equal(countdown.payload.prompt, null);
    const acks = await Promise.all(peers.map((p) => p.request(command('ROUND_ACK', id(), {}, countdown))));
    assert.ok(acks.every(({ type }) => type === 'PHASE'));
    await advance(countdown.payload.startAt);
    const [opened] = await views(peers, 'ROUND_OPEN', matchId, roundId, epoch);
    await advance(opened.payload.deadlineAt - 1);
    const poemId = opened.payload.prompt.replace(/^fiction-/, '');
    order.push(poemId);
    if (round === 1) await beforeFirstTap(opened);
    const taps = peers.map(() => command('TAP', id(), { poemId }, opened));
    const replies = await Promise.all(peers.map((p, i) => p.request(taps[i])));
    const winners = replies.flatMap((reply, i) => reply.payload.outcome === 'CORRECT' ? [i] : []);
    assert.equal(winners.length, 1);
    if (round === 1) originalWinner = { index: winners[0], tap: taps[winners[0]], reply: replies[winners[0]] };
    const settled = await views(peers, 'ROUND_REVIEW', matchId, roundId, epoch);
    assert.ok(settled.every((m) => score(m) === round && m.payload.slots.find(({ id }) => id === poemId).owner !== null));
    assert.ok(settled.every((m) => JSON.stringify(m.payload.slots) === JSON.stringify(settled[0].payload.slots)));
    await advance(settled[0].payload.nextDeadlineAt);
  }
  const results = await views(peers, 'RESULTS', matchId);
  assert.ok(results.every((m) => score(m) === 20));
  assert.equal(new Set(order).size, 20);
  return { results: results[0], order, originalWinner };
}

test('one Gateway lease and the same four seats play two 20-card matches and close at their original TTL',
  { timeout: 200_000 }, async (t) => {
    const sockets = new Set();
    const origin = await startLocal(t, new URL('./wrangler.rematch-test.jsonc', import.meta.url));
    try {
      async function post(route, body, status = 200) {
        const r = await fetch(origin + route, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
        assert.equal(r.status, status);
        return status === 204 ? undefined : r.json();
      }
      const host = await post('/v1/rooms', grant({ createRequestId: id(), settings: { capacity: 4 } }));
      const roomPath = '/test/rooms/' + host.roomId;
      const advance = (target) => post(roomPath + '/advance', target, 204);
      const metrics = async () => {
        const r = await fetch(origin + roomPath + '/metrics', { signal: AbortSignal.timeout(15_000) });
        assert.equal(r.status, 200);
        return r.json();
      };
      const join = () => grant({ joinRequestId: id(), invitation: host.invitation });
      const members = [host, ...await Promise.all(Array.from({ length: 3 }, () => post('/v1/join', join())))];
      const peers = await Promise.all(members.map(({ ticket }) => connect(origin, ticket, sockets)));
      const lobby = await peers[0].wait((m) => isSnapshot('LOBBY')(m) && m.payload.connectedSeats.length === 4);
      const initial = await metrics();
      assert.equal(initial.lease.id, host.roomId);
      assert.equal(initial.lease.expires_at, host.expiresAt);
      assert.deepEqual(members.map(({ seat }) => seat).sort(), [1, 2, 3, 4]);

      // Fill most of the original lease without sleeping, so final cleanup is the hard TTL.
      await advance(lobby.serverNow + 179_900);
      await Promise.all(peers.map((p) => p.request(command('READY', id()))));
      const [startOne] = await views(peers, 'COUNTDOWN', lobby.matchId, '1', 1);
      const first = await play(peers, advance, startOne);
      const afterOne = await metrics();
      assert.equal(afterOne.receipts, 4 * (1 + 2 * 20));
      assert.deepEqual(afterOne.order, first.order);

      await advance(first.results.serverNow + 119_900);
      const vote = (matchId) => ({ ...command('REMATCH_READY', id()), matchId });
      const votes = peers.map(() => vote(first.results.matchId));
      for (let i = 0; i < 3; i++) assert.equal((await peers[i].request(votes[i])).type, 'PLAYER_STATE');
      assert.equal((await peers[0].request(votes[0])).type, 'PLAYER_STATE');
      const partial = await peers[0].wait((m) => isSnapshot('RESULTS')(m) && m.payload.rematchReadySeats.length === 3);
      assert.equal(partial.matchId, first.results.matchId);
      assert.equal(score(partial), 20);

      const last = await peers[3].request(votes[3]);
      assert.notEqual(last.matchId, first.results.matchId);
      assert.deepEqual(await peers[3].request(votes[3]), last);
      const [startTwo] = await views(peers, 'COUNTDOWN', last.matchId, '1', 1);
      assert.equal(startTwo.payload.expiresAt, host.expiresAt);
      assert.ok(startTwo.payload.players.every(({ ready, score }) => !ready && score === 0));
      assert.ok(startTwo.payload.slots.every(({ owner, missed }) => owner === null && !missed));
      assert.equal((await post('/v1/join', join(), 404)).code, 'ROOM_NOT_FOUND_OR_INVALID_INVITE');
      const afterSwitch = await metrics();
      assert.deepEqual(afterSwitch.lease, initial.lease);
      assert.deepEqual(afterSwitch.daily, initial.daily);
      assert.equal(afterSwitch.matchId, last.matchId);

      peers[3].ws.terminate();
      await peers[0].wait((m) => isSnapshot('PAUSED')(m) && m.matchId === last.matchId);
      const { roomId, resumeSecret, seat } = members[3];
      const renewed = await post('/v1/resume', { roomId, resumeSecret });
      assert.equal(renewed.seat, seat);
      assert.equal(renewed.expiresAt, host.expiresAt);
      peers[3] = await connect(origin, renewed.ticket, sockets);
      const restored = await peers[3].wait((m) => isSnapshot('PAUSED')(m) && m.matchId === last.matchId);
      assert.equal(score(restored), 0);
      await Promise.all(peers.map((p) => p.request(command('READY', id()))));
      const [resumed] = await views(peers, 'COUNTDOWN', last.matchId, '1', 2);
      const second = await play(peers, advance, resumed, async () => {
        const { index, tap, reply } = first.originalWinner;
        assert.deepEqual(await peers[index].request(tap), reply);
        const stale = await peers[index].request({ ...tap, requestId: id() });
        assert.equal(stale.payload.code, 'STALE_ROUND');
        const synced = await peers[index].request(command('SYNC_REQUEST', id(), { lastRevision: 0 }));
        assert.equal(score(synced), 0);
      });
      assert.notDeepEqual(second.order, first.order);
      const afterTwo = await metrics();
      assert.deepEqual(afterTwo.order, second.order);
      assert.equal(afterTwo.matchId, last.matchId);
      assert.deepEqual(afterTwo.lease, initial.lease);
      assert.deepEqual(afterTwo.daily, initial.daily);
      assert.ok(afterTwo.perSeat.every(({ count }) => count < LOCAL_RECEIPTS_PER_SEAT));
      for (const peer of peers) {
        // Little of the original lease is left by now, so the room refuses a third match.
        assert.equal((await peer.request(vote(second.results.matchId))).payload.code, 'NOT_ENOUGH_TIME');
      }

      await advance(host.expiresAt);
      const closed = await views(peers, 'CLOSED', last.matchId);
      assert.ok(closed.every((m) => m.serverNow === host.expiresAt));
      const cleaned = await metrics();
      assert.equal(cleaned.stateBytes + cleaned.deckBytes + cleaned.receipts, 0);
      assert.equal(cleaned.alarm, null);
      assert.equal((await post('/v1/resume', { roomId, resumeSecret }, 403)).code, 'RECONNECT_REQUIRED');
      t.diagnostic(JSON.stringify({
        matches: 2, cardsPerMatch: 20, seats: 4, capPerSeat: LOCAL_RECEIPTS_PER_SEAT,
        receiptsAfterOne: afterOne.receipts, receiptsAfterTwo: afterTwo.receipts, perSeat: afterTwo.perSeat,
        receiptsIncludingLimitRejections: cleaned.writes.receiptRows, receiptBytesAfterTwo: afterTwo.receiptBytes,
        deckRows: afterTwo.writes.deckRows, cleanedAtOriginalExpiry: true,
      }));
    } finally {
      for (const ws of sockets) ws.terminate();
    }
  });
