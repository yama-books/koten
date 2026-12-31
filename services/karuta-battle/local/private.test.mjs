// Two browsers play the private build of the full Hyakunin app through the private entry,
// behind a local stand-in for Cloudflare Access. Run after building packages/hyakunin/dist-private.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, realpath, readFile, rm } from 'node:fs/promises';
import { createServer, request } from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { HYAKUNIN_DECK_SIZE, HYAKUNIN_POEM_IDS, HYAKUNIN_VERSION } from '../hyakunin-deck.mjs';
import { playerName } from '../player-names.mjs';

const use = createRequire(new URL('../package.json', import.meta.url));
const { Miniflare, convertV4MiniflareOptions } = use('miniflare');
const { build } = use('esbuild');
const { chromium } = use('playwright');

const configUrl = new URL('../wrangler.private.jsonc', import.meta.url);
const config = JSON.parse(await readFile(configUrl, 'utf8'));
const hostname = new URL(config.vars.M4_B_ORIGIN).hostname;
assert.equal(hostname, 'app007-private.invalid');
const issuer = 'https://mock-access.invalid';
const encode = (json) => Buffer.from(JSON.stringify(json)).toString('base64url');

async function runtime(t, extra = {}) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'app007-private-'));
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
  const token = (claims) => {
    const body = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + encode({ iss: issuer, exp: Math.floor(Date.now() / 1000) + 600, ...claims });
    return body + '.' + sign('RSA-SHA256', Buffer.from(body), signing.privateKey).toString('base64url');
  };
  // Test-only Access stand-in: a cookie names who the browser is. The build cannot inject assertions.
  const identities = {
    player: token({ sub: 'player-one', aud: ['game-fixture'] }),
    friend: token({ sub: 'player-two', aud: ['game-fixture'] }),
    owner: token({ sub: 'owner', aud: ['game-fixture', 'ops-fixture'] }),
  };
  let worker;
  const forward = (req) => {
    const headers = { ...req.headers };
    delete headers['cf-access-jwt-assertion'];
    const who = headers.cookie?.match(/(?:^|; )who=(player|friend|owner)(?:;|$)/)?.[1];
    if (who) headers['cf-access-jwt-assertion'] = identities[who];
    // Like the Cloudflare edge, the stand-in names the client address itself; a cookie picks one per browser.
    headers['cf-connecting-ip'] = headers.cookie?.match(/(?:^|; )ip=([0-9.]+)(?:;|$)/)?.[1] ?? '198.51.100.1';
    delete headers.cookie;
    return request(new URL(req.url, worker), { method: req.method, headers, ca: cert, servername: hostname });
  };
  proxy = createServer({ key, cert }, (req, res) => {
    const upstream = forward(req);
    upstream.on('response', (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  proxy.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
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
  const scriptPath = join(root, 'private.js');
  await build({ entryPoints: [fileURLToPath(new URL('../' + config.main, import.meta.url))], bundle: true, platform: 'browser',
    external: ['cloudflare:workers'], format: 'esm', outfile: scriptPath });
  assert.equal(config.queues, undefined);
  mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port: 0, https: true, httpsKey: key, httpsCert: cert, cf: false,
    workers: [{ name: config.name, compatibilityDate: config.compatibility_date, modules: true, scriptPath, modulesRoot: root,
      bindings: { ...config.vars, M4_B_ORIGIN: origin, M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_AUDIENCE: 'game-fixture',
        M4_B_OPERATOR_AUDIENCE: 'ops-fixture', M4_B_OPERATOR_SUBJECT: 'owner',
        M4_B_ACCESS_JWKS: { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid: 'fixture' }] }, ...extra },
      assets: { ...config.assets, routerConfig: { has_user_worker: true }, directory: fileURLToPath(new URL(config.assets.directory, configUrl)) },
      durableObjects: Object.fromEntries(config.durable_objects.bindings.map(({ name, class_name }) =>
        [name, { className: class_name, useSQLite: true }])) }],
  }));
  worker = await mf.ready;
  const operator = (path, who) => new Promise((resolve, reject) => {
    const upstream = request(new URL('/_trial/' + path, origin), { method: 'POST', lookup: (_host, options, cb) =>
      options.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4),
    headers: { Origin: origin, ...(who ? { Cookie: 'who=' + who } : {}) }, ca: cert, servername: hostname }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
    });
    upstream.on('error', reject);
    upstream.end();
  });
  return { origin, operator };
}

