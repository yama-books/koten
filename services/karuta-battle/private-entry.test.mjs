import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { DAY_MS } from './admission-policy.mjs';
import { HYAKUNIN_VERSION } from './hyakunin-deck.mjs';

const hooks = registerHooks({ resolve(id, ctx, next) {
  if (id === 'cloudflare:workers') return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {constructor(ctx,env){this.env=env}}' };
  return next(id, ctx);
} });
const { default: entry, privateConfigured, AdmissionDO, clientKey } = await import('./private/entry.mjs');
const { admissionName, datasetFor } = await import('./gateway.mjs');
hooks.deregister();

const origin = 'https://karuta.invalid';
const iss = 'https://team.invalid';
const now = Math.floor(Date.now() / 1000);
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const key = await crypto.subtle.exportKey('jwk', pair.publicKey);
const enc = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
async function jwt(claims = {}) {
  const body = enc({ alg: 'RS256', kid: 'one' }) + '.' + enc({ iss, aud: ['game'], sub: 'player', exp: now + 300, ...claims });
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(body));
  return body + '.' + Buffer.from(signature).toString('base64url');
}

function environment(overrides = {}) {
  const log = [];
  const admission = {
    async setMode(mode) { log.push(['setMode', mode]); if (mode === 'open' && overrides.refuseOpen) throw new Error('refused'); },
    async operatorStatus() { return { mode: 'open', activeRooms: 0, activeSeats: 0, roomsToday: 0, limits: {} }; },
    async dispatch(action) { log.push(['dispatch', action]); return { status: 201, body: { ok: true } }; },
  };
  return { log, env: {
    ASSETS: { fetch: async (request) => { log.push(['asset', new URL(request.url).pathname + new URL(request.url).search]); return new Response('ok', { headers: { 'Cache-Control': 'public' } }); } },
    ADMISSION: { getByName: () => admission },
    HYAKUNIN_DECK: 'full', M4_B_ORIGIN: origin, M4_B_ACCESS_ISSUER: iss, M4_B_ACCESS_AUDIENCE: 'game',
    M4_B_OPERATOR_AUDIENCE: 'ops', M4_B_OPERATOR_SUBJECT: 'owner', M4_B_ACCESS_JWKS: { keys: [{ ...key, kid: 'one' }] },
    ...overrides,
  } };
}

const call = (env, path, { method = 'GET', token, headers = {}, body } = {}) => entry.fetch(new Request(origin + path, {
  method, body, headers: { Host: 'karuta.invalid', ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...headers },
}), env);

test('a trial, loopback or incomplete configuration never serves', async () => {
  for (const extra of [{ M4_B_TRIAL_ID: 'x' }, { M4_B_DIRECT_STOP: '1' }, { M4_B_TRIAL_PROFILE: 'head-to-head' },
    { LOCAL_HYAKUNIN_DECK: '1' }, { LOCAL_CLIENT_ORIGIN: 'http://127.0.0.1:8077' }, { HYAKUNIN_DECK: undefined },
    { M4_B_OPERATOR_AUDIENCE: 'game' }, { M4_B_OPERATOR_SUBJECT: '' }, { M4_B_ORIGIN: 'http://karuta.invalid' },
    { ASSETS: undefined }, { M4_B_ACCESS_JWKS: { keys: [] } }]) {
    const { env } = environment(extra);
    assert.equal(privateConfigured(env), false, JSON.stringify(Object.keys(extra)));
    assert.equal((await call(env, '/', { token: await jwt() })).status, 503);
  }
  assert.equal(privateConfigured(environment().env), true);
  assert.equal(datasetFor(environment().env), HYAKUNIN_VERSION);
  assert.equal(admissionName(environment().env), 'admission-private-v1');
  assert.equal(admissionName({}), 'admission-v1');
});

