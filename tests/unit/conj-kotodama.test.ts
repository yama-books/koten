import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from '../../conj/kotodama-release/reward-policy.mjs';
import * as series from '../../conj/kotodama-release/series-catalog.mjs';
import { absorbAnswers, applyReleaseAnswer, exampleReady } from '../../conj/kotodama-release/reward-bridge.mjs';
import { phraseLines } from '../../conj/kotodama-release/card-detail.mjs';
import { readFileSync } from 'node:fs';
import * as tips from '../../conj/kotodama-release/tip-shells.mjs';

test('conj cards: the reward policy self checks pass', () => {
  const result = policy.runChecks();
  assert.ok(result.passed > 0);
});
test('conj cards: the series catalog self checks pass', () => {
  assert.ok(series.runChecks());
});
test('conj cards: knowledge-card slots self checks pass, and no slot is awarded without approved text', () => {
  assert.ok(tips.runChecks());
  assert.equal(tips.compileTips(tips.SLOTS, tips.GRAMMAR, []).cards.length, 0);
});
test('conj cards: 284 cards are offered (basic, form, R and example)', () => {
  const { cards } = series.buildSeries();
  const kinds = (kind: string, rank?: string) => cards.filter((c: any) => c.kind === kind && (!rank || c.rank === rank)).length;
  assert.equal(kinds('basic'), 28);
  assert.equal(kinds('form'), 144);
  assert.equal(kinds('variant', 'R'), 84);
  assert.equal(kinds('example', 'SR'), 28);
});
test('conj cards: each auxiliary has one example card, with an audited meaning, a translation and a phrase cut from the example', () => {
  const records = (name: string) => JSON.parse(readFileSync(new URL(`../../conj/data/${name}.json`, import.meta.url), 'utf8')).records;
  const examples = records('aux-examples'), meanings = records('aux-example-meanings'), translations = records('aux-example-translations');
  const cards = series.buildSeries().cards.filter((c: any) => c.kind === 'example');
  assert.equal(cards.length, 28);
  for (const card of cards as any[]) {
    const byId = (list: any[]) => list.find((r) => r.id === card.exampleId);
    const example = byId(examples);
    assert.equal(example?.itemId, card.grammarId, card.cardId);
    assert.equal(byId(meanings)?.status, 'audited', card.cardId);
    assert.notEqual(byId(meanings)?.confidence, '要確認', card.cardId);
    assert.ok(byId(translations)?.text, card.cardId);
    const lines = phraseLines(card, example);
    assert.ok(lines, `${card.cardId}: the phrase is not in the example, or misses the target`);
    assert.equal(lines.map((line: string[]) => line[1]).join(''), example.target, card.cardId);
    assert.deepEqual(lines.map((line: string[]) => line.join('')), card.lines, card.cardId);
  }
  assert.ok(cards.every((c: any) => c.rank === 'SR'));
});
const emptyState = () => ({ version: 1, policyVersion: 'policy-v1', counts: {}, total: 0, seen: {}, milestones: {}, inventory: {}, packs: {} }) as any;
const offered = series.buildSeries().cards.map((c: any) => ({ ...c, eligible: c.kind !== 'complete' && !(c.legacy && c.rank === 'N') }));
const tableAnswer = (id: string, at: string, correct = true) => ({ id, at, delta: { total: 1, ...(correct ? { correct: 1 } : {}), slots: { 'keri:main:2': correct ? { c: 1 } : { w: 1 } } }, recent: '1', quizEvents: [] });
const quizAnswer = (id: string, at: string, quizMode: string, correct = true) => ({ id, at, delta: { quiz: {} }, recent: '1', quizEvents: [{ itemId: 'keri', quizMode, correct }] });
test('conj cards: study modes come from every synced answer, old ones included, and only from right ones', () => {
  const from = (...events: any[]) => absorbAnswers(emptyState(), events, offered).release;
  assert.equal(exampleReady(from(tableAnswer('a', '2026-10-01T00:00:00.000Z'), quizAnswer('b', '2026-10-02T00:00:00.000Z', 'form')), 'keri'), true);
  assert.equal(exampleReady(from(tableAnswer('a', '2026-10-01T00:00:00.000Z'), quizAnswer('b', '2026-10-02T00:00:00.000Z', 'form', false)), 'keri'), false);
  assert.equal(exampleReady(from(quizAnswer('a', '2026-10-01T00:00:00.000Z', 'form'), quizAnswer('b', '2026-10-02T00:00:00.000Z', 'form')), 'keri'), false);
  // Old answers may already have been spent on cards that carry no answer ID.
  assert.deepEqual(from(tableAnswer('a', '2026-10-01T00:00:00.000Z')).credits, {});
  const verb = { ...quizAnswer('v', '2027-02-01T00:00:00.000Z', 'form'), quizEvents: [{ itemId: 'fuku', quizMode: 'form', correct: true }] };
  const state = emptyState();
  assert.equal(absorbAnswers(state, [verb], offered), state, '用言の解答では何も変わらない');
});
test('conj cards: answers from another device count once toward the next card, minus what they were spent on', () => {
  const at = (n: number) => `2027-02-01T00:00:0${n}.000Z`;
  const events = [quizAnswer('e1', at(1), 'form'), quizAnswer('e2', at(2), 'form'), tableAnswer('e3', at(3)), tableAnswer('e4', at(4), false), quizAnswer('e5', at(5), 'type')];
  const state = { ...emptyState(), inventory: { 'keri:N:0': { total: 1, earned: 0, pack: 0, by: 'e1' }, 'keri:v2:terminal': { total: 1, earned: 0, pack: 0, by: 'e3' } } };
  const once = absorbAnswers(state, events, offered);
  assert.deepEqual([once.release.graded, once.release.lastGrant, once.release.credits, once.release.sinceRare], [5, 3, { keri: 1 }, { keri: 1 }]);
  assert.equal(absorbAnswers(once, events, offered), once, 'もう一度取り込んでも変わらない');
  assert.equal(absorbAnswers(emptyState(), [events[0]], offered, new Set(['e1'])).release, undefined, '抽選待ちの解答は、ここでは数えない');
  // 自分の端末で解いて数えた分は、同期で戻ってきても数えない。
  const own = applyReleaseAnswer(emptyState(), { id: 'e1', saved: true, grammarId: 'keri', scope: 'free', allowedIds: ['keri'], mode: 'example', study: 'form', questionKey: 'q', correct: true, rewardEligible: true }, offered).state;
  assert.equal(own.inventory['keri:N:0'].by, 'e1');
  assert.equal(absorbAnswers(own, [events[0]], offered), own);
});