async function until(read, description, ms = 12_000) {
  const deadline = Date.now() + ms;
  do {
    const value = await read();
    if (value) return value;
    await delay(40);
  } while (Date.now() < deadline);
  assert.fail(description);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
// APP007_SHOTS=<folder> saves phone-width pictures of the main screens for a design review.
const shots = process.env.APP007_SHOTS;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, name + '.png'), fullPage: true }); };
const openBattle = (page) => page.getByRole('button', { name: /^かるた対戦|^対戦/ }).first().click();
async function friendSide(page, mode) {
  await page.getByRole('radio', { name: '人間と対戦' }).check();
  await page.locator('.karuta-battle-mode').filter({ hasText: mode }).click();
}
// A slow answer brings the button back; pressing it again returns the seat the first request got.
async function search({ page, frames }) {
  for (let i = 0; i < 4; i++) {
    await button(page, '相手を探し始める').click();
    const seated = await until(() => frames.length ? 'yes' : page.getByRole('alert').isVisible().then((shown) => shown && 'no'), 'an answer to the search', 20_000);
    if (seated === 'yes') return;
  }
  assert.fail('No seat after four searches');
}
async function prepare(page) {
  const ready = button(page, '準備できました');
  const enabled = ready.and(page.locator(':enabled'));
  const retry = button(page, '時計を合わせ直す');
  for (let i = 0; i <= 3; i++) {
    await enabled.or(retry).first().waitFor({ timeout: 15_000 });
    if (await enabled.isVisible()) return ready.click();
    if (i !== 3) await retry.click();
  }
  assert.fail('Clock preparation did not stabilize');
}

test('two named players play real poems in the private app; the operator stops the room', { timeout: 180_000 }, async (t) => {
  const { origin, operator } = await runtime(t);
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
  t.after(() => browser.close());
  const errors = [];
  async function peer(who) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
    // The private app may reach nothing but its own origin in this test.
    await ctx.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    if (who) await ctx.addCookies([{ name: 'who', value: who, url: origin, httpOnly: true, secure: true }]);
    const page = await ctx.newPage();
    const frames = [];
    let closed = 0;
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('websocket', (ws) => {
      ws.on('framereceived', ({ payload }) => {
        const message = JSON.parse(payload.toString());
        if (message.type === 'SNAPSHOT') frames.push(message.payload);
      });
      ws.on('close', () => { closed++; });
    });
    return { page, ctx, frames, closed: () => closed };
  }

  const stranger = await peer(null);
  assert.equal((await stranger.page.goto(origin)).status(), 401);
  for (const who of [null, 'player']) assert.equal((await operator('stop', who)).status, 403);
  const status = await operator('status', 'owner');
  assert.equal(status.status, 200);
  assert.deepEqual([status.body.mode, status.body.activeRooms, status.body.roomsToday], ['open', 0, 0]);

  const host = await peer('player');
  const guest = await peer('friend');
  assert.equal((await host.page.goto(origin + '/')).status(), 200);
  await openBattle(host.page);
  await friendSide(host.page, '部屋を作る');
  await button(host.page, '部屋を作る').click();
  // The host reads the passphrase aloud; the guest opens the app and types it, full-width digits included.
  const shown = await host.page.getByRole('region', { name: '合言葉' }).locator('strong').innerText();
  assert.match(shown, /^\d{3} \d{3}$/);
  assert.equal(await host.page.getByLabel('招待リンク', { exact: true }).count(), 0);
  assert.equal(await host.page.getByRole('button', { name: '参加申請を確認する' }).count(), 0);
  await guest.page.goto(origin + '/');
  await openBattle(guest.page);
  await friendSide(guest.page, '部屋に入る');
  await guest.page.getByLabel('合言葉（6桁の数字）').fill('０００ ０００');
  await button(guest.page, '参加する').click();
  await guest.page.getByText('この合言葉の部屋が見つかりません', { exact: false }).waitFor();
  await guest.page.getByLabel('合言葉（6桁の数字）').fill(shown.replace(/\d/g, (d) => String.fromCharCode(0xff10 + Number(d))));
  await button(guest.page, '参加する').click();
  const peers = [host, guest];
  for (const player of peers) {
    await until(() => player.frames.at(-1)?.connectedSeats.length === 2, 'Expected two connected seats');
    const { slots, datasetVersion } = player.frames.at(-1);
    assert.equal(datasetVersion, HYAKUNIN_VERSION);
    assert.equal(slots.length, HYAKUNIN_DECK_SIZE);
    assert.ok(slots.every(({ id }) => HYAKUNIN_POEM_IDS.includes(id)));
  }
  assert.deepEqual(host.frames.at(-1).slots.map(({ id }) => id), guest.frames.at(-1).slots.map(({ id }) => id));
  const counts = await operator('status', 'owner');
  assert.deepEqual([counts.body.activeRooms, counts.body.activeSeats, counts.body.roomsToday], [1, 2, 1]);
  assert.ok(!JSON.stringify(counts.body).includes(host.frames.at(-1).roomId ?? 'no-room-id'));

  for (const { page } of peers) await prepare(page);
  const opening = await until(() => {
    const frames = peers.map((player) => player.frames.at(-1));
    return frames.every((frame) => frame.phase === 'ROUND_OPEN' && frame.prompt === frames[0].prompt) && frames[0];
  }, 'both screens on the same prompt', 20_000);
  assert.ok(HYAKUNIN_POEM_IDS.includes(opening.prompt));
  const reading = await host.page.getByRole('group', { name: '読み札' }).textContent();
  assert.match(reading, /[ぁ-ん]/);
  await host.page.locator('[data-poem-id="' + opening.prompt + '"][aria-disabled="false"]').click();
  await until(() => peers.every((player) => player.frames.at(-1).phase === 'ROUND_REVIEW' &&
    player.frames.at(-1).players.some(({ score }) => score === 1)), 'one point on both screens');
  for (const { page } of peers) await page.locator('[data-poem-id="' + opening.prompt + '"]').filter({ hasText: 'が取得' }).waitFor();
  t.diagnostic('real poem ' + opening.prompt + ' read and taken; both screens agree');

  const closes = peers.map(({ closed }) => closed());
  const stopped = await operator('stop', 'owner');
  assert.equal(stopped.status, 202);
  assert.equal(stopped.body.mode, 'emergency');
  for (const { page } of peers) await page.getByText('この部屋の対戦は終了しました').waitFor({ timeout: 15_000 });
  await until(() => peers.every(({ closed }, i) => closed() > closes[i]), 'sockets closed after the stop');
  const create = () => host.page.evaluate(async (datasetVersion) => {
    const random = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (n) => n.toString(16).padStart(2, '0')).join('');
    const res = await fetch('/v1/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocolVersion: 1, datasetVersion, createRequestId: random(16), requestProof: random(32), settings: { capacity: 2 } }) });
    return res.status;
  }, HYAKUNIN_VERSION);
  assert.equal(await create(), 503);
  await until(async () => (await operator('status', 'owner')).body.activeRooms === 0, 'stopped room released', 30_000);
  assert.equal((await operator('arm', 'owner')).status, 202);
  assert.equal(await create(), 200);
  assert.deepEqual(errors, []);
});

