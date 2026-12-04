import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { advance, createGame, currentCard, defaults, makeCards, reveal } from '../../packages/hyakunin/src/karuta/engine.ts';
import { captureRecallV03, restoreRecallV03, capturePracticeV03, restorePracticeV03, canSuspendPracticeV03,
  captureMissionV03, restoreMissionV03 } from '../../packages/hyakunin/src/karuta/resume-adapters-v03.ts';
import { missions } from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
const poems = JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')) as Poem[];
const cards = makeCards(poems);

test('recall restores the original group and repeat queue without revealing or writing a rating', () => {
  const pool = cards.slice(0, 6);
  const input = { pool, deck: [...pool.slice(0, 5), pool[0]], end: 5, originalCount: 5,
    position: 2, batchSize: 5, direction: 'prefix' as const, previewFirst: true,
    previewing: false, writing: false, hasUnsavedRating: false };
  const draft = captureRecallV03(input);
  const restored = restoreRecallV03(draft, cards);
  assert.deepEqual(restored.deck.map(c => c.poem.poemId), input.deck.map(c => c.poem.poemId));
  assert.equal(restored.saved, 2);
  assert.equal(restored.revealed, false);
  assert.equal(restored.batch.end, 5);
  assert.throws(() => captureRecallV03({ ...input, writing: true }));
  assert.throws(() => restoreRecallV03(draft, cards.slice(1)));
});
test('practice restores only authoritative committed attempts and does not resume old timing or promotion', () => {
  const settings = { ...defaults, start: 'immediate' as const, deal: false, reading: 'instant' as const };
  const game = reveal(createGame(cards.slice(0, 5), settings, 'all', 'round1', () => .5, 0, true), 100);
  assert.equal(canSuspendPracticeV03(game, false), false);
  const answered = advance(game, { type: 'tap', poemId: currentCard(game).poem.poemId, now: 110, date: '2026-11-30T00:00:00.000Z' });
  assert.equal(answered.phase, 'feedback');
  const records = answered.attempts.map(a => ({ ...a, settings, range: 'all' }));
  const draft = capturePracticeV03(answered, true, records, false);
  const restored = restorePracticeV03(draft, cards, records);
  assert.equal(restored.index, 1);
  assert.equal(restored.round.rated, false);
  assert.equal(restored.timingValid, false);
  assert.equal(restored.due, null);
  assert.equal(restored.phase, 'dealing');
  assert.deepEqual(restored.attempts.map(a => a.id), records.map(a => a.id));
  assert.deepEqual(restored.round.questions.map(c => c.poem.poemId), draft.questions);
  assert.throws(() => capturePracticeV03(answered, true, records, true));
  assert.throws(() => restorePracticeV03(draft, cards, []));
  assert.throws(() => restorePracticeV03(draft, cards, [...records, ...records]));
});
test('mission restores the same run ID only at safe lesson boundaries, not an exam', () => {
  const run = { id: 'run1', mission: missions[0], mode: 'lesson' as const,
    recent: [], recoveredAt: 0, recoveries: 0 };
  const draft = captureMissionV03(run, [], true, false);
  assert.equal(restoreMissionV03(draft, []).id, 'run1');
  assert.equal(restoreMissionV03(draft, []).mission.id, run.mission.id);
  assert.throws(() => captureMissionV03(run, [], false, false));
  assert.throws(() => captureMissionV03({ ...run, exam: true }, [], true, false));
  assert.throws(() => captureMissionV03({ ...run, mode: 'review' }, [], true, false));
  assert.throws(() => restoreMissionV03({ ...draft, curriculum: 'different' }, []));
});
