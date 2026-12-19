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
const { build } = use('esbuild');


const {chromium}=use('playwright');

const configUrl = new URL('../wrangler.m4b-head-to-head.jsonc', import.meta.url);
const config = JSON.parse(await readFile(configUrl, 'utf8'));
const hostname = new URL(config.vars.M4_B_ORIGIN).hostname;
assert.equal(hostname, 'app007-m4b.invalid');
const issuer = 'https://mock-access.invalid';
const audience = 'm4b-local';
const cookie = 'trial_access=present';
const hex = (bytes) => randomBytes(bytes).toString('hex');
const encode = (json) => Buffer.from(JSON.stringify(json)).toString('base64url');

async function runtime(t, scenario) {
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
    encode({ iss: issuer, sub:'one-synthetic-subject',email:'fixture@example.invalid', aud: ['operator-fixture', audience], exp: Math.floor(Date.now() / 1000) + 600 });
  const signFixture = value => value + '.' + sign('RSA-SHA256', Buffer.from(value), signing.privateKey).toString('base64url');
  const assertion = signFixture(jwt);
  const opsJWT = (sub, exp, aud = 'operator-fixture') => signFixture(encode({ alg: 'RS256', kid: 'fixture' }) + '.' +
    encode({ iss: issuer, sub, aud, exp }));
  let operatorReachable = true;
  let worker;
  const forward = (req) => {
    const headers = { ...req.headers };
    delete headers['cf-access-jwt-assertion'];
    // Test-only Access stand-in. The build has no facility for injecting assertions.
    if (headers.cookie?.split(/;\s*/).includes(cookie)) headers['cf-access-jwt-assertion'] = assertion;
    const identity = headers.cookie?.match(/(?:^|; )operator=(allowed|unknown|expired|mixed)(?:;|$)/)?.[1];
    if (identity) headers['cf-access-jwt-assertion'] = opsJWT(identity === 'mixed' ? 'unknown' : identity, Math.floor(Date.now()/1000) + (identity === 'expired' ? -1 : 60),
      identity === 'mixed' ? [audience, 'operator-fixture'] : 'operator-fixture');
    delete headers.cookie;
    return request(new URL(req.url, worker), { method: req.method, headers, ca: cert, servername: hostname });
  };
  proxy = createServer({ key, cert }, (req, res) => {
    if (!operatorReachable && req.url.startsWith('/_trial/')) { res.writeHead(503).end(); return; }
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

  let failedDeliveries = 0;
  const reverseFaults = [];
  const scriptPath = join(root, 'm4b-ingress.js');
  const service = fileURLToPath(new URL('../', import.meta.url));
  await build({
    stdin: {
      resolveDir: service,
      loader: 'js',
      contents: scenario === 'grant'
        ? `import handler, { AdmissionDO as ProductionAdmission, RoomDO as ProductionRoom } from './trial/m4b-head-to-head.mjs';
           export default { fetch(req, env) {
             if (new URL(req.url).pathname === '/_trial/fixture-grant-fault') {
               return env.ADMISSION.getByName('admission-v1').blockGrant().then(() => Response.json({ ok: true }));
             }
             return handler.fetch(req, env);
           }};
           export class AdmissionDO extends ProductionAdmission {
             constructor(ctx, env) {
               super(ctx, env);
               this.sql.exec('CREATE TABLE IF NOT EXISTS fixture_grant_fault (id INTEGER PRIMARY KEY)');
             }
             blockGrant() { this.sql.exec('INSERT OR IGNORE INTO fixture_grant_fault VALUES (1)'); }
             async operatingGrant() {
               if (!this.sql.exec('SELECT id FROM fixture_grant_fault WHERE id = 1').toArray().length) return super.operatingGrant();
               console.log('fixture: reverse grant wait ' + Date.now());
               await new Promise(resolve => setTimeout(resolve, 10_000));
               return null;
             }
           }
           export class RoomDO extends ProductionRoom {
             async shutdown() {
               console.log('fixture: admission stop delivery blocked');
               throw new Error('Fixture stop delivery failure');
             }
           }`
        : scenario === 'outage'
        ? `import handler, { AdmissionDO, RoomDO as ProductionRoom } from './trial/m4b-head-to-head.mjs';
           export default handler;
           export { AdmissionDO };
           export class RoomDO extends ProductionRoom {
             async shutdown() {
               console.log('fixture: admission stop delivery blocked');
               throw new Error('Fixture stop delivery failure');
             }
           }`
        : scenario === 'natural'
          ? `import handler, { AdmissionDO, RoomDO as ProductionRoom } from './trial/m4b-head-to-head.mjs';
             export default handler;
             export { AdmissionDO };
             export class RoomDO extends ProductionRoom {
               initialRoom(input) {
                 return { ...super.initialRoom(input), expiresAt: input.createdAt + 1_500 };
               }
             }`
          : "export { default, AdmissionDO, RoomDO } from './trial/m4b-head-to-head.mjs';",
    },
    bundle: true, platform: 'browser', external: ['cloudflare:workers'], format: 'esm', outfile: scriptPath,
  });
  function handleStructuredLogs({message}) {
    if (message.trim() === 'fixture: admission stop delivery blocked') failedDeliveries++;
    const fault = /^fixture: reverse grant wait (\d+)$/.exec(message.trim());
    if (fault) reverseFaults.push(Number(fault[1]));
  }
  assert.equal(config.queues, undefined);
  mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port: 0, https: true, httpsKey: key, httpsCert: cert, cf: false,
    workers: [{ name: config.name,
      compatibilityDate: config.compatibility_date, modules: true,
      scriptPath, modulesRoot: root,
      bindings: {
        ...config.vars, M4_B_ORIGIN: origin, M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_AUDIENCE: audience,
        M4_B_OPERATOR_ORIGIN: origin, M4_B_OPERATOR_AUDIENCE: 'operator-fixture',
        M4_B_OPERATOR_SUBJECT: 'allowed',
        M4_B_ACCESS_JWKS: { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid: 'fixture' }] },
      },
      assets: { ...config.assets, routerConfig: { has_user_worker: true }, directory: fileURLToPath(new URL(config.assets.directory, configUrl)) },
      durableObjects: Object.fromEntries(config.durable_objects.bindings.map(({ name, class_name }) =>
        [name, { className: class_name, useSQLite: true }])),

    }],
    handleStructuredLogs,
  }));
  worker = await mf.ready;
  const operator = (path, value = 'operator=allowed') => new Promise((resolve, reject) => {
    const upstream = request(new URL('/_trial/' + path, origin), { method: 'POST', lookup: (_host, options, cb) =>
      options.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4),
      headers: { Origin: origin, Cookie: value }, ca: cert, servername: hostname }, res => {
      let text = '';
      res.on('data', chunk => text += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
    });
    upstream.on('error', reject);
    upstream.end();
  });
  return { origin, operator, reverseFaults, failedDeliveries: () => failedDeliveries, disconnectOperator(value) { operatorReachable = !value; } };
}

