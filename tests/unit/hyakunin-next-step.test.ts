import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStepCopy } from '../../packages/hyakunin/src/ui/components/next-step.ts';
import type { MemoryStepFacts } from '../../packages/hyakunin/src/ui/components/next-step.ts';

const memory = (text: number, author: number, textDaily = false, authorDaily = false): MemoryStepFacts =>
  ({ text, author, textDaily, authorDaily });

test('daily: distinguishes same-method cap from the actual daily cap', () => {
  const daily = nextStepCopy({ support: { K: 21, guidance: 'daily' } })!;
  assert.equal(daily.heading, 'かるたの当日上限達成');
  assert.match(daily.action, /別の日/);
  const stronger = nextStepCopy({ support: { K: 21, guidance: 'daily', strongerToday: true } })!;
  assert.equal(stronger.heading, '同じ取り方の当日上限達成');
  assert.match(stronger.action, /決まり字を習得する/);
  assert.doesNotMatch(stronger.action, /別の日/);
});
test('daily: combines verified caps and suggests one available mode', () => {
  assert.deepEqual(nextStepCopy({ memory: memory(90, 35, true), support: { K: 21, guidance: 'daily' } }), {
    heading: '本文・かるたの当日上限達成', action: '次は「作者」の問題です。',
  });
  const all = nextStepCopy({ memory: memory(90, 90, true, true), support: { K: 21, guidance: 'daily' } })!;
  assert.equal(all.heading, '本文・作者・かるたの当日上限達成');
  assert.match(all.action, /別の日/);
});
test('author first-90 cap is shown independently of text', () => {
  const copy = nextStepCopy({ memory: memory(35, 90, false, true) })!;
  assert.equal(copy.heading, '作者の当日上限達成');
  assert.match(copy.action, /歌本文/);
});
test('spaced: only label a daily achievement with confirmed error-free global evidence', () => {
  const support = { K: 85, guidance: 'spaced' } as const;
  assert.equal(nextStepCopy({ support })!.heading, 'かるたの別日確認');
  assert.equal(nextStepCopy({ support, karutaDay: { globalToday: true, errorToday: false } })!.heading, 'かるたの当日上限達成');
  assert.equal(nextStepCopy({ support, karutaDay: { globalToday: true, errorToday: true } })!.heading, 'かるたの別日確認');
  assert.doesNotMatch(nextStepCopy({ support, karutaDay: { globalToday: false, errorToday: false } })!.action, /別の日/);
});
test('ceiling guides to the next real mode, not the final karuta cap', () => {
  for (const cls of ['weak', 'assisted', 'select', 'board', 'selfKnown', 'selfHard'] as const) {
    const copy = nextStepCopy({ support: { K: 70, guidance: 'ceiling', ceilingClass: cls } })!;
    assert.match(copy.heading, /上限達成/);
    assert.notEqual(copy.heading, 'かるたの上限達成');
    assert.match(copy.action, /かるた|決まり字を習得する/);
    assert.doesNotMatch(copy.action, /手がかり/);
  }
});
test('full K and high text are different; no badge once all three are complete', () => {
  assert.equal(nextStepCopy({ memory: memory(85, 0), support: { K: 30, guidance: 'memorized' } })!.heading, '本文の習熟が進んでいます');
  assert.match(nextStepCopy({ memory: memory(85, 0), support: { K: 30, guidance: 'memorized' } })!.action, /作者/);
  assert.equal(nextStepCopy({ memory: memory(85, 0), support: { K: 100, guidance: 'memorized' } })!.heading, 'かるたの上限達成');
  assert.equal(nextStepCopy({ memory: memory(100, 100), support: { K: 100, guidance: 'memorized' } }), null);
  assert.equal(nextStepCopy({ support: { K: 12, guidance: null } }), null);
  assert.equal(nextStepCopy({}), null);
});

test('existing author recommendation is available without a karuta record', () => {
  assert.deepEqual(nextStepCopy({ memory: memory(100, 0) }), {
    heading: '本文の習熟度100%', action: '次は「作者」の問題です。',
  });
  assert.match(nextStepCopy({ memory: memory(100, 90, false, true) })!.action, /別の日/);
  assert.equal(nextStepCopy({ memory: memory(100, 100) }), null);
});
