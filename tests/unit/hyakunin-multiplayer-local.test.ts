import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { localBattleEndpoint, privateBattleEndpoint } from '../../packages/hyakunin/src/karuta/multiplayer-local.ts';
import { LOCAL_POEM_IDS, LOCAL_READING_HASH, LOCAL_HYAKUNIN_VERSION } from '../../services/karuta-battle/hyakunin-local.mjs';

test('invitation mode requires an explicit loopback page and an origin-only loopback endpoint', () => {
  const local = new URL('http://127.0.0.1:8077/#karuta-invite=');
  const endpoint = 'http://127.0.0.1:8798';
  assert.equal(localBattleEndpoint(undefined, endpoint, local), null);
  assert.equal(localBattleEndpoint('0', endpoint, local), null);
  assert.equal(localBattleEndpoint('1', endpoint, local), endpoint);
  for (const page of ['https://127.0.0.1:8077', 'http://localhost:8077', 'https://example.test']) {
    assert.equal(localBattleEndpoint('1', endpoint, new URL(page)), null);
  }
  for (const target of ['https://127.0.0.1:8798', 'http://example.test', endpoint + '/test',
    endpoint + '/?query=1', endpoint + '/#fragment', 'http://user@127.0.0.1:8798']) {
    assert.equal(localBattleEndpoint('1', target, local), null);
  }
});

test('the private build uses its own origin, or the named HTTPS Worker origin on another site', () => {
  const pages = new URL('https://pages.invalid/koten/100/');
  const worker = 'https://battle.invalid';
  assert.equal(privateBattleEndpoint('private', new URL('https://battle.invalid/')), worker);
  assert.equal(privateBattleEndpoint('private', pages, worker), worker);
  assert.equal(privateBattleEndpoint(undefined, pages, worker), null);
  assert.equal(privateBattleEndpoint('private', new URL('http://pages.invalid/'), worker), null);
  for (const target of ['http://battle.invalid', worker + '/v1', worker + '/?q=1', worker + '/#x', 'https://u@battle.invalid', 'not a url']) {
    assert.equal(privateBattleEndpoint('private', pages, target), null);
  }
});

test('the fixture fingerprint matches the selected readings in the existing generated data', () => {
  const poems = JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8'));
  const rows = LOCAL_POEM_IDS.map((id) => {
    const poem = poems.find(({ poemId }: { poemId: string }) => poemId === id);
    return [id, poem.reading.modern.ku, poem.reading.historical.ku];
  });
  const hash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(hash, LOCAL_READING_HASH);
  assert.equal(LOCAL_HYAKUNIN_VERSION, 'hyakunin-local-' + hash);
});