async function until(read, description) {
  const deadline = Date.now() + 12_000;
  do {
    const value = await read();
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

const stopScenarios = {
  normal: 'operator stop: two clients finish, then all sockets close',
  outage: 'operator outage + all stop deliveries fail: local room lease stops two active sockets',
  grant: 'reverse grant RPC stalls: local room lease still stops two active sockets',
};

for (const [scenario, description] of Object.entries(stopScenarios)) test(description,
  { timeout: 150_000 }, async (t) => {
    const fallback = scenario !== 'normal';
    const { origin, operator, failedDeliveries, reverseFaults, disconnectOperator } = await runtime(t, scenario);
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
      let gameClosedAt = 0;
      let socketClosedAt = 0;
      page.on('pageerror', (err) => errors.push(err.name));
      page.on('websocket', (ws) => {
        assert.equal(new URL(ws.url()).origin, origin.replace(/^https:/, 'wss:'));
        ws.on('framereceived', ({ payload }) => {
          const message = JSON.parse(payload.toString());
          if (message.type === 'SNAPSHOT') {
            frames.push(message.payload);
            if (message.payload.phase === 'CLOSED') gameClosedAt = Date.now();
          }
        });
        ws.on('close', () => { closed++; socketClosedAt = Date.now(); });
      });
      return { page, ctx, frames, closed: () => closed, gameClosedAt: () => gameClosedAt, socketClosedAt: () => socketClosedAt };
    }
    const unauthenticated = await peer(false);
    const denied = await unauthenticated.page.goto(origin);
    assert.equal(denied.status(), 401, denied.status() === 401 ? undefined : (await denied.text()).slice(0, 1600));
    assert.equal(await button(unauthenticated.page, '1対1の部屋を作る').count(), 0);
    const peers = await Promise.all(Array.from({ length: 2 }, () => peer(true)));
    const [host, guest] = peers;
    assert.equal((await host.page.goto(origin)).status(), 200);
    assert.equal(await button(host.page, '通常の練習へ').count(), 0);

    for (const identity of ['', cookie, 'operator=unknown', 'operator=expired', 'operator=mixed']) {
      assert.equal((await operator('stop', identity)).status, 403);
    }
    const arm = async () => {
      const reply = await operator('arm');
      assert.equal(reply.status, 200);
      return reply.body.until;
    };
    await arm();
    const rejectCapacity = await host.page.evaluate(async () => {
      const random = bytes => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n=>n.toString(16).padStart(2,'0')).join('');
      const res = await fetch('/v1/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({protocolVersion:1,datasetVersion:'fiction-v1',createRequestId:random(16),requestProof:random(32),settings:{capacity:3}})});
      return [res.status,(await res.json()).code];
    });
    assert.deepEqual(rejectCapacity, [400,'TRIAL_REQUIRES_TWO_SEATS']);

    await button(host.page, '1対1の部屋を作る').click();
    const invitation = await host.page.getByLabel('招待リンク', { exact: true }).inputValue();
    assert.equal(new URL(invitation).origin, origin);
    await Promise.all(peers.slice(1).map(async ({ page }) => {
      await page.goto(invitation);
      await button(page, '参加する').click();
    }));
    for (const player of peers) {
      await until(() => player.frames.at(-1)?.connectedSeats.length === 2, 'Expected two connected seats');
      const { slots, datasetVersion } = player.frames.at(-1);
      assert.equal(datasetVersion, 'fiction-v1');
      assert.deepEqual(slots.map(({ id }) => id).sort(), ['a', 'b', 'c']);
    }
    const third = await peer(true);
    await third.page.goto(invitation);
    await button(third.page, '参加する').click();
    await third.page.getByRole('alert').filter({hasText:'満員'}).waitFor({timeout:6000});
    assert.equal(third.frames.length, 0);
    await third.ctx.close();
    t.diagnostic('three-seat room creation HTTP400, third participant rejected in UI without WSS');
    assert.equal(await host.page.locator('.karuta-invite__players li').count(), 2);
    const readSeats = async () => Promise.all(peers.map(({page})=>page.evaluate(()=>{
      const {seat,roomId}=JSON.parse(sessionStorage.getItem('hyakunin-karuta-trial-seat-v1'));
      return {seat,roomId};
    })));
    const before = await readSeats();
    assert.equal(new Set(before.map(x=>x.roomId)).size,1);
    assert.equal(new Set(before.map(x=>x.seat)).size,2);
    assert.equal(new Set(peers.map(x=>x.ctx)).size,2);
    let firstWinner = 1;
    const synced = async (n)=>until(()=>peers.every(p=>{
      const f=p.frames.at(-1);
      return f.connectedSeats.length===2 && f.players.length===2 &&
        f.players.every(({seat, score}) => score === ((seat === firstWinner && n > 0 ? 1 : 0) + (seat === 1 ? Math.max(n - 1, 0) : 0)));
    }), 'all peers synchronized');
    await synced(0);
    t.diagnostic('single signed fixture with identical email and sub; two distinct seats in one room');
    const authenticatedAsset = await host.page.locator('script[type=module]').getAttribute('src');
    assert.equal((await unauthenticated.page.goto(origin + authenticatedAsset)).status(), 401);

    async function post(path, body) {
      return host.page.evaluate(({ path, body }) => fetch(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }).then((response) => response.status), { path, body });
    }
    const createRequest = () => ({ protocolVersion: 1, datasetVersion: 'fiction-v1', createRequestId: hex(16),
      requestProof: hex(32), settings: { capacity: 2 } });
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
    const openings = await until(() => {
      const frames = peers.map(peer => peer.frames.at(-1));
      return frames.every(f => f.phase === 'ROUND_OPEN' && f.prompt === frames[0].prompt) && frames;
    }, 'both screens synchronized on first prompt');
    const firstCard = openings[0].prompt.replace(/^fiction-/, '');
    const selector = '[data-poem-id="' + firstCard + '"]';
    const contenders = [host, guest];
    const clickTargets = await Promise.all(contenders.map(x => x.page.locator(selector).boundingBox()));
    assert.ok(clickTargets.every(Boolean));
    await Promise.all(contenders.map(({page}, i) => {
      const {x,y,width,height}=clickTargets[i];
      return page.mouse.click(x+width/2,y+height/2);
    }));
    const firstScore = await until(() => {
      const f = host.frames.at(-1);
      return f.phase === 'ROUND_REVIEW' && f.players.find(player => player.score === 1);
    }, 'one score from competing clicks');
    firstWinner = firstScore.seat;
    assert.ok([before[0].seat,before[1].seat].includes(firstWinner));
    await synced(1);
    for (const {page} of peers) {
      const card = page.locator(selector);
      await card.filter({hasText:'が取得'}).waitFor();
      assert.equal(await card.locator('.karuta-card-lines').count(),0);
    }
    t.diagnostic('two screens opened on the same prompt; concurrent clicks yielded one point and removed the card text on all screens');
    await arm();
    assert.equal((await post('/v1/rooms', createRequest())), 503);
    const guestSeat = await guest.page.getByText(/^あなたは . です。$/).textContent();
    const oldClosed=guest.closed(); const started=Date.now(); await guest.page.reload();
    await until(() => host.frames.at(-1)?.phase === 'PAUSED', 'Expected pause');
    t.diagnostic('reload-close-event='+ (guest.closed()>oldClosed)); t.diagnostic('peers='+peers.filter(p=>p!==guest).map(p=>[p.frames.at(-1).phase,p.frames.at(-1).connectedSeats.length]).join('/'));
    await until(()=>peers.filter(p=>p!==guest).every(p=>{
      const f=p.frames.at(-1);
      return f.phase==='PAUSED' && f.connectedSeats.length===1 && !f.connectedSeats.includes(before[1].seat);
    }), 'all remaining peers paused with missing seat');
    await button(guest.page, '同じ席に戻る').click();
    await guest.page.getByText(guestSeat, { exact: true }).waitFor();
    await synced(1);
    await until(() => { const snapshots=peers.map(x=>JSON.stringify(x.frames.at(-1).slots)); return snapshots.every(x=>x===snapshots[0]); }, 'same board after resume');
    const elapsed=Date.now()-started;
    assert.ok(elapsed<20000);
    const after=await readSeats();
    assert.ok(after.every((v,i)=>v.roomId===before[i].roomId&&v.seat===before[i].seat));
    t.diagnostic('one peer paused, the same two seats returned with preserved score in '+elapsed+' ms');
    for (const { page } of peers) await prepare(page);
    if (!fallback) {
      await capture();
      await capture();
    for (const { page } of peers) await page.getByRole('heading', { name: '対戦結果' }).waitFor();
    await synced(3);
    assert.equal(await button(host.page, '取れなかった札を復習する').count(), 0);
    assert.deepEqual(await host.page.evaluate(async () => (await indexedDB.databases()).length), 0);
    assert.deepEqual(await host.page.evaluate(() => Object.keys(localStorage)), []);
    assert.deepEqual(await host.page.evaluate(() => Object.keys(sessionStorage)), ['hyakunin-karuta-trial-seat-v1']);

    }
    const resumeBody = await host.page.evaluate(() => {
      const { roomId, resumeSecret } = JSON.parse(sessionStorage.getItem('hyakunin-karuta-trial-seat-v1'));
      return { roomId, resumeSecret };
    });
    assert.equal(resumeBody.resumeSecret?.length, 64);
    const closes = peers.map(({ closed }) => closed());
    const expiry = await arm();
    const startedStop = Date.now();
    let blockedRenewal;
    if (scenario === 'grant') {
      assert.equal((await operator('fixture-grant-fault')).status, 200);
      await delay(Math.max(0, expiry - Date.now() - 1_200));
      blockedRenewal = operator('arm');
    } else if (fallback) {
      disconnectOperator(true);
      assert.equal((await operator('stop')).status, 503);
      t.diagnostic('operator stop result during fault: HTTP 503, no confirmation');
    } else {
      const applied = await operator('stop');
      assert.equal(applied.status, 202);
      assert.equal(applied.body.mode, 'emergency');
      t.diagnostic('operator stop result: HTTP 202, pending=' + applied.body.pendingRooms);
    }
    const timeout = startedStop + 30_000;
    while (Date.now() < timeout && !peers.every((peer, i) => peer.closed() > closes[i])) await delay(25);
    if (blockedRenewal) {
      const renewal = await blockedRenewal;
      t.diagnostic('reverse grant attempts=' + reverseFaults.length + ' advance before expiry=' +
        (reverseFaults.length ? expiry - reverseFaults[0] : 'unknown') + ' ms; operator renewal HTTP ' + renewal.status);
    }
    assert.ok(peers.every((peer, i) => peer.closed() > closes[i]), 'Both WSS must close within 30 seconds');
    assert.ok(peers.every(peer => peer.gameClosedAt() >= startedStop && peer.gameClosedAt() <= peer.socketClosedAt()));
    const gameMs = Math.max(...peers.map(peer => peer.gameClosedAt())) - startedStop;
    const socketMs = Math.max(...peers.map(peer => peer.socketClosedAt())) - startedStop;
    assert.ok(gameMs <= 30_000 && socketMs <= 30_000);
    const now = Date.now();
    if (blockedRenewal) {
      const renewal = await blockedRenewal;
      assert.equal(renewal.status, 409);
      assert.ok(reverseFaults.some(at => at < Math.min(...peers.map(peer => peer.gameClosedAt()))),
        'The reverse grant must be stalled at the time of room closure');
      assert.ok(peers.every(peer => peer.socketClosedAt() - reverseFaults[0] < 10_000),
        'All sockets must close before the fault can return an answer');
      t.diagnostic('reverse grant pending at local close; operator arm returned HTTP 409');
    }
    if (fallback) {
      assert.ok(now >= expiry);
      if (scenario === 'outage') await until(() => failedDeliveries() > 0, 'Expected failed admission stop delivery');
      t.diagnostic('Admission-to-Room stop delivery successes=0; observed failures=' + failedDeliveries());
    }
    disconnectOperator(false);
    assert.equal((await operator('arm')).status, 409);
    const settled = await until(async () => {
      const status = await operator('status');
      return status.body?.pendingRooms === 0 ? status : null;
    }, 'stop settled by a confirmed close');
    assert.equal(settled.body.mode, 'emergency');
    assert.equal(settled.body.pendingRooms, 0);
    t.diagnostic('operator final status HTTP ' + settled.status + ' pending=' + settled.body.pendingRooms);
    t.diagnostic('per-seat server CLOSED ms=' + peers.map(p => p.gameClosedAt() - startedStop).join('/') +
      ' and client WSS close ms=' + peers.map(p => p.socketClosedAt() - startedStop).join('/'));
    t.diagnostic('game CLOSED on both clients: ' + gameMs + ' ms; two WSS closed: ' + socketMs + ' ms');
    assert.equal((await post('/v1/resume', resumeBody)), 503);
    assert.equal((await post('/v1/rooms', createRequest())), 503);
    t.diagnostic('server rejected authentic former-seat resume and new room (both HTTP 503)');

    assert.equal(external.length,0); t.diagnostic('both peers report final score; external browser attempts=0');
    assert.deepEqual(errors, []);
    t.diagnostic(fallback ? 'faulted renewal or operator ingress did not reopen the trial' : 'two seats and three rounds completed before direct stop');
  });