test('players need Access for the app and the battle API', async () => {
  const { env, log } = environment();
  assert.equal((await call(env, '/')).status, 401);
  assert.equal((await call(env, '/', { token: await jwt({ aud: ['ops'] }) })).status, 401);
  const page = await call(env, '/?join=1', { token: await jwt({ aud: ['ops', 'game'] }) });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  const hashed = await call(env, '/assets/index-abc.js', { token: await jwt() });
  assert.equal(hashed.headers.get('Cache-Control'), 'private, max-age=31536000, immutable');
  assert.equal((await call(env, '/fonts/klee-one/klee-one-600-001.woff2', { token: await jwt() })).status, 200);
  // The URL parser already resolves dot segments; anything left that is not a plain path is refused.
  for (const path of ['/.env', '/a//b', '/a/%00', '/a b', '/~user']) {
    assert.equal((await call(env, path, { token: await jwt() })).status, 404, path);
  }
  assert.deepEqual(log.filter(([kind]) => kind === 'asset').map(([, path]) => path), ['/', '/assets/index-abc.js', '/fonts/klee-one/klee-one-600-001.woff2']);
  assert.equal((await call(env, '/', { token: await jwt(), headers: { Host: 'else.invalid' } })).status, 404);
  const api = { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' } };
  assert.equal((await call(env, '/v1/rooms', { ...api, body: '{}' })).status, 401);
  assert.equal((await call(env, '/v1/rooms', { ...api, token: await jwt(), headers: { ...api.headers, Origin: 'https://else.invalid' }, body: '{}' })).status, 403);
  const created = await call(env, '/v1/rooms', { ...api, token: await jwt(), body: JSON.stringify({ protocolVersion: 1,
    datasetVersion: HYAKUNIN_VERSION, requestProof: 'b'.repeat(64), createRequestId: 'a'.repeat(32), settings: { capacity: 2 } }) });
  assert.equal(created.status, 201);
  const stale = await call(env, '/v1/rooms', { ...api, token: await jwt(), body: JSON.stringify({ protocolVersion: 1,
    datasetVersion: 'fiction-v1', requestProof: 'b'.repeat(64), createRequestId: 'c'.repeat(32), settings: { capacity: 2 } }) });
  assert.deepEqual([stale.status, (await stale.json()).code], [400, 'VERSION_MISMATCH']);
});

test('operator controls need the operator AUD, the pinned subject, POST and the exact origin', async () => {
  const { env, log } = environment();
  const ops = { method: 'POST', headers: { Origin: origin } };
  assert.equal((await call(env, '/_trial/stop', { ...ops, token: await jwt({ aud: ['game', 'ops'], sub: 'player' }) })).status, 403);
  assert.equal((await call(env, '/_trial/stop', { ...ops, token: await jwt({ aud: ['game'], sub: 'owner' }) })).status, 403);
  assert.equal((await call(env, '/_trial/stop', { token: await jwt({ aud: ['ops'], sub: 'owner' }) })).status, 404);
  assert.equal((await call(env, '/_trial/stop?x=1', { ...ops, token: await jwt({ aud: ['ops'], sub: 'owner' }) })).status, 404);
  assert.equal((await call(env, '/_trial/stop', { method: 'POST', headers: { Origin: 'https://else.invalid' }, token: await jwt({ aud: ['ops'], sub: 'owner' }) })).status, 404);
  assert.deepEqual(log, []);
  const owner = await jwt({ aud: ['game', 'ops'], sub: 'owner' });
  assert.equal((await call(env, '/_trial/status', { ...ops, token: owner })).status, 200);
  assert.equal((await call(env, '/_trial/stop', { ...ops, token: owner })).status, 202);
  assert.equal((await call(env, '/_trial/drain', { ...ops, token: owner })).status, 404);
  assert.equal((await call(env, '/_trial/arm', { ...ops, token: owner })).status, 202);
  assert.deepEqual(log, [['setMode', 'emergency'], ['setMode', 'open']]);
  const refused = environment({ refuseOpen: true });
  const response = await call(refused.env, '/_trial/arm', { ...ops, token: owner });
  assert.deepEqual([response.status, (await response.json()).code], [409, 'MODE_NOT_CHANGED']);
});

test('the operator page opens only for the operator and shows the counts', async () => {
  const { env, log } = environment();
  const status = { mode: 'open', activeRooms: 1, activeSeats: 2, roomsToday: 7, limits: { rooms: 10, seats: 40, dailyRooms: 40 } };
  const page = { ...env, ADMISSION: { getByName: () => ({ operatorStatus: async () => status }) },
    BANZUKE: { getByName: () => ({ operatorCounts: async () => ({ week: 3, lastWeek: 0, needed: 5, days: {} }) }) } };
  for (const claims of [{ aud: ['game', 'ops'], sub: 'player' }, { aud: ['game'], sub: 'owner' }]) {
    assert.equal((await call(page, '/_trial/status', { token: await jwt(claims) })).status, 403);
  }
  assert.equal((await call(page, '/_trial/status')).status, 403);
  const owner = await jwt({ aud: ['ops'], sub: 'owner' });
  assert.equal((await call(page, '/_trial/status?x=1', { token: owner })).status, 404);
  const opened = await call(page, '/_trial/status', { token: owner });
  assert.equal(opened.status, 200);
  assert.match(opened.headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.equal(opened.headers.get('Cache-Control'), 'no-store');
  const html = await opened.text();
  for (const text of ['あと2台で開始', '受付中', '鍵を登録すると']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('<script'));
  assert.equal((await call(env, '/_trial/status', { token: owner })).status, 503);
  assert.match(await (await call({ ...page, KOTEN_STATS_KEY: '{' }, '/_trial/status', { token: owner })).text(), /読み込めませんでした/);
  assert.deepEqual(log, []);
});

test('the operator page adds up the year and draws only the last 28 days', async () => {
  const { adminPage } = await import('./private/admin-page.mjs');
  const html = adminPage({ now: Date.parse('2026-12-23T03:00:00Z'), status: { mode: 'open', activeRooms: 0, roomsToday: 0, limits: {} },
    battle: { week: 5, lastWeek: 0, needed: 5, days: { '2026-12-23': { kanaDevices: 12, kanaViews: 34, kanaAnswers: 56, kanaConversions: 78, kanaImages: 9, conjDevices: 21, conjViews: 43, conjAnswers: 65 } } },
    app: { devices: 31, days: { '2026-03-01': { devices: 1, views: 1000, answers: 7 }, '2026-12-22': { devices: 2, views: 234, answers: 8 } } } });
  assert.match(html, /1,234<small>回/);
  assert.match(html, /直近|234回/);
  assert.ok(html.includes('aria-label="12/22　234回"') && !html.includes('1,000回"'));
  assert.ok(html.includes('公開中'));
  assert.ok(!/<script|javascript:|\son[a-z]+=/i.test(html), 'the page forbids scripts, so it must not need one');
  for (const text of ['変体仮名メーカー', '12<small>台', '34<small>回', '56<small>問', '今日変換した数', '78<small>回', 'aria-label="12/23　78回"', '今日画像の保存', 'aria-label="12/23　9回"', 'aria-label="12/23　34回"', '古典文法活用ノート', '21<small>台', '43<small>回', '65<small>問', 'aria-label="12/23　43回"', '<strong>12/23（水）</strong>', '<section id="conj">', 'href="#vintage-kana"']) assert.ok(html.includes(text), text);
});

test('the app statistics are read with the key, added up a day, and kept for ten minutes', async () => {
  const { appStats } = await import('./private/app-stats.mjs');
  const pem = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  const env = { KOTEN_STATS_KEY: JSON.stringify({ project_id: 'demo', client_email: 'a@b.invalid', private_key: '-----BEGIN PRIVATE KEY-----\n' + pem + '\n-----END PRIVATE KEY-----\n' }) };
  const row = (clientNumber, localDate, pageViews, product = 'hyakunin') => ({ document: { fields: { clientNumber: { stringValue: clientNumber },
    localDate: { stringValue: localDate }, product: { stringValue: product }, pageViews: { integerValue: String(pageViews) }, attemptCount: { integerValue: '4' } } } });
  const asked = [];
  const fetcher = async (url, init) => {
    asked.push(url);
    if (url.includes('oauth2')) return Response.json({ access_token: 't' });
    assert.equal(init.headers.Authorization, 'Bearer t');
    return Response.json(init.body.includes('stats_days_test') ? [row('x', '2026-12-01', 2), row('y', '2026-12-01', 3), row('x', '2026-12-02', 1), row('z', '2026-12-02', 9, 'kanazukai')] : [{ readTime: 'now' }]);
  };
  const expected = { devices: 2, days: { '2026-12-01': { devices: 2, views: 5, answers: 8 }, '2026-12-02': { devices: 1, views: 1, answers: 4 } } };
  assert.deepEqual(await appStats(env, '2026-12-01', 0, fetcher), expected);
  assert.deepEqual(await appStats(env, '2026-12-01', 599_999, fetcher), expected);
  assert.equal(asked.length, 3);
  await assert.rejects(appStats(env, '2026-12-01', 700_000, async () => new Response('', { status: 403 })));
  assert.equal(await appStats({}, '2026-12-01'), null);
});

test('operator status reports counts and today\'s rooms without identifiers', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: () => null, setAlarm() {}, sync() {},
  };
  const admission = new AdmissionDO({ storage }, { HYAKUNIN_DECK: 'full', ROOM: { getByName: () => ({ admissionStatus: async () => null }) } });
  admission.now = () => DAY_MS * 3;
  const created = await admission.dispatch('create', { createRequestId: 'a'.repeat(32), requestProof: 'b'.repeat(64), settings: { capacity: 2 } }, origin);
  assert.equal(created.status, 200);
  const status = await admission.operatorStatus();
  assert.deepEqual({ ...status, limits: undefined }, { mode: 'open', activeRooms: 1, activeSeats: 2, roomsToday: 1, limits: undefined });
  assert.ok(!JSON.stringify(status).includes(created.body.roomId));
  const trial = new AdmissionDO({ storage }, { M4_B_TRIAL_ID: 'x', ROOM: { getByName: () => ({}) } });
  assert.throws(() => trial.operatorStatus());
});

