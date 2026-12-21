import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { unstable_startWorker } from 'wrangler';
import WebSocket from 'ws';

const candidate = new URL('../wrangler.m4b-isolated.jsonc', import.meta.url);
const host = 'app007-m4b.invalid';
const origin = 'https://' + host;
const issuer = 'https://app007-team.invalid';
const audience = 'app007-test-audience';
const randomHex = (bytes) => randomBytes(bytes).toString('hex');
const createBody = () => ({
  protocolVersion: 1, datasetVersion: 'fiction-v1', createRequestId: randomHex(16),
  requestProof: randomHex(32), settings: { capacity: 4 },
});

async function start(t, accessVars) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'karuta-m4b-'));
  let worker;
  const sockets = new Set();
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    try {
      await worker?.dispose();
    } finally {
      const resolved = await realpath(root);
      assert.equal(dirname(resolved).toLowerCase(), parent.toLowerCase());
      await rm(resolved, { recursive: true, force: true, maxRetries: 5 });
    }
  });
  const cert = join(root, 'tls-cert.pem');
  const key = join(root, 'tls-key.pem');
  execFileSync(process.env.APP007_OPENSSL ?? 'openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-days', '1', '-subj', '/CN=' + host, '-addext', 'subjectAltName=DNS:' + host, '-keyout', key, '-out', cert],
  { stdio: 'ignore' });
  const config = JSON.parse(await readFile(candidate, 'utf8'));
  assert.deepEqual(config.routes, []);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.vars, { M4_B_ORIGIN: origin });
  config.main = fileURLToPath(new URL(config.main, candidate));
  Object.assign(config.vars, accessVars);
  const configFile = join(root, 'wrangler.json');
  await writeFile(configFile, JSON.stringify(config));
  worker = await unstable_startWorker({ config: configFile, dev: {
    remote: false, server: { hostname: '127.0.0.1', port: 0, secure: true, httpsKeyPath: key, httpsCertPath: cert },
    origin: { secure: true }, persist: join(root, 'storage'), watch: false, inspector: false,
  } });
  await worker.ready;
  const url = await worker.url;
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.protocol, 'https:');
  const tls = { ca: await readFile(cert), servername: host };

  function headers({ assertion, requestHost = host, requestOrigin = origin }) {
    return {
      Host: requestHost, Origin: requestOrigin,
      ...(assertion ? { 'Cf-Access-Jwt-Assertion': assertion } : {}),
    };
  }

  function post(path, body, options = {}) {
    return new Promise((resolve, reject) => {
      const req = request(new URL(path, url), {
        ...tls, method: 'POST', headers: { ...headers(options), 'Content-Type': 'application/json' },
      }, async (res) => {
        try {
          let text = '';
          for await (const chunk of res) text += chunk;
          resolve({ status: res.statusCode, data: JSON.parse(text) });
        } catch (error) {
          reject(error);
        }
      });
      req.setTimeout(10_000, () => req.destroy(new Error('POST timed out')));
      req.on('error', reject);
      req.end(JSON.stringify(body));
    });
  }

  function open(ticket, options = {}) {
    const target = new URL(options.path ?? '/v1/ws', url);
    target.protocol = 'wss:';
    const socket = new WebSocket(target, ['karuta-v1', 'ticket.' + ticket],
      { ...tls, headers: headers(options), handshakeTimeout: 10_000 });
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    return new Promise((resolve, reject) => {
      const expected = options.expected ?? 101;
      const timer = setTimeout(() => reject(new Error('Expected a WSS snapshot or rejection')), 10_000);
      const finish = (error, result) => {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result);
      };
      socket.once('error', finish);
      socket.once('open', () => {
        if (expected !== 101) finish(new Error('Unexpected WSS upgrade'));
      });
      socket.on('message', (raw) => {
        const message = JSON.parse(raw.toString());
        if (message.type === 'SNAPSHOT' && expected === 101) finish(null, { socket, snapshot: message });
      });
      socket.once('unexpected-response', (_request, response) => {
        response.resume();
        finish(response.statusCode === expected ? null : new Error('Unexpected WSS status ' + response.statusCode));
      });
    });
  }

  return { post, open, directHost: url.host };
}

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function signed(privateKey, claims = {}, protectedFields = {}) {
  const header = { alg: 'RS256', kid: 'fixture', ...protectedFields };
  const payload = { iss: issuer, aud: [audience], exp: Math.floor(Date.now() / 1000) + 600, ...claims };
  const input = encode(header) + '.' + encode(payload);
  return input + '.' + sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
}

