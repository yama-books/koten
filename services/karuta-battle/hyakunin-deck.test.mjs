import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { drawHyakuninDeck, HYAKUNIN_DECK_SIZE, HYAKUNIN_POEM_IDS, HYAKUNIN_READING_HASH, HYAKUNIN_VERSION } from './hyakunin-deck.mjs';

test('the pinned reading hash matches the bundled poems', () => {
  const data = JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8'));
  const poems = Array.isArray(data) ? data : data.poems;
  assert.deepEqual(poems.map(({ poemId }) => poemId), HYAKUNIN_POEM_IDS);
  const rows = poems.map(({ poemId, reading }) => [poemId, reading.modern.ku, reading.historical.ku]);
  assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'), HYAKUNIN_READING_HASH);
  assert.equal(HYAKUNIN_VERSION, 'hyakunin-v1-' + HYAKUNIN_READING_HASH);
});

test('a drawn deck has distinct known poems', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const deck = drawHyakuninDeck();
    assert.equal(deck.length, HYAKUNIN_DECK_SIZE);
    assert.equal(new Set(deck).size, deck.length);
    assert.ok(deck.every((id) => HYAKUNIN_POEM_IDS.includes(id)));
    deck.forEach((id) => seen.add(id));
  }
  assert.equal(seen.size, 100);
  assert.throws(() => drawHyakuninDeck(0), RangeError);
  assert.throws(() => drawHyakuninDeck(101), RangeError);
});
