import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { HYAKUNIN_POEM_IDS, KIMARIJI_LENGTHS, READING_UNIT_MS, readAtFor } from '../../services/karuta-battle/hyakunin-deck.mjs';

const poems = JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8'));
const cards = makeCards(poems);

test('the battle server keeps the same deciding-letter count as the app, poem by poem', () => {
  assert.equal(KIMARIJI_LENGTHS.length, HYAKUNIN_POEM_IDS.length);
  const lengths = new Map(cards.map((card) => [card.poem.poemId, card.length]));
  assert.deepEqual(HYAKUNIN_POEM_IDS.map((id) => lengths.get(id)), [...KIMARIJI_LENGTHS].map(Number));
});

test('the deciding letter is timed as the room screen shows it: one letter per unit from the start', () => {
  assert.equal(readAtFor('p018'), 0);
  assert.equal(readAtFor('p011'), 5 * READING_UNIT_MS);
  assert.throws(() => readAtFor('p101'), RangeError);
});

test('the whole upper verse shows inside one round', () => {
  const longest = Math.max(...cards.map((card) => card.lines.flat().length));
  assert.ok(longest * READING_UNIT_MS < 10_000);
});
