// Two people meet in a random match on a real local Worker; its end reaches the banzuke. Takes about a minute.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import WebSocket from 'ws';
import { FULL_ROUND_MS, HYAKUNIN_VERSION } from '../hyakunin-deck.mjs';
import { drawNameCode } from '../player-names.mjs';
import { command, startLocal } from './m2d-runtime.mjs';

const hex = (bytes) => randomBytes(bytes).toString('hex');

async function person(origin, post, token) {
  const seat = await post('match', { protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION, requestProof: hex(32), matchRequestId: hex(16),
    name: drawNameCode(), cat: 7, ...(token && { banzuke: token }) });
  assert.equal(seat.status, 200, JSON.stringify(seat.body));
  const ws = new WebSocket(origin.replace(/^http/, 'ws') + '/v1/ws', ['karuta-v1', 'ticket.' + seat.body.ticket], { origin });
  const me = { ws, seat: seat.body.seat, taps: true, last: null, errors: [], shared: '' };
  const send = (type, payload, round) => ws.readyState === 1 && ws.send(JSON.stringify(command(type, hex(16), payload, round)));
  let done = '';
  let ready = false;
  ws.on('error', () => {});
  ws.on('message', (data) => {
    const message = JSON.parse(data.toString());
    if (message.type === 'ERROR') me.errors.push(message.payload.code);
    if (message.type !== 'SNAPSHOT') return;
    me.shared += data.toString();
    me.last = message;
    const { phase, players, prompt } = message.payload;
    const once = [phase, message.roundId, message.epoch].join();
    if (phase === 'LOBBY' && players.length === 2 && !ready) { ready = true; send('READY'); }
    if (once === done) return;
    if (phase === 'COUNTDOWN') { done = once; send('ROUND_ACK', {}, message); }
    if (phase === 'ROUND_OPEN') {
      done = once;
      assert.equal(message.payload.deadlineAt - message.payload.startAt, FULL_ROUND_MS);
      if (me.taps) send('TAP', { poemId: prompt }, message);
    }
  });
  await once(ws, 'open', { signal: AbortSignal.timeout(15_000) });
  return me;
}

async function until(check, what, ms = 90_000) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(what);
}

test('a random match reaches the banzuke: a win, a loss, a leaver, and a withdrawal', { timeout: 180_000 }, async (t) => {
  const origin = await startLocal(t, new URL('./wrangler.banzuke-test.jsonc', import.meta.url));
  const post = async (route, body) => {
    const response = await fetch(origin + '/v1/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const record = async (token) => (await post('banzuke', { token })).body.now.me?.record;
  const tokens = [hex(32), hex(32), hex(32)];

  const first = [await person(origin, post, tokens[0]), await person(origin, post, tokens[1])];
  first[1].taps = false;
  // Admission seats the next two together, since the first room is full. The fourth person stays off the banzuke.
  const second = [await person(origin, post, tokens[2]), await person(origin, post)];
  second[1].taps = false;

  await until(() => second[0].last?.payload.slots.filter(({ owner }) => owner !== null).length >= 10, 'ten cards were not read');
  second[1].ws.terminate();
  await until(() => first.every(({ last }) => last?.payload.phase === 'RESULTS'), 'the match did not end');
  await until(async () => await record(tokens[0]) === 'W' && await record(tokens[1]) === 'L', 'the result did not arrive', 5_000);
  await until(async () => await record(tokens[2]) === 'W', 'the leaver did not lose', 40_000);

  // Nothing the players receive carries the token or its digest.
  for (const { shared, errors } of [...first, ...second]) {
    assert.deepEqual(errors, []);
    assert.equal(/banzuke|"random"/.test(shared) || tokens.some((token) => shared.includes(token)), false);
  }
  // A CPU match is told by the device, once a match id.
  const cpu = { token: tokens[0], matchId: hex(16), name: drawNameCode(), cat: 7, result: 'D' };
  for (let i = 0; i < 2; i++) assert.equal((await post('banzuke/cpu', cpu)).status, 200);
  assert.equal(await record(tokens[0]), 'WD');
  assert.deepEqual((await post('banzuke', {})).body.now, { open: false, rows: [], me: null });
  assert.equal((await post('banzuke/leave', { token: tokens[0] })).status, 200);
  assert.equal(await record(tokens[0]), undefined);
  assert.equal(await record(tokens[1]), 'L');
  for (const { ws } of [...first, ...second]) ws.terminate();
});