test('in public play anyone joins by passphrase, the board shows card pictures, and the computer plays', { timeout: 180_000 }, async (t) => {
  const { origin, operator } = await runtime(t, { KARUTA_PUBLIC: 'open' });
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
  t.after(() => browser.close());
  const errors = [];
  async function visitor(ip) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
      ...(shots ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : {}) });
    await ctx.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await ctx.addCookies([{ name: 'ip', value: ip, url: origin, httpOnly: true, secure: true }]);
    const page = await ctx.newPage();
    const frames = [];
    const api = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (req) => { if (new URL(req.url()).pathname.startsWith('/v1/')) api.push(req.url()); });
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
      const message = JSON.parse(payload.toString());
      if (message.type === 'SNAPSHOT') frames.push(message.payload);
    }));
    return { page, frames, api };
  }
  // No login: the app opens for anyone, while the operator paths still refuse.
  assert.equal((await operator('status', null)).status, 403);
  const host = await visitor('198.51.100.10');
  const guest = await visitor('203.0.113.20');
  assert.equal((await host.page.goto(origin + '/')).status(), 200);
  await openBattle(host.page);
  await friendSide(host.page, '部屋を作る');
  // The host chooses how the cards lie; both screens show the same angles.
  await host.page.getByRole('radio', { name: '四方向' }).check();
  await shot(host.page, '1-friend-setup');
  await button(host.page, '部屋を作る').click();
  await shot(host.page, '2-passphrase');
  const shown = await host.page.getByRole('region', { name: '合言葉' }).locator('strong').innerText();
  await guest.page.goto(origin + '/');
  await openBattle(guest.page);
  await friendSide(guest.page, '部屋に入る');
  await guest.page.getByLabel('合言葉（6桁の数字）').fill(shown);
  await button(guest.page, '参加する').click();
  for (const player of [host, guest]) await until(() => player.frames.at(-1)?.connectedSeats.length === 2, 'two seats');
  // Every card on the board is the picture of the real card, loaded from this origin.
  for (const { page } of [host, guest]) {
    const pictures = page.locator('.karuta-board img');
    await until(async () => await pictures.count() === HYAKUNIN_DECK_SIZE, 'card pictures on the board');
    await until(() => pictures.evaluateAll((all) => all.every((img) => img.complete && img.naturalWidth > 0)), 'pictures loaded');
  }
  assert.equal(host.frames.at(-1).layout.orientation, 'quarter');
  const angles = await Promise.all([host, guest].map(({ page }) => page.locator('.karuta-board .karuta-card')
    .evaluateAll((all) => all.map((card) => card.dataset.poemId + '@' + card.style.getPropertyValue('--angle')))));
  assert.equal(angles[0].length, HYAKUNIN_DECK_SIZE);
  assert.deepEqual([...angles[1]].sort(), [...angles[0]].sort(), 'the same angles on both screens');
  assert.ok(angles[0].every((entry) => /@(0|90|180|270)deg$/.test(entry)), 'quarter turns only');
  await host.page.getByText('札の向き 四方向', { exact: false }).waitFor();
  await host.page.waitForTimeout(1500);
  await shot(guest.page, '3-board-lobby');
  for (const { page } of [host, guest]) await prepare(page);
  const opening = await until(() => {
    const frames = [host, guest].map((player) => player.frames.at(-1));
    return frames.every((frame) => frame.phase === 'ROUND_OPEN' && frame.prompt === frames[0].prompt) && frames[0];
  }, 'both screens on the same prompt', 20_000);
  await shot(host.page, '4-board-reading');
  await guest.page.locator('[data-poem-id="' + opening.prompt + '"][aria-disabled="false"]').click();
  await until(() => [host, guest].every((player) => player.frames.at(-1).players.some(({ score }) => score === 1)), 'one point on both screens');
  await shot(guest.page, '5-board-taken');

  // A third visitor plays the computer: nothing reaches the battle service.
  const solo = await visitor('192.0.2.30');
  await solo.page.goto(origin + '/');
  await openBattle(solo.page);
  await solo.page.waitForTimeout(600);
  await shot(solo.page, '6-cpu-setup');
  // Settings are chosen on the setup screen and kept for the next visit.
  await solo.page.locator('.karuta-level-panel input[type=range]').fill('9');
  await solo.page.getByRole('radio', { name: '20枚' }).check();
  await solo.page.getByRole('radio', { name: '上下' }).check();
  await solo.page.getByRole('radio', { name: 'なし', exact: true }).check();
  await button(solo.page, 'CPU と対戦する').click();
  const game = solo.page.getByRole('region', { name: 'CPU との対戦' });
  const board = game.locator('.karuta-board .karuta-card');
  await until(async () => await board.count() === HYAKUNIN_DECK_SIZE, 'twenty cards against the computer');
  await until(async () => await game.locator('.karuta-board img').count() === HYAKUNIN_DECK_SIZE, 'computer board pictures');
  const turned = await board.evaluateAll((all) => all.map((card) => card.style.getPropertyValue('--angle')));
  assert.ok(turned.every((angle) => angle === '0deg' || angle === '180deg'), 'upside-down orientation');
  await shot(solo.page, '7-cpu-game');
  await game.getByText(/が取りました。/).waitFor({ timeout: 20_000 });
  await game.locator('.karuta-battle-player[data-side="right"] .karuta-battle-count').filter({ hasText: '1' }).waitFor();
  await button(solo.page, '対戦をやめる').click();
  assert.equal(await solo.page.locator('.karuta-level-panel input[type=range]').inputValue(), '9');
  assert.deepEqual(solo.api, []);
  assert.deepEqual(errors, []);
});

