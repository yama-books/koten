import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { command, distribution, startLocal } from './m2d-runtime.mjs';

const hex = (size) => randomBytes(size).toString('hex');
const create = (body) => ({ protocolVersion: 1, datasetVersion: 'fiction-v1', requestProof: hex(32), ...body });
const id = () => hex(16);
const total = (frame) => frame.message.payload.players.reduce((sum, player) => sum + player.score, 0);

async function client(browser, origin, external) {
  const context = await browser.newContext();
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      external.push(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  await context.addInitScript(() => {
    const frames = [];
    let ws;
    window.karuta = {
      frames,
      open(ticket) {
        ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/v1/ws', ['karuta-v1', 'ticket.' + ticket]);
        ws.addEventListener('message', ({ data }) => {
          frames.push({ at: performance.timeOrigin + performance.now(), message: JSON.parse(data) });
        });
        return new Promise((resolve, reject) => {
          ws.addEventListener('open', () => resolve(ws.protocol), { once: true });
          ws.addEventListener('error', () => reject(new Error('Gateway WebSocket failed')), { once: true });
        });
      },
      send(message) {
        const mono = performance.now();
        if (message.type === 'CLOCK_PING') message.payload.clientStamp = mono;
        ws.send(JSON.stringify(message));
        return { mono, at: performance.timeOrigin + mono };
      },
    };
  });
  const page = await context.newPage();
  const wsErrors = [];
  const devtools = await context.newCDPSession(page);
  devtools.on('Network.webSocketFrameError', ({ errorMessage }) => wsErrors.push(errorMessage));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('WebSocket')) wsErrors.push(message.text());
  });
  await devtools.send('Network.enable');
  // A real loopback navigation gives Chromium the correct network address space.
  // The 404 body is sufficient as a script host; the Gateway needs no test-page route.
  assert.equal((await page.goto(origin + '/m2d-browser')).status(), 404);
  return {
    page,
    async post(path, input, status = 200) {
      const result = await page.evaluate(async ({ path, input }) => {
        const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input) });
        return { status: response.status, body: await response.json() };
      }, { path, input });
      assert.equal(result.status, status, result.body.code);
      return result.body;
    },
    async open(ticket) {
      try {
        assert.equal(await page.evaluate((value) => window.karuta.open(value), ticket), 'karuta-v1');
      } catch (cause) {
        throw new Error(`Chromium upgrade failed: ${wsErrors.join('; ')}`, { cause });
      }
    },
    send: (message) => page.evaluate((value) => window.karuta.send(value), message),
    async wait(select) {
      const handle = await page.waitForFunction((criteria) => window.karuta.frames.find(({ message }) =>
        Object.entries(criteria).every(([key, value]) => {
          if (key === 'connectedSeatCount') return message.payload.connectedSeats?.length === value;
          return (key in message ? message[key] : message.payload[key]) === value;
        })),
      select, { polling: 25, timeout: 12_000 });
      try { return await handle.jsonValue(); } finally { await handle.dispose(); }
    },
  };
}

async function receive(clients, criteria) {
  return Promise.all(clients.map((peer) => peer.wait({ type: 'SNAPSHOT', ...criteria })));
}

async function request(peer, type, payload, round) {
  const message = command(type, id(), payload, round);
  const sent = await peer.send(message);
  return { reply: await peer.wait({ requestId: message.requestId }), sent };
}

