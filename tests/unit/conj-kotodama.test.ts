import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from '../../conj/kotodama-release/reward-policy.mjs';
import * as series from '../../conj/kotodama-release/series-catalog.mjs';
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
test('conj cards: the first release offers 256 cards (basic, form and R)', () => {
  const { cards } = series.buildSeries();
  const kinds = (kind: string, rank?: string) => cards.filter((c: any) => c.kind === kind && (!rank || c.rank === rank)).length;
  assert.equal(kinds('basic'), 28);
  assert.equal(kinds('form'), 144);
  assert.equal(kinds('variant', 'R'), 84);
});