test('the HTTPS/WSS entry rejects a second room after the first closes (short expiry fixture)', { timeout: 30_000 }, async t => {
  const { origin, operator } = await runtime(t, 'natural');
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
  const external = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(new URL(route.request().url()).origin);
    return route.abort();
  });
  await context.addCookies([{ name: 'trial_access', value: 'present', url: origin, httpOnly: true, secure: true }]);
  const page = await context.newPage();
  assert.equal((await page.goto(origin)).status(), 200);
  assert.equal((await operator('arm')).status, 200);
  const create = () => page.evaluate(async payload => {
    const response = await fetch('/v1/rooms', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { protocolVersion: 1, datasetVersion: 'fiction-v1', createRequestId: hex(16),
    requestProof: hex(32), settings: {capacity: 2} });
  async function observeExpiry(ticket) {
    return page.evaluate(ticket => new Promise((resolve, reject) => {
      const socket = new WebSocket(location.origin.replace(/^https:/, 'wss:') + '/v1/ws',
        ['karuta-v1', 'ticket.' + ticket]);
      const phases = [];
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'SNAPSHOT') phases.push(message.payload.phase);
      };
      socket.onclose = ({ code }) => resolve({ phases, code });
      socket.onerror = () => reject(new Error('Fixture upgrade failed'));
    }), ticket);
  }
  const first = await create();
  assert.equal(first.status, 200);
  assert.deepEqual(await observeExpiry(first.body.ticket), { phases: ['LOBBY', 'CLOSED'], code: 1000 });
  const second = await until(async () => {
    const result = await create();
    return result.status === 503 && result.body.code === 'SERVICE_BUSY' ? null : result;
  }, 'First room must release its reservation after its socket actually closes');
  assert.equal(second.status, 429);
  assert.equal(second.body.code, 'TRIAL_LIMIT');
  assert.deepEqual(external, []);
  t.diagnostic('1.5-second room expiry fixture: first WSS close 1000; second room HTTP 429 TRIAL_LIMIT');
});

