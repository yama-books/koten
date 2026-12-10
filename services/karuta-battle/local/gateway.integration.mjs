import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { unstable_startWorker } from 'wrangler';
import WebSocket from 'ws';

const id = () => randomBytes(16).toString('hex');
const proof = () => randomBytes(32).toString('hex');
const version = { protocolVersion: 1, datasetVersion: 'fiction-v1' };
const createBody = (capacity = 4) => ({ ...version, createRequestId: id(), requestProof: proof(), settings: { capacity } });
const joinBody = (locator) => ({ ...version, joinRequestId: id(), requestProof: proof(), ...locator });
const credentials = ({ roomId, resumeSecret }) => ({ roomId, resumeSecret });

async function runtime(t, fixture = false) {
  const path = fixture ? './wrangler.admission-test.jsonc' : '../wrangler.gateway.jsonc';
  const config = fileURLToPath(new URL(path, import.meta.url));
  const parent = tmpdir();
  const root = await mkdtemp(join(parent, 'karuta-gateway-'));
  const sockets = new Set();
  let worker;
  let origin;
  const stop = async () => {
    for (const ws of sockets) ws.terminate();
    if (worker) await worker.dispose();
    worker = undefined;
  };
  t.after(async () => {
    await stop();
    assert.equal(dirname(root).toLowerCase(), parent.toLowerCase());
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  async function start() {
    worker = await unstable_startWorker({ config, dev: { server: { hostname: '127.0.0.1', port: 0 },
      remote: false, persist: root, inspector: false, watch: false } });
    await worker.ready;
    const url = await worker.url;
    assert.equal(url.hostname, '127.0.0.1');
    origin = url.origin;
  }
  await start();

  async function http(path, body, options = {}) {
    const result = await fetch(origin + path, { method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', ...options.headers },
      body: JSON.stringify(body), ...Object.fromEntries(Object.entries(options).filter(([key]) => key !== 'headers')) });
    const text = await result.text();
    return { status: result.status, data: text ? JSON.parse(text) : null, headers: result.headers };
  }

  function open(ticket, { path = '/v1/ws', originHeader = origin, headers, expected = 101 } = {}) {
    const target = new URL(path, origin);
    target.protocol = 'ws:';
    const ws = new WebSocket(target, ['karuta-v1', `ticket.${ticket}`], { origin: originHeader, headers, handshakeTimeout: 8_000 });
    sockets.add(ws);
    ws.once('close', () => sockets.delete(ws));
    return new Promise((resolve, reject) => {
      const log = [];
      ws.on('message', (buffer) => log.push(JSON.parse(buffer.toString())));
      ws.once('open', () => {
        if (expected !== 101) return reject(new Error('Unexpected WebSocket upgrade'));
        assert.equal(ws.protocol, 'karuta-v1');
        resolve({ ws, log, send: (type, payload = {}) => ws.send(JSON.stringify({ v: 1, type, requestId: id(), payload })) });
      });
      ws.once('unexpected-response', (_request, response) => {
        response.resume();
        ws.terminate();
        if (response.statusCode === expected) resolve(null);
        else reject(new Error(`WebSocket status ${response.statusCode}; expected ${expected}`));
      });
      ws.on('error', reject);
    });
  }

  return { http, open, restart: async () => { await stop(); await start(); }, origin: () => origin,
    control: async (name, value, expected = 204) => {
      const result = await http(`/test/${name}`, { value });
      assert.equal(result.status, expected);
      return result.data;
    } };
}

async function checked(http, path, input, status = 200) {
  const result = await http(path, input);
  assert.equal(result.status, status, JSON.stringify(result.data?.code ?? result.data?.status));
  return result.data;
}

async function waitForClose(peer, expected) {
  const ws = peer.ws;
  assert.notEqual(ws.readyState, WebSocket.CLOSED, 'Attach close verification before closing');
  const closed = once(ws, 'close', { signal: AbortSignal.timeout(8000) });
  const end = Date.now() + 4000;
  while (ws.readyState === WebSocket.OPEN && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.notEqual(ws.readyState, WebSocket.OPEN, 'The server did not start the close handshake');
  // Wrangler's forwarding can leave the TCP connection open after receiving the Close frame.
  if (ws.readyState === WebSocket.CLOSING) ws.terminate();
  assert.equal((await closed)[0], expected);
}

async function waitFor(peer, predicate, timeout = 8_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const found = peer.log.find(predicate);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail('Expected WebSocket message did not arrive');
}

test('normal Gateway authorizes four real sockets, pins room and generation, and seals fixture paths', { timeout: 60_000 }, async (t) => {
  const { http, open, origin } = await runtime(t);
  const body = createBody();
  const attempts = await Promise.all(Array.from({ length: 3 }, () => checked(http, '/v1/rooms', body)));
  const host = attempts[0];
  assert.deepEqual(attempts, [host, host, host]);
  await checked(http, '/v1/rooms', { ...body, requestProof: proof() }, 409);

  assert.equal((await http('/v1/rooms', createBody(), { headers: { Origin: 'https://invalid.example' } })).status, 403);
  assert.equal((await http('/v1/rooms', createBody(), { headers: { Origin: '' } })).status, 403);
  assert.equal((await http('/v1/rooms', createBody(), { headers: { Origin: 'http://127.0.0.1:8077' } }))
    .headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:8077');
  assert.equal((await http('/v1/rooms', { ...createBody(), datasetVersion: 'wrong' })).data.code, 'VERSION_MISMATCH');
  assert.equal((await http('/v1/rooms', { ...createBody(), displayName: 'x'.repeat(3000) })).status, 413);
  const chunks = new ReadableStream({
    start(controller) {
      for (let i = 0; i < 3; i++) controller.enqueue(new Uint8Array(1024));
      controller.close();
    },
  });
  assert.equal((await http('/v1/rooms', null, { body: chunks, duplex: 'half' })).status, 413);

  for (const path of ['/test/time', '/test/mode', '/test/contains', '/v1/admin', '/upgrade', '/connect',
    ...['connect', 'metrics', 'step', 'fault'].map((action) => `/local/rooms/${host.roomId}/${action}`)]) {
    await checked(http, path, { value: 900000 }, 404);
  }
  await checked(http, '/v1/rooms', { ...createBody(), seat: 4, now: 0, fault: 'before-commit' }, 400);
  await checked(http, '/v1/resume', { ...credentials(host), seat: 4 }, 400);
  await open(host.ticket, { originHeader: 'https://invalid.example', expected: 403 });
  await open(host.ticket, { path: '/v1/ws?seat=4&ms=900000&when=after-commit', expected: 404 });
  await open(host.ticket, { path: `/local/rooms/${host.roomId}/connect?seat=4`, expected: 404 });
  await open(proof(), { expected: 403 });
  const grants = await Promise.all(Array.from({ length: 5 }, () => http('/v1/join', joinBody({ invitation: host.invitation }))));
  assert.deepEqual(grants.map(({ status }) => status).sort(), [200, 200, 200, 409, 409]);
  const guests = grants.filter(({ status }) => status === 200).map(({ data }) => data);
  assert.deepEqual(guests.map(({ seat }) => seat).sort(), [2, 3, 4]);
  const hostPeer = await open(host.ticket, { headers: { 'X-Seat': '4', 'X-Created': '0', 'X-Member': id() } });
  await waitFor(hostPeer, ({ payload }) => JSON.stringify(payload.connectedSeats) === '[1]');
  await open(host.ticket, { expected: 403 });
  const peers = await Promise.all(guests.map(({ ticket }) => open(ticket)));
  const full = await waitFor(hostPeer, ({ payload }) => payload.connectedSeats?.length === 4);
  assert.equal(full.payload.phase, 'LOBBY');
  assert.equal(full.payload.expiresAt, host.expiresAt);

  const other = await checked(http, '/v1/rooms', createBody(2));
  await checked(http, '/v1/resume', { roomId: other.roomId, resumeSecret: host.resumeSecret }, 403);
  await checked(http, '/v1/join', joinBody({ invitation: proof() }), 404);
  const generationClose = waitForClose(hostPeer, 4001);
  const second = await checked(http, '/v1/resume', credentials(host));
  const replacement = await open(second.ticket);
  try {
    await waitFor(hostPeer, ({ payload }) => payload.code === 'RECONNECT_REQUIRED', 4000);
  } catch {
    throw new Error(`Old socket did not receive the replacement notice (state ${hostPeer.ws.readyState})`);
  }
  await generationClose;

  replacement.send('SYNC_REQUEST', { lastRevision: 0, seat: 4, now: 0 });
  await waitFor(replacement, ({ payload }) => payload.code === 'INVALID_MESSAGE');
  for (let i = 0; i < 16; i++) replacement.send('SYNC_REQUEST', { lastRevision: 0 });
  await waitFor(replacement, ({ payload }) => payload.code === 'RATE_LIMIT');
  peers[0].ws.send('x'.repeat(2049));
  await waitFor(peers[0], ({ payload }) => payload.code === 'MESSAGE_TOO_LARGE');
  assert.equal(new URL(origin()).hostname, '127.0.0.1');
});

test('short codes require host approval and make misses and unapproved joins indistinguishable', { timeout: 60_000 }, async (t) => {
  const { http, open } = await runtime(t);
  const host = await checked(http, '/v1/rooms', createBody(3));
  const guest = await checked(http, '/v1/join', joinBody({ invitation: host.invitation }));
  const candidate = joinBody({ code: host.code });
  const wrong = String((Number(host.code) + 1) % 1_000_000).padStart(6, '0');
  const fake = await checked(http, '/v1/join', joinBody({ code: wrong }), 202);
  assert.deepEqual(await checked(http, '/v1/join', candidate, 202), fake);
  assert.deepEqual(await checked(http, '/v1/join', candidate, 202), fake);
  const { pending: [item] } = await checked(http, '/v1/pending', credentials(host));
  assert.equal(typeof item.id, 'string');
  const approve = { ...credentials(host), pendingId: item.id };
  await checked(http, '/v1/approve', { ...approve, resumeSecret: guest.resumeSecret }, 403);
  await checked(http, '/v1/approve', approve);
  await checked(http, '/v1/approve', approve);
  assert.deepEqual(await checked(http, '/v1/join', { ...candidate, requestProof: proof() }, 202), fake);
  const accepted = await checked(http, '/v1/join', candidate);
  assert.equal(accepted.seat, 3);
  assert.deepEqual(await checked(http, '/v1/join', candidate), accepted);
  assert.deepEqual(await checked(http, '/v1/join', joinBody({ code: host.code }), 202), fake);
  const h = await open(host.ticket);
  const g = await open(guest.ticket);
  const a = await open(accepted.ticket);
  for (const peer of [h, g, a]) peer.send('READY');
  await waitFor(h, ({ payload }) => payload.phase === 'COUNTDOWN');
  await checked(http, '/v1/join', joinBody({ invitation: host.invitation }), 404);
  assert.deepEqual(await checked(http, '/v1/join', joinBody({ code: host.code }), 202), fake);
});

test('short codes exhaust and refill the join bucket on the controlled clock', { timeout: 60_000 }, async (t) => {
  const { http, control } = await runtime(t, true);
  const start = Date.now();
  await control('time', start);
  // The disposable database has no rooms, and no earlier request has used this code.
  const guess = (status) => checked(http, '/v1/join', joinBody({ code: '000000' }), status);
  const pending = { status: 'PENDING_APPROVAL' };
  const limited = { code: 'RATE_LIMIT' };
  for (let i = 0; i < 12; i++) {
    assert.deepEqual(await guess(202), pending);
  }
  assert.deepEqual(await guess(429), limited);

  await control('time', start + 499);
  assert.deepEqual(await guess(429), limited);
  await control('time', start + 500);
  assert.deepEqual(await guess(202), pending);
  assert.deepEqual(await guess(429), limited);
});

test('SQLite reserves the final room and seats atomically, collects TTL, and enforces UTC daily budget', { timeout: 90_000 }, async (t) => {
  const { http, control } = await runtime(t, true);
  const day = Math.floor(Date.now() / 86_400_000) + 1;
  let now = day * 86_400_000 - 60_000;
  await control('time', now);
  const allocate = () => http('/v1/rooms', createBody());
  const first = await Promise.all(Array.from({ length: 11 }, allocate));
  assert.equal(first.filter(({ status }) => status === 200).length, 10);
  assert.equal(first.find(({ status }) => status === 503).data.code, 'SERVICE_BUSY');
  const host = first.find(({ status }) => status === 200).data;
  assert.equal(host.expiresAt, now + 900_000);
  now += 900_000;
  await control('time', now);
  await checked(http, '/v1/resume', credentials(host), 403);
  for (let i = 0; i < 3; i++) {
    const batch = await Promise.all(Array.from({ length: 10 }, allocate));
    assert.equal(batch.filter(({ status }) => status === 200).length, 10);
    now += 900_000;
    await control('time', now);
  }
  const blocked = await allocate();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data.code, 'DAILY_LIMIT');
  await control('time', (day + 1) * 86_400_000);
  const small = await Promise.all(Array.from({ length: 11 }, () => http('/v1/rooms', createBody(2))));
  assert.equal(small.filter(({ status }) => status === 200).length, 10);
  assert.equal(small.find(({ status }) => status === 503).data.code, 'SERVICE_BUSY');
});

test('one-time ticket expiry, short-code pending expiry, and drain versus emergency', { timeout: 60_000 }, async (t) => {
  const { http, open, control } = await runtime(t, true);
  const start = Date.now();
  await control('time', start);
  const request = createBody(2);
  const host = await checked(http, '/v1/rooms', request);
  const candidate = joinBody({ code: host.code });
  await checked(http, '/v1/join', candidate, 202);
  for (const raw of [request.createRequestId, request.requestProof, host.invitation, host.resumeSecret, host.ticket, candidate.requestProof]) {
    assert.equal(await control('contains', raw, 200), false);
  }
  const peer = await open(host.ticket);
  await control('mode', 'drain');
  assert.equal((await http('/v1/rooms', createBody())).data.code, 'SERVICE_UNAVAILABLE');
  assert.equal((await checked(http, '/v1/rooms', request)).roomId, host.roomId);
  const guest = await checked(http, '/v1/join', joinBody({ invitation: host.invitation }));
  const at = host.expiresAt - 900_000;
  await control('time', at + 16_000);
  await open(guest.ticket, { expected: 403 });
  const renewed = await checked(http, '/v1/resume', credentials(guest));
  const second = await open(renewed.ticket);
  await control('time', at + 31_000);
  assert.deepEqual(await checked(http, '/v1/pending', credentials(host)), { pending: [] });
  const close = Promise.all([waitForClose(peer, 1000), waitForClose(second, 1000)]);
  await control('mode', 'emergency');
  await close;
  assert.equal((await http('/v1/resume', credentials(host))).data.code, 'SERVICE_UNAVAILABLE');
  await control('mode', 'open');
  await checked(http, '/v1/resume', credentials(host), 403);
  assert.notEqual((await checked(http, '/v1/rooms', createBody())).roomId, host.roomId);
});


test('Admission survives a SQLite restart and Wrangler request logs omit live capabilities', { timeout: 75_000 }, async (t) => {
  const logs = [];
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    t.mock.method(stream, 'write', (chunk, ...args) => {
      if (String(chunk).includes('[wrangler:')) logs.push(String(chunk));
      return write(chunk, ...args);
    });
  }
  const { http, open, restart } = await runtime(t);
  const Origin = 'http://127.0.0.1:8077';
  const post = (path, body) => http(path, body, { headers: { Origin } });
  const body = createBody(2);
  const host = await checked(post, '/v1/rooms', body);
  const peer = await open(host.ticket, { originHeader: Origin });
  await waitFor(peer, ({ payload }) => payload.connectedSeats?.length === 1);
  await restart();
  assert.equal((await checked(post, '/v1/rooms', body)).ticket, undefined);
  await open(host.ticket, { originHeader: Origin, expected: 403 });
  const grant = await checked(post, '/v1/resume', credentials(host));
  await open(grant.ticket, { originHeader: Origin });
  assert.equal(grant.roomId, host.roomId);
  assert.equal(grant.seat, host.seat);
  assert.equal(grant.expiresAt, host.expiresAt);
  const output = logs.join('');
  assert.ok(output.includes('GET /v1/ws') && output.includes('POST /v1/rooms'), 'Expected Wrangler request logs');
  for (const raw of [body.createRequestId, body.requestProof, host.invitation, host.resumeSecret, host.ticket, grant.ticket]) {
    assert.equal(output.includes(raw), false, 'Recorded Wrangler logs exposed a capability');
  }
});