test('in the private service the room number seats a player directly, and wrong guesses run out', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: () => null, setAlarm() {}, sync() {},
  };
  const room = { getByName: () => ({ admissionStatus: async () => null }) };
  const hex = (digit, length) => digit.repeat(length);
  let clock = DAY_MS * 3;
  const admission = new AdmissionDO({ storage }, { HYAKUNIN_DECK: 'full', ROOM: room });
  admission.now = () => clock;
  const created = await admission.dispatch('create', { createRequestId: hex('a', 32), requestProof: hex('b', 64), settings: { capacity: 2 } }, origin);
  const { code } = created.body;
  assert.match(code, /^\d{6}$/);
  const join = (digits, n) => admission.dispatch('join', { code: digits, joinRequestId: n.toString(16).padStart(32, '0'), requestProof: hex('c', 64) }, origin);
  const seated = await join(code, 1);
  assert.equal(seated.status, 200);
  assert.equal(seated.body.seat, 2);
  assert.ok(seated.body.ticket);
  assert.deepEqual([(await join(code, 2)).status, (await join(code, 2)).body.code], [409, 'ROOM_FULL']);
  // Each guess is a different number, so only the shared budget can stop them.
  const wrong = (i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, '0');
  const statuses = [];
  for (let i = 0; i < 31; i++) statuses.push((await join(wrong(i), 100 + i)).status);
  assert.deepEqual(statuses, [...Array(30).fill(404), 429]);
  // The right passphrase is refused too while the shared budget is spent, and it refills.
  assert.equal((await join(code, 3)).status, 429);
  clock += 60_000;
  assert.notEqual((await join(code, 4)).status, 429);

  // Outside the private service a room number still needs the host's approval.
  const db2 = new DatabaseSync(':memory:');
  t.after(() => db2.close());
  const storage2 = { ...storage, sql: { exec(query, ...args) { const rows = db2.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db2.exec('BEGIN'); try { const result = run(); db2.exec('COMMIT'); return result; } catch (error) { db2.exec('ROLLBACK'); throw error; } } };
  const publicAdmission = new AdmissionDO({ storage: storage2 }, { ROOM: room });
  publicAdmission.now = () => clock;
  const other = await publicAdmission.dispatch('create', { createRequestId: hex('d', 32), requestProof: hex('e', 64), settings: { capacity: 2 } }, origin);
  const pending = await publicAdmission.dispatch('join', { code: other.body.code, joinRequestId: hex('f', 32), requestProof: hex('c', 64) }, origin);
  assert.deepEqual([pending.status, pending.body.status], [202, 'PENDING_APPROVAL']);
});