test('real 180-second horizon closes both UI sockets and cannot be extended', { timeout: 235_000 }, async t => {
  const { origin, operator } = await runtime(t, 'normal');
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
  t.after(() => browser.close());
  const external = [];
  async function player() {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
    await ctx.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(new URL(route.request().url()).origin);
      return route.abort();
    });
    await ctx.addCookies([{ name: 'trial_access', value: 'present', url: origin, httpOnly: true, secure: true }]);
    const page = await ctx.newPage();
    const observation = { count: 0, closedPhaseAt: null, endedAt: null };
    page.on('websocket', ws => {
      assert.equal(new URL(ws.url()).origin, origin.replace(/^https:/, 'wss:'));
      ws.on('framereceived', ({payload}) => {
        const msg = JSON.parse(payload.toString());
        if (msg.type !== 'SNAPSHOT') return;
        observation.count = msg.payload.connectedSeats.length;
        if (msg.payload.phase === 'CLOSED') observation.closedPhaseAt = Date.now();
      });
      ws.on('close', () => { observation.endedAt = Date.now(); });
    });
    return { page, observation };
  }
  const [host, guest] = await Promise.all([player(), player()]);
  assert.equal((await host.page.goto(origin)).status(), 200);
  const before = Date.now();
  const initial = await operator('arm');
  const after = Date.now();
  assert.equal(initial.status, 200);
  const { trialEndsAt } = initial.body;
  assert.ok(trialEndsAt >= before + 180_000 && trialEndsAt <= after + 180_000);
  assert.equal(trialEndsAt - initial.body.until, 156_000);
  let renewals = 0;
  async function renew() {
    const result = await operator('arm');
    assert.equal(result.status, 200);
    assert.equal(result.body.trialEndsAt, trialEndsAt);
    assert.ok(result.body.until <= trialEndsAt);
    renewals++;
    return result.body.until;
  }
  while (Date.now() < trialEndsAt - 18_000) {
    await delay(Math.min(10_000, trialEndsAt - 18_000 - Date.now()));
    await renew();
  }
  await button(host.page, '1対1の部屋を作る').click();
  const invite = await host.page.getByLabel('招待リンク', { exact:true }).inputValue();
  assert.equal(new URL(invite).origin, origin);
  await guest.page.goto(invite);
  await button(guest.page, '参加する').click();
  const players = [host, guest];
  await until(() => players.every(x => x.observation.count === 2), 'both real UI sockets open before the deadline');
  assert.equal(await renew(), trialEndsAt);
  const cutoff = trialEndsAt + 30_000;
  while (Date.now() < cutoff && !players.every(x => x.observation.endedAt)) await delay(25);
  assert.ok(players.every(({observation:o}) => o.closedPhaseAt >= trialEndsAt && o.endedAt >= o.closedPhaseAt &&
    o.endedAt <= cutoff));
  assert.equal((await operator('arm')).status, 409);
  const status = await until(async () => {
    const result = await operator('status');
    return result.body?.pendingRooms === 0 ? result : null;
  }, 'closure acknowledged');
  assert.equal(status.body.mode, 'emergency');
  assert.equal(status.body.trialEndsAt, trialEndsAt);
  assert.deepEqual(external, []);
  t.diagnostic('real 180 seconds; immutable deadline across '+renewals+' renewals; final renewal capped');
  t.diagnostic('relative to deadline: CLOSED '+players.map(p=>p.observation.closedPhaseAt-trialEndsAt).join('/')+
    ' ms; WSS '+players.map(p=>p.observation.endedAt-trialEndsAt).join('/')+' ms; rearm HTTP409, pending=0');
});
