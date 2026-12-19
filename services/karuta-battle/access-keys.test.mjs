import test from 'node:test';
import assert from 'node:assert/strict';
import { REFRESH_MS, resetAccessKeys, withAccessKeys } from './private/access-keys.mjs';

const issuer = 'https://team-one.cloudflareaccess.com';
const token = (kid) => Buffer.from(JSON.stringify({ alg: 'RS256', kid })).toString('base64url') + '.e30.sig';
const key = (kid) => ({ kty: 'RSA', kid, n: 'AQAB', e: 'AQAB' });
const env = { M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_JWKS: { keys: [key('pinned')] } };

test('pinned keys need no network; a rotated key is fetched once from the pinned issuer only', async () => {
  resetAccessKeys();
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'error');
    return Response.json({ keys: [key('rotated'), { kty: 'EC', kid: 'ec' }, 'junk'] });
  };
  assert.equal(await withAccessKeys(env, token('pinned'), { fetcher }), env);
  const rotated = await withAccessKeys(env, token('rotated'), { fetcher, now: 1_000 });
  assert.deepEqual(rotated.M4_B_ACCESS_JWKS.keys.map(({ kid }) => kid), ['pinned', 'rotated']);
  assert.deepEqual(calls, [issuer + '/cdn-cgi/access/certs']);
  await withAccessKeys(env, token('rotated'), { fetcher, now: 2_000 });
  // An unknown kid cannot make every request reach the network.
  await withAccessKeys(env, token('bogus'), { fetcher, now: 3_000 });
  assert.equal(calls.length, 1);
  await withAccessKeys(env, token('bogus'), { fetcher, now: 1_000 + REFRESH_MS });
  assert.equal(calls.length, 2);
});

test('a non-Access issuer, a failed fetch or a malformed token never adds keys', async () => {
  resetAccessKeys();
  let calls = 0;
  const fetcher = async () => { calls++; throw new Error('offline'); };
  for (const issuerValue of ['https://evil.example', 'http://team-one.cloudflareaccess.com', 'https://a.cloudflareaccess.com.evil']) {
    const other = { ...env, M4_B_ACCESS_ISSUER: issuerValue };
    assert.equal(await withAccessKeys(other, token('rotated'), { fetcher }), other);
  }
  assert.equal(calls, 0);
  for (const bad of [null, '', 'x', '%%%.e30.sig', 'a'.repeat(9000)]) assert.equal(await withAccessKeys(env, bad, { fetcher }), env);
  const failed = await withAccessKeys(env, token('rotated'), { fetcher, now: 0 });
  assert.deepEqual(failed.M4_B_ACCESS_JWKS.keys.map(({ kid }) => kid), ['pinned']);
  assert.equal(calls, 1);
});
