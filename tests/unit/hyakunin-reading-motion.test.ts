import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { advance, createMissionQuestion, makeCards, readableUpper } from '../../packages/hyakunin/src/karuta/engine.ts';
import { readingMotionMs } from '../../packages/hyakunin/src/karuta/reading-motion.ts';
const cards = makeCards(parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8'))));
const board = [cards[0], cards[78]];
const date = '2026-11-28T00:00:00.000Z';
const timer = (game: ReturnType<typeof createMissionQuestion>, now: number) => advance(game, { type: 'timer', now, date });

test('display duration follows approved 560 / 780 curve independently of the gate', () => {
  assert.equal(readingMotionMs(560), 780);
  assert.equal(readingMotionMs(400), 557);
  assert.equal(readingMotionMs(800), 1020);
});
test('decorative fade leaves the existing mission readable threshold intact', () => {
  const initial = createMissionQuestion(board, board[0], 'motion', 0, false);
  assert.equal(initial.fadeMs, 0);
  const first = timer(initial, 0);
  assert.equal(first.shown, 1);
  assert.equal(readableUpper(first, 0), 1);
  const second = timer(first, 560);
  assert.equal(second.shown, 2);
  assert.equal(readableUpper(second, 560), 2);
});