test('isolated HTTPS/WSS requires declared host, origin, Access signature and seat credentials',
  { timeout: 120_000 }, async (t) => {
    const trusted = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const assertion = signed(trusted.privateKey);
    const accessVars = {
      M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_AUDIENCE: audience,
      M4_B_ACCESS_JWKS: { keys: [{ ...trusted.publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256' }] },
    };
    const { post, open, directHost } = await start(t, accessVars);
    const body = createBody();
    async function denied(options, status, code, path = '/v1/rooms') {
      const reply = await post(path, body, options);
      assert.deepEqual(reply, { status, data: { code } });
    }

    await denied({}, 401, 'ACCESS_REQUIRED');
    for (const invalid of [
      signed(other.privateKey),
      signed(trusted.privateKey, {}, { kid: 'unknown' }),
      signed(trusted.privateKey, {}, { alg: 'HS256' }),
      signed(trusted.privateKey, { iss: 'https://other.invalid' }),
      signed(trusted.privateKey, { aud: ['another-app'] }),
      signed(trusted.privateKey, { exp: 0 }),
      signed(trusted.privateKey, { nbf: Math.floor(Date.now() / 1000) + 600 }),
    ]) await denied({ assertion: invalid }, 401, 'ACCESS_REQUIRED');
    await denied({ assertion, requestOrigin: 'https://other.invalid' }, 403, 'INVALID_ORIGIN');
    await denied({ assertion, requestOrigin: '' }, 403, 'INVALID_ORIGIN');
    await denied({ assertion, requestHost: 'app007-other.invalid' }, 404, 'NOT_FOUND');
    await denied({ assertion, requestHost: directHost }, 404, 'NOT_FOUND');
    for (const path of ['/test/mode', '/v1/admin', '/local/rooms/sample/connect', '/v1/rooms?seat=1']) {
      await denied({ assertion }, 404, 'NOT_FOUND', path);
    }

    const { status, data: grant } = await post('/v1/rooms', body, { assertion });
    assert.equal(status, 200);
    assert.match(grant.invitation, /^[0-9a-f]{64}$/);
    assert.equal(grant.seat, 1);
    await open(grant.ticket, { expected: 401 });
    await open(grant.ticket, { assertion, requestOrigin: 'https://other.invalid', expected: 403 });
    await open(grant.ticket, { assertion, requestHost: directHost, expected: 404 });
    await open(grant.ticket, { assertion, path: '/test/mode', expected: 404 });
    const first = await open(grant.ticket, { assertion });
    assert.equal(first.socket.protocol, 'karuta-v1');
    assert.equal(first.snapshot.payload.phase, 'LOBBY');
    assert.deepEqual(first.snapshot.payload.connectedSeats, [1]);
    first.socket.terminate();
    await open(grant.ticket, { assertion, expected: 403 });

    const resumeBody = { roomId: grant.roomId, resumeSecret: grant.resumeSecret };
    assert.equal((await post('/v1/resume', resumeBody)).status, 401);
    const resumed = await post('/v1/resume', resumeBody, { assertion });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.data.roomId, grant.roomId);
    assert.equal(resumed.data.seat, grant.seat);
    assert.equal(resumed.data.expiresAt, grant.expiresAt);
    const second = await open(resumed.data.ticket, { assertion });
    assert.equal(second.snapshot.matchId, first.snapshot.matchId);
    assert.deepEqual(second.snapshot.payload.connectedSeats, [1]);
  });

test('isolation candidate with no Access settings stays closed', { timeout: 60_000 }, async (t) => {
  const { post } = await start(t, {});
  assert.deepEqual(await post('/v1/rooms', createBody(), { assertion: 'e30.e30.AA' }),
    { status: 401, data: { code: 'ACCESS_REQUIRED' } });
});