test('four Chromium contexts use the normal Gateway, race once, reload and recover their seat', { timeout: 130_000 }, async (t) => {
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  t.after(() => browser.close());
  const origin = await startLocal(t, new URL('../wrangler.gateway.jsonc', import.meta.url));
  const external = [];
  const peers = await Promise.all(Array.from({ length: 4 }, () => client(browser, origin, external)));
  const host = await peers[0].post('/v1/rooms', create({ createRequestId: id(), settings: { capacity: 4 } }));
  const join = () => create({ joinRequestId: id(), invitation: host.invitation });
  const granted = [host, ...await Promise.all(peers.slice(1).map((peer) => peer.post('/v1/join', join())))];
  assert.deepEqual(granted.map(({ seat }) => seat).sort(), [1, 2, 3, 4]);
  assert.equal((await peers[0].post('/v1/join', join(), 409)).code, 'ROOM_FULL');

  const lobby = await Promise.all(peers.map(async (peer, index) => {
    const { roomId, resumeSecret, ticket, seat } = granted[index];
    await peer.page.evaluate((value) => sessionStorage.setItem('m2d-seat', JSON.stringify(value)), { roomId, resumeSecret, seat });
    await peer.open(ticket);
    return peer.wait({ type: 'SNAPSHOT', phase: 'LOBBY', connectedSeatCount: 4 });
  }));
  assert.ok(lobby.every(({ message }) => message.payload.connectedSeats.length === 4));
  const clockRtt = (await Promise.all(peers.map(async (peer) => {
    const samples = [];
    for (let seq = 0; seq < 5; seq++) {
      const { reply, sent } = await request(peer, 'CLOCK_PING', { seq, clientStamp: 0 });
      assert.equal(reply.message.type, 'CLOCK_PONG');
      const { clientStamp, serverReceiveAt, serverSendAt } = reply.message.payload;
      assert.equal(clientStamp, sent.mono);
      samples.push(Math.max(0, reply.at - sent.at - (serverSendAt - serverReceiveAt)));
    }
    return samples;
  }))).flat();

  await Promise.all(peers.map((peer) => peer.send(command('READY', id()))));
  const reserved = await receive(peers, { phase: 'COUNTDOWN' });
  await Promise.all(peers.map(async (peer, index) => {
    const { reply } = await request(peer, 'ROUND_ACK', {}, reserved[index].message);
    assert.equal(reply.message.type, 'PHASE');
  }));
  const opened = await receive(peers, { phase: 'ROUND_OPEN', roundId: reserved[0].message.roundId });
  assert.ok(opened.every(({ message }) => message.payload.prompt === 'fiction-a'));
  const taps = await Promise.all(peers.map((peer, i) => request(peer, 'TAP', { poemId: 'a' }, opened[i].message)));
  assert.equal(taps.filter(({ reply }) => reply.message.payload.outcome === 'CORRECT').length, 1);
  const settled = await receive(peers, { phase: 'ROUND_REVIEW', roundId: opened[0].message.roundId });
  assert.ok(settled.every((frame) => total(frame) === 1 &&
    frame.message.payload.slots[0].owner === settled[0].message.payload.slots[0].owner));

  const lost = peers.at(-1);
  const reloadAt = performance.now();
  await lost.page.reload();
  await receive(peers.slice(0, 3), { phase: 'PAUSED' });
  const { roomId, resumeSecret, seat } = await lost.page.evaluate(() => JSON.parse(sessionStorage.getItem('m2d-seat')));
  assert.equal(seat, granted.at(-1).seat);
  assert.equal(roomId, host.roomId);
  const resumed = await lost.post('/v1/resume', { roomId, resumeSecret });
  assert.equal(resumed.seat, seat);
  await lost.open(resumed.ticket);
  const recovered = await lost.wait({ type: 'SNAPSHOT', phase: 'PAUSED' });
  assert.equal(total(recovered), 1);
  assert.equal(recovered.message.payload.slots[0].owner, settled[0].message.payload.slots[0].owner);
  const stale = await request(lost, 'TAP', { poemId: 'a' }, opened.at(-1).message);
  assert.equal(stale.reply.message.payload.code, 'STALE_ROUND');
  for (const other of peers.slice(0, 3)) {
    assert.notEqual(await other.page.evaluate(() => JSON.parse(sessionStorage.getItem('m2d-seat')).seat), seat);
  }
  await Promise.all(peers.map((peer) => peer.send(command('READY', id()))));
  // The reloaded context starts with an empty frame log.
  const next = await lost.wait({ type: 'SNAPSHOT', phase: 'COUNTDOWN' });
  assert.ok(next.message.epoch > reserved[0].message.epoch);
  assert.equal(total(next), 1);
  assert.deepEqual(external, []);

  const openTimes = opened.map(({ at }) => at);
  t.diagnostic(JSON.stringify({
    contexts: 4, browser: browser.version(), clockRttMs: distribution(clockRtt),
    openReceiveSpreadMs: Number((Math.max(...openTimes) - Math.min(...openTimes)).toFixed(2)),
    tapToReplyMs: distribution(taps.map(({ reply, sent }) => reply.at - sent.at)),
    reloadThroughReprepareMs: Number((performance.now() - reloadAt).toFixed(2)),
  }));
});
