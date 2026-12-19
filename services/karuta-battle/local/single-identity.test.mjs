import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, realpath, readFile, rm } from 'node:fs/promises';
import { createServer, request } from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {createRequire} from 'node:module';
const use = createRequire('D:/dev/worktrees/koten-app007-multi/services/karuta-battle/package.json');
const {Miniflare,convertV4MiniflareOptions} = use('miniflare');


const {chromium}=use('playwright');

const configUrl = new URL('../wrangler.m4b-trial.jsonc', import.meta.url);
const config = JSON.parse(await readFile(configUrl, 'utf8'));
const hostname = new URL(config.vars.M4_B_ORIGIN).hostname;
assert.equal(hostname,'app007-m4b.invalid'); const queueName = config.vars.M4_B_STOP_QUEUE;
const issuer = 'https://mock-access.invalid';
const audience = 'm4b-local';
const cookie = 'trial_access=present';
const hex = (bytes) => randomBytes(bytes).toString('hex');
const encode = (json) => Buffer.from(JSON.stringify(json)).toString('base64url');

async function runtime(t) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'm4b-trial-'));
  let mf;
  let proxy;
  const sockets = new Set();
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    proxy?.close();
    try { await mf?.dispose(); }
    finally {
      const resolved = await realpath(root);
      assert.equal(dirname(resolved).toLowerCase(), parent.toLowerCase());
      await rm(resolved, { recursive: true, force: true, maxRetries: 5 });
    }
  });
  const certFile = join(root, 'cert.pem');
  const keyFile = join(root, 'key.pem');
  execFileSync(process.env.APP007_OPENSSL ?? 'openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-days', '1', '-subj', '/CN=' + hostname, '-addext', 'subjectAltName=DNS:' + hostname,
    '-keyout', keyFile, '-out', certFile], { stdio: 'ignore' });
  const [cert, key] = await Promise.all([readFile(certFile, 'utf8'), readFile(keyFile, 'utf8')]);
  const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwt = encode({ alg: 'RS256', kid: 'fixture' }) + '.' +
    encode({ iss: issuer, sub:'one-synthetic-subject',email:'fixture@example.invalid', aud: [audience], exp: Math.floor(Date.now() / 1000) + 600 });
  const assertion = jwt + '.' + sign('RSA-SHA256', Buffer.from(jwt), signing.privateKey).toString('base64url');
  let worker;
  const forward = (req) => {
    const headers = { ...req.headers };
    delete headers['cf-access-jwt-assertion'];
    // Test-only Access stand-in. The build has no facility for injecting assertions.
    if (headers.cookie?.split(/;\s*/).includes(cookie)) headers['cf-access-jwt-assertion'] = assertion;
    delete headers.cookie;
    return request(new URL(req.url, worker), { method: req.method, headers, ca: cert, servername: hostname });
  };
  proxy = createServer({ key, cert }, (req, res) => {
    const upstream = forward(req);
    upstream.on('response', (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  proxy.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  proxy.on('upgrade', (req, socket, head) => {
    const upstream = forward(req);
    upstream.on('upgrade', (reply, peer, remainder) => {
      socket.write('HTTP/1.1 101 Switching Protocols\r\n' + reply.rawHeaders.flatMap((value, i, all) =>
        i % 2 === 0 ? [value + ': ' + all[i + 1] + '\r\n'] : []).join('') + '\r\n');
      if (remainder.length) socket.write(remainder);
      if (head.length) peer.write(head);
      socket.pipe(peer).pipe(socket);
      socket.on('close', () => peer.destroy());
      peer.on('close', () => socket.destroy());
      peer.on('error', () => socket.destroy());
    });
    upstream.on('response', (reply) => { reply.resume(); socket.end('HTTP/1.1 ' + reply.statusCode + ' Rejected\r\nContent-Length: 0\r\n\r\n'); });
    upstream.on('error', () => socket.destroy());
    upstream.end();
  });
  const listening = once(proxy, 'listening');
  proxy.listen(0, '127.0.0.1');
  await listening;
  const origin = 'https://' + hostname + ':' + proxy.address().port;

  const receipts = [];
  function handleStructuredLogs({ message }) {
    const receipt = /^trial stop ([a-f0-9]{32}) (drain|emergency) (\d+)$/.exec(message.trim());
    if (receipt) receipts.push({ id: receipt[1], mode: receipt[2], pending: Number(receipt[3]) });
  }
  const consumer = config.queues.consumers[0];
  assert.equal(consumer.queue, queueName);
  assert.equal(config.queues.producers, undefined);
  mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port: 0, https: true, httpsKey: key, httpsCert: cert, cf: false,
    workers: [{ name: config.name,
      compatibilityDate: config.compatibility_date, modules: true,
      scriptPath: fileURLToPath(new URL('../dist-m4b-trial/m4b-ingress.js', import.meta.url)),
      bindings: {
        ...config.vars, M4_B_ORIGIN: origin, M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_AUDIENCE: audience,
        M4_B_ACCESS_JWKS: { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid: 'fixture' }] },
      },
      assets: { ...config.assets, routerConfig: { has_user_worker: true }, directory: fileURLToPath(new URL(config.assets.directory, configUrl)) },
      durableObjects: Object.fromEntries(config.durable_objects.bindings.map(({ name, class_name }) =>
        [name, { className: class_name, useSQLite: true }])),
      queueConsumers: { [queueName]: { maxBatchSize: consumer.max_batch_size, maxBatchTimeout: consumer.max_batch_timeout } },
      queueProducers: { LOCAL_OPERATOR: { queueName } },
    }],
    handleStructuredLogs,
  }));
  worker = await mf.ready;
  const producer = await mf.getQueueProducer('LOCAL_OPERATOR');
  return { origin, producer, receipts };
}