test('in public play anyone opens the app and plays, named only by a network digest', async () => {
  const { env, log } = environment({ KARUTA_PUBLIC: 'open' });
  const clients = [];
  const admission = env.ADMISSION.getByName();
  admission.dispatch = async (action, body, from, client) => { clients.push(client); return { status: 201, body: { ok: true } }; };
  assert.equal((await call(env, '/')).status, 200);
  const picture = await call(env, '/karuta/f1s1_001.jpg');
  assert.equal(picture.headers.get('Cache-Control'), 'private, max-age=604800');
  // The operator paths keep their own Access check.
  assert.equal((await call(env, '/_trial/status', { method: 'POST', headers: { Origin: origin } })).status, 403);
  const api = { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' } };
  const body = JSON.stringify({ protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION, requestProof: 'b'.repeat(64),
    createRequestId: 'a'.repeat(32), settings: { capacity: 2 } });
  assert.equal((await call(env, '/v1/rooms', { ...api, body })).status, 400);
  assert.equal((await call(env, '/v1/rooms', { ...api, headers: { ...api.headers, Origin: 'https://else.invalid', 'CF-Connecting-IP': '192.0.2.1' }, body })).status, 403);
  assert.equal((await call(env, '/v1/rooms', { ...api, headers: { ...api.headers, 'CF-Connecting-IP': '192.0.2.1' }, body })).status, 201);
  assert.match(clients[0], /^[0-9a-f]{32}$/);
  assert.ok(!log.some(([kind]) => kind === 'setMode'));
  // One IPv6 /64 is one client; different addresses are different clients.
  assert.equal(await clientKey('2001:db8:0:1::5'), await clientKey('2001:0db8:0000:0001:ffff::9'));
  assert.notEqual(await clientKey('2001:db8:0:1::5'), await clientKey('2001:db8:0:2::5'));
  assert.notEqual(await clientKey('192.0.2.1'), await clientKey('192.0.2.2'));
  assert.equal(await clientKey(''), null);
  // Without the switch the app still needs Access.
  assert.equal((await call(environment({ KARUTA_PUBLIC: 'yes' }).env, '/')).status, 401);
});

test('in public play each network client has its own budgets for rooms and wrong passphrases', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: () => null, setAlarm() {}, sync() {},
  };
  const room = { getByName: () => ({ admissionStatus: async () => null }) };
  let clock = DAY_MS * 3;
  const admission = new AdmissionDO({ storage }, { HYAKUNIN_DECK: 'full', KARUTA_PUBLIC: 'open', ROOM: room });
  admission.now = () => clock;
  const [alice, bob] = ['1'.repeat(32), '2'.repeat(32)];
  const id = (n) => n.toString(16).padStart(32, '0');
  const create = (n, client) => admission.dispatch('create', { createRequestId: id(n), requestProof: 'b'.repeat(64), settings: { capacity: 2 } }, origin, client);
  assert.deepEqual([(await create(1)).status, (await create(1)).body.code], [400, 'INVALID_REQUEST']);
  const made = [];
  for (let i = 0; i < 7; i++) made.push(await create(10 + i, alice));
  assert.deepEqual(made.map(({ status }) => status), [...Array(6).fill(200), 429]);
  assert.equal((await create(30, bob)).status, 200);
  const codes = new Set(made.filter(({ status }) => status === 200).map(({ body }) => body.code));
  let probe = 0;
  const wrong = () => { do probe++; while (codes.has(String(probe).padStart(6, '0'))); return String(probe).padStart(6, '0'); };
  const join = (code, n, client) => admission.dispatch('join', { code, joinRequestId: id(1000 + n), requestProof: 'c'.repeat(64) }, origin, client);
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await join(wrong(), i, alice)).status);
  assert.deepEqual(statuses, [...Array(10).fill(404), 429]);
  // Another client is not held back, and Alice's budget refills over ten minutes.
  assert.equal((await join(wrong(), 50, bob)).status, 404);
  clock += 60_000;
  assert.equal((await join(wrong(), 51, alice)).status, 404);
  assert.equal((await join(made[0].body.code, 52, alice)).status, 429);
  clock += 60_000;
  assert.equal((await join(made[0].body.code, 53, alice)).status, 200);
});