test('strangers meet in a random match without a passphrase, and a friend room plays only its theme, three times', { timeout: 180_000 }, async (t) => {
  const { origin } = await runtime(t, { KARUTA_PUBLIC: 'open' });
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP ' + hostname + ' 127.0.0.1'] });
  t.after(() => browser.close());
  const errors = [];
  async function visitor(ip) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block', viewport: { width: 375, height: 812 } });
    await ctx.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await ctx.addCookies([{ name: 'ip', value: ip, url: origin, httpOnly: true, secure: true }]);
    const page = await ctx.newPage();
    const frames = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
      const message = JSON.parse(payload.toString());
      if (message.type === 'SNAPSHOT') frames.push(message.payload);
    }));
    await page.goto(origin + '/');
    await openBattle(page);
    return { page, frames };
  }
  const first = await visitor('198.51.100.10');
  const second = await visitor('203.0.113.20');
  await shot(first.page, 'm0-cpu-setup');
  await friendSide(first.page, '相手を探す');
  await first.page.waitForTimeout(500);
  await shot(first.page, 'm1-mode');
  await search(first);
  await first.page.getByText('相手を探しています').waitFor();
  await until(() => first.frames.at(-1)?.connectedSeats.length === 1, 'the first player waits');
  assert.equal(await first.page.locator('.karuta-board').count(), 0, 'no early look at the cards');
  await shot(first.page, 'm2-waiting');
  await second.page.locator('.karuta-profile__cat').click();
  await second.page.locator('.karuta-cat-choices').getByRole('button', { name: '三毛', exact: true }).click();
  await friendSide(second.page, '相手を探す');
  await search(second);
  for (const player of [first, second]) {
    await until(() => player.frames.at(-1)?.connectedSeats.length === 2, 'both strangers seated');
    await player.page.getByText('秒で始まります', { exact: false }).waitFor({ timeout: 15_000 }).catch(async (error) => { t.diagnostic(await player.page.locator('main').innerText()); throw error; });
    assert.equal(await player.page.getByRole('region', { name: '合言葉' }).count(), 0);
  }
  for (const [player, opponentSeat] of [[first, 2], [second, 1]]) {
    const shown = playerName(player.frames.at(-1).names[opponentSeat]);
    assert.ok(shown);
    await player.page.getByText(shown, { exact: false }).first().waitFor();
  }
  // The cat the second player chose is the one the first player sees.
  assert.equal(first.frames.at(-1).cats[2], 17);
  assert.match(await first.page.locator('.karuta-battle-player:not([data-side="left"]) .karuta-cat').getAttribute('src'), /\/17-/);
  assert.deepEqual(first.frames.at(-1).slots, second.frames.at(-1).slots);
  await first.page.waitForTimeout(1500);
  await shot(first.page, 'm3-memorize');
  for (const { page } of [first, second]) await prepare(page);
  await until(() => [first, second].every(({ frames }) => frames.at(-1).phase === 'ROUND_OPEN'), 'the match starts', 20_000);
  // The one who stays after the opponent leaves the page can look for someone else.
  await second.page.close();

  const host = await visitor('192.0.2.40');
  await friendSide(host.page, '部屋を作る');
  await host.page.getByRole('radio', { name: 'テーマで選ぶ' }).check();
  await host.page.getByRole('radio', { name: '夏' }).check();
  await host.page.getByText('この範囲は4首なので、札は4枚になります。').waitFor();
  await shot(host.page, 'm4-theme-room');
  await button(host.page, '部屋を作る').click();
  await until(() => host.frames.at(-1)?.slots.length === 4, 'a four-card room');
  assert.deepEqual(host.frames.at(-1).slots.map(({ id }) => id).sort(), ['p002', 'p036', 'p081', 'p098']);
  await shot(host.page, 'm5-theme-board');

  // Two friends play the same room three times, and the result screen shows how each match went.
  const code = await host.page.getByRole('region', { name: '合言葉' }).locator('strong').innerText();
  const guest = await visitor('192.0.2.41');
  await friendSide(guest.page, '部屋に入る');
  await guest.page.getByLabel('合言葉（6桁の数字）').fill(code);
  await button(guest.page, '参加する').click();
  const pair = [host, guest];
  await until(() => pair.every(({ frames }) => frames.at(-1)?.connectedSeats.length === 2), 'both friends seated');
  for (const { page } of pair) await prepare(page);
  async function playMatch(takers) {
    for (const [round, taker] of takers.entries()) {
      const { prompt } = await until(() => {
        const frame = taker.frames.at(-1);
        return frame.phase === 'ROUND_OPEN' && frame.slots.filter(({ owner, missed }) => owner !== null || missed).length === round && frame;
      }, 'round ' + round + ' opens', 20_000);
      await taker.page.locator('.karuta-card[data-poem-id="' + prompt + '"][aria-disabled="false"]').click();
    }
    for (const { page } of pair) await page.locator('.karuta-podium').waitFor({ timeout: 15_000 });
  }
  const stars = ({ page }) => page.locator('.karuta-podium__stars').allInnerTexts();
  await playMatch([host, host, guest, host]);
  assert.deepEqual(await stars(host), []);
  for (const { page } of pair) await button(page, '再戦する').click();
  await playMatch([guest, guest, host, guest]);
  // Each player sees their own row first.
  assert.deepEqual(await stars(host), ['○●', '●○']);
  assert.deepEqual(await stars(guest), ['●○', '○●']);
  for (const { page } of pair) await button(page, '再戦する').click();
  await playMatch([host, guest, guest, host]);
  assert.deepEqual(await stars(host), ['○●△', '●○△']);
  await host.page.waitForTimeout(1200);
  await shot(host.page, 'm6-series');
  assert.deepEqual(errors, []);
});