async function until(read, description) {
  const deadline = Date.now() + 12_000;
  do {
    const value = read();
    if (value) return value;
    await delay(40);
  } while (Date.now() < deadline);
  assert.fail(description);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
async function prepare(page) {
  const ready = button(page, '準備できました');
  const enabled = ready.and(page.locator(':enabled'));
  const retry = button(page, '時計を合わせ直す');
  for (let i = 0; i <= 3; i++) {
    await enabled.or(retry).first().waitFor({ timeout: 12_000 });
    if (await enabled.isVisible()) return ready.click();
    if (i !== 3) await retry.click();
  }
  assert.fail('Clock preparation did not stabilize');
}

test('one synthetic identity, four isolated browser contexts, synchronized scores and same-seat return',
  { timeout: 150_000 }, async (t) => {
    const { origin, producer, receipts } = await runtime(t);
    const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
      '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
    t.after(() => browser.close());
    const external = [];
    const errors = [];
    async function peer(authenticated) {
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
      await ctx.route('**/*', (route) => {
        if (new URL(route.request().url()).origin === origin) return route.continue();
        external.push(new URL(route.request().url()).origin);
        return route.abort();
      });
      if (authenticated) await ctx.addCookies([{ name: 'trial_access', value: 'present', url: origin, httpOnly: true, secure: true }]);
      const page = await ctx.newPage();
      const frames = [];
      let closed = 0;
      page.on('pageerror', (err) => errors.push(err.name));
      page.on('websocket', (ws) => {
        assert.equal(new URL(ws.url()).origin, origin.replace(/^https:/, 'wss:'));
        ws.on('framereceived', ({ payload }) => {
          const message = JSON.parse(payload.toString());
          if (message.type === 'SNAPSHOT') frames.push(message.payload);
        });
        ws.on('close', () => closed++);
      });
      return { page, ctx, frames, closed: () => closed };
    }
    const unauthenticated = await peer(false);
    const denied = await unauthenticated.page.goto(origin);
    assert.equal(denied.status(), 401, denied.status() === 401 ? undefined : (await denied.text()).slice(0, 1600));
    assert.equal(await button(unauthenticated.page, '4人の部屋を作る').count(), 0);
    const peers = await Promise.all(Array.from({ length: 4 }, () => peer(true)));
    const [host, guest] = peers;
    assert.equal((await host.page.goto(origin)).status(), 200);
    assert.equal(await button(host.page, '通常の練習へ').count(), 0);

    const trialId = config.vars.M4_B_TRIAL_ID;
    const command = (mode, changes = {}) =>
      ({ trialId, operationId: hex(16), expiresAt: Date.now() + 60_000, mode, ...changes });
    async function apply(message, expected, pending = 0) {
      await producer.send(message);
      const receipt = await until(() => receipts.find(({ id }) => id === message.operationId), 'Missing operator receipt');
      assert.deepEqual({ mode: receipt.mode, pending: receipt.pending }, { mode: expected, pending });
    }
    const wrongTrial = command('emergency', { trialId: 'other-trial' });
    const expired = command('emergency', { expiresAt: Date.now() - 1 });
    await producer.send(wrongTrial);
    await producer.send(expired);

    await button(host.page, '4人の部屋を作る').click();
    const invitation = await host.page.getByLabel('招待リンク', { exact: true }).inputValue();
    assert.equal(new URL(invitation).origin, origin);
    await Promise.all(peers.slice(1).map(async ({ page }) => {
      await page.goto(invitation);
      await button(page, '参加する').click();
    }));
    for (const player of peers) {
      await until(() => player.frames.at(-1)?.connectedSeats.length === 4, 'Expected four connected seats');
      const { slots, datasetVersion } = player.frames.at(-1);
      assert.equal(datasetVersion, 'fiction-v1');
      assert.deepEqual(slots.map(({ id }) => id).sort(), ['a', 'b', 'c']);
    }
    const readSeats = async () => Promise.all(peers.map(({page})=>page.evaluate(()=>{
      const {seat,roomId}=JSON.parse(sessionStorage.getItem('hyakunin-karuta-trial-seat-v1'));
      return {seat,roomId};
    })));
    const before = await readSeats();
    assert.equal(new Set(before.map(x=>x.roomId)).size,1);
    assert.equal(new Set(before.map(x=>x.seat)).size,4);
    assert.equal(new Set(peers.map(x=>x.ctx)).size,4);
    const synced = async (n)=>until(()=>peers.every(p=>{
      const f=p.frames.at(-1);
      return f.connectedSeats.length===4 && f.players.length===4 &&
        f.players.every(({seat, score}) => score === (seat === 1 ? n : 0));
    }), 'all peers synchronized');
    await synced(0);
    t.diagnostic('single signed fixture with identical email and sub; four distinct seats in one room');
    const authenticatedAsset = await host.page.locator('script[type=module]').getAttribute('src');
    assert.equal((await unauthenticated.page.goto(origin + authenticatedAsset)).status(), 401);

    async function post(path, body) {
      return host.page.evaluate(({ path, body }) => fetch(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }).then((response) => response.status), { path, body });
    }
    const createRequest = () => ({ protocolVersion: 1, datasetVersion: 'fiction-v1', createRequestId: hex(16),
      requestProof: hex(32), settings: { capacity: 4 } });
    assert.equal((await post('/test/mode', {})), 404);
    for (const { page } of peers) await prepare(page);

    async function capture() {
      const frame = await until(() => host.frames.at(-1)?.phase === 'ROUND_OPEN' && host.frames.at(-1), 'Expected reading');
      const reading = await host.page.getByRole('group', { name: '読み札' }).textContent();
      assert.match(reading, /[ぁ-ん]/);
      const card = host.page.locator('[data-poem-id="' + frame.prompt.replace(/^fiction-/, '') + '"][aria-disabled="false"]');
      await card.click();
      await until(() => host.frames.at(-1)?.phase === 'ROUND_REVIEW', 'Expected score');
    }
    await capture();
    await synced(1); const drain = command('drain');
    await apply(drain, 'drain');
    assert.equal((await post('/v1/rooms', createRequest())), 503);
    const guestSeat = await guest.page.getByText(/^あなたは . です。$/).textContent();
    const oldClosed=guest.closed(); const started=Date.now(); await guest.page.reload();
    await until(() => host.frames.at(-1)?.phase === 'PAUSED', 'Expected pause');
    t.diagnostic('reload-close-event='+ (guest.closed()>oldClosed)); t.diagnostic('peers='+peers.filter(p=>p!==guest).map(p=>[p.frames.at(-1).phase,p.frames.at(-1).connectedSeats.length]).join('/'));
    await until(()=>peers.filter(p=>p!==guest).every(p=>{
      const f=p.frames.at(-1);
      return f.phase==='PAUSED' && f.connectedSeats.length===3 && !f.connectedSeats.includes(before[1].seat);
    }), 'all remaining peers paused with missing seat');
    await button(guest.page, '同じ席に戻る').click();
    await guest.page.getByText(guestSeat, { exact: true }).waitFor();
    await synced(1);
    const elapsed=Date.now()-started;
    assert.ok(elapsed<20000);
    const after=await readSeats();
    assert.ok(after.every((v,i)=>v.roomId===before[i].roomId&&v.seat===before[i].seat));
    t.diagnostic('three peers paused, same four seats returned with preserved score in '+elapsed+' ms');
    for (const { page } of peers) await prepare(page);
    await capture();
    await capture();
    for (const { page } of peers) await page.getByRole('heading', { name: '対戦結果' }).waitFor();
    await synced(3); assert.equal(host.frames.at(-1).players.find(({ seat }) => seat === 1).score, 3);
    assert.equal(await button(host.page, '取れなかった札を復習する').count(), 0);
    assert.deepEqual(await host.page.evaluate(async () => (await indexedDB.databases()).length), 0);
    assert.deepEqual(await host.page.evaluate(() => Object.keys(localStorage)), []);
    assert.deepEqual(await host.page.evaluate(() => Object.keys(sessionStorage)), ['hyakunin-karuta-trial-seat-v1']);

    const closes = peers.map(({ closed }) => closed());
    await apply(command('emergency'), 'emergency');
    await until(() => peers.every((player, i) => player.closed() > closes[i]), 'Emergency did not close every socket');
    await producer.send(drain);
    await until(() => receipts.filter(({ id }) => id === drain.operationId).length === 2, 'Delayed replay did not reach the consumer');
    assert.equal(receipts.findLast(({ id }) => id === drain.operationId).mode, 'emergency');
    assert.equal((await post('/v1/resume', { roomId: hex(16), resumeSecret: hex(32) })), 503);
    assert.equal((await post('/v1/rooms', createRequest())), 503);
    assert.equal(receipts.some(({ id }) => [wrongTrial.operationId, expired.operationId].includes(id)), false);
    assert.equal(external.length,0); t.diagnostic('all four peers report final score; external browser attempts=0');
    assert.deepEqual(errors, []);
    t.diagnostic('four seats, three fictional rounds, same-seat resume during drain, emergency closed four WSS, delayed drain kept emergency');
  });