test('a room may carry one or two CPUs beside two people, and the room is told which', async (t) => {
  const { env } = environment({ KARUTA_PUBLIC: 'open' });
  const sent = [];
  env.ADMISSION.getByName().dispatch = async (action, body) => { sent.push(body.settings); return { status: 201, body: { ok: true } }; };
  const api = { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' } };
  const create = (settings, n) => call(env, '/v1/rooms', { ...api, body: JSON.stringify({ protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION,
    requestProof: 'b'.repeat(64), createRequestId: n.toString(16).padStart(32, '0'), settings }) });
  const one = [{ id: 'c010', level: 4 }];
  const two = [{ id: 'c010', level: 4 }, { id: 'c011', level: 4 }];
  assert.equal((await create({ capacity: 2, orientation: 'upright', cpus: one }, 1)).status, 201);
  assert.equal((await create({ capacity: 2, orientation: 'upright', cpus: two }, 2)).status, 201);
  assert.deepEqual(sent.map(({ cpus }) => cpus.length), [1, 2]);
  for (const [n, settings] of [
    [3, { capacity: 2, orientation: 'upright', cpus: [] }],
    [4, { capacity: 3, orientation: 'upright', cpus: two }],
    [5, { capacity: 2, orientation: 'upright', cpus: [...two, { id: 'c012', level: 4 }] }],
    [6, { capacity: 2, orientation: 'upright', cpus: [{ id: 'c010', level: 0 }] }],
    [7, { capacity: 2, orientation: 'upright', cpus: [{ id: 'c010', level: 4, name: 'x' }] }],
    [8, { capacity: 2, cpus: one }],
  ]) assert.equal((await create(settings, n)).status, 400, JSON.stringify(settings));

  // Admission keeps the CPUs and hands them to the room with the first ticket.
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...args) { const rows = db.prepare(query).all(...args); return { one: () => rows[0], toArray: () => rows }; } },
    transactionSync(run) { db.exec('BEGIN'); try { const result = run(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } },
    getAlarm: () => null, setAlarm() {}, sync() {},
  };
  const headers = [];
  const room = { getByName: () => ({ admissionStatus: async () => null,
    fetch: async (request) => { headers.push(Object.fromEntries(request.headers)); return new Response(null, { status: 409 }); } }) };
  const admission = new AdmissionDO({ storage }, { HYAKUNIN_DECK: 'full', ROOM: room });
  admission.now = () => DAY_MS * 3;
  const created = await admission.dispatch('create', { createRequestId: 'a'.repeat(32), requestProof: 'b'.repeat(64),
    settings: { capacity: 2, orientation: 'upright', cpus: one } }, origin);
  assert.equal(created.status, 200);
  const retried = await admission.dispatch('create', { createRequestId: 'a'.repeat(32), requestProof: 'b'.repeat(64),
    settings: { capacity: 2, orientation: 'upright', cpus: two } }, origin);
  assert.notEqual(retried.status, 200);
  await admission.fetch(new Request('http://admission.internal/upgrade', { headers: { 'X-Origin': origin, 'X-Ticket': created.body.ticket } }));
  assert.deepEqual(headers.map((entry) => JSON.parse(entry['x-cpus'])), [one]);
  assert.equal(headers[0]['x-capacity'], '2');
});

test('the public Pages site may call the battle API in public play, and only there', async () => {
  const pages = 'https://pages.invalid';
  const { env } = environment({ KARUTA_PUBLIC: 'open', KARUTA_CLIENT_ORIGINS: pages });
  const seen = [];
  env.ADMISSION.getByName().dispatch = async (action, body, from) => { seen.push(from); return { status: 201, body: { ok: true } }; };
  const body = JSON.stringify({ protocolVersion: 1, datasetVersion: HYAKUNIN_VERSION, requestProof: 'b'.repeat(64),
    createRequestId: 'a'.repeat(32), settings: { capacity: 2 } });
  const api = (from) => ({ method: 'POST', body, headers: { Origin: from, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' } });
  const created = await call(env, '/v1/rooms', api(pages));
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('Access-Control-Allow-Origin'), pages);
  assert.deepEqual(seen, [pages]);
  const preflight = await call(env, '/v1/rooms', { method: 'OPTIONS', headers: { Origin: pages, 'CF-Connecting-IP': '192.0.2.1' } });
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), pages);
  assert.equal((await call(env, '/v1/rooms', api('https://else.invalid'))).status, 403);
  // Operator controls never take another site's origin.
  assert.equal((await call(env, '/_trial/status', { method: 'POST', headers: { Origin: pages } })).status, 404);
  // Behind Access, another site is refused before the login check.
  const closed = environment({ KARUTA_CLIENT_ORIGINS: pages }).env;
  assert.equal((await call(closed, '/v1/rooms', api(pages))).status, 403);
  // A malformed list means the configuration was assembled by mistake.
  assert.equal(privateConfigured(environment({ KARUTA_CLIENT_ORIGINS: 'http://pages.invalid' }).env), false);
  assert.equal(privateConfigured(environment({ KARUTA_CLIENT_ORIGINS: pages + '/' }).env), false);
  assert.equal(privateConfigured(environment({ KARUTA_CLIENT_ORIGINS: pages + ',https://two.invalid' }).env), true);
});
