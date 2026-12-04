import test from 'node:test';
import assert from 'node:assert/strict';
import { integratedPoemScore, integratedText, supportLayers, SUPPORT_WEIGHT } from '../../../packages/shared/src/domain/mastery/integrate.ts';
import { masteryDisplay } from '../../../packages/shared/src/domain/mastery/color.ts';
import { computeMastery } from '../../../packages/shared/src/domain/mastery/compute.ts';
import { poemMastery } from '../../../packages/shared/src/domain/mastery/poem.ts';
import { numberedEvents } from './fixtures.ts';

/*
 * APP-007 習熟度相互加点。高帯の式 P2（採点の再裁定 Q8・2026-11-29）：T = M + 0.8·(K/100)·(100 − M)。
 * 統合は表示にだけ使う。受入 T1・T2。
 */
const grid = Array.from({ length: 21 }, (_, i) => i * 5);
const legacy = (m: number, k: number) => (m >= 80 ? m : m + 0.5 * k * (1 - m / 80));

test('integrate: 係数は 0.8', () => {
  assert.equal(SUPPORT_WEIGHT, 0.8);
});

test('integrate: K=0 なら従来の首の値と完全に一致する', () => {
  const events = [...numberedEvents('choice', 4), ...numberedEvents('choice', 2, 'p001:author')];
  const { scores } = computeMastery(events);
  assert.equal(integratedPoemScore(scores['p001:text']!, scores['p001:author']!, 0), poemMastery('p001', events, scores).score);
  for (const m of grid) for (const a of grid) assert.equal(integratedPoemScore(m, a, 0), m * 0.8 + a * 0.2);
});

test('integrate: T1 全数の性質（T≥M、単調、K=0 で T=M、旧式以上、かるただけ ≤80）', () => {
  for (let m = 0; m <= 100; m++) for (let k = 0; k <= 100; k++) {
    const t = integratedText(m, k);
    assert.ok(t >= m);
    assert.ok(t <= 100);
    if (m < 100) assert.ok(integratedText(m + 1, k) >= t);
    if (k < 100) assert.ok(integratedText(m, k + 1) >= t);
    if (k === 0) assert.equal(t, m);
    assert.ok(t >= legacy(m, k) - 1e-9);
  }
  for (let k = 0; k <= 100; k++) assert.ok(integratedText(0, k) <= 80);
});

test('integrate: かるただけの首は総合 64%、作者 100 でも 84% で 85 に届かない', () => {
  assert.equal(masteryDisplay(integratedPoemScore(0, 0, 100)).percent, 64);
  assert.equal(masteryDisplay(integratedPoemScore(0, 100, 100)).percent, 84);
  for (let k = 0; k <= 100; k++) assert.ok(integratedPoemScore(0, 100, k) < 85);
});

test('integrate: 2 層の帯（§12.3）。暗記が進むと淡い部分が濃い部分に置き換わる', () => {
  const rows = [[0, 64, 0, 64], [25, 68, 20, 48], [50, 72, 40, 32], [80, 76, 64, 12], [100, 80, 80, 0]];
  for (const [m, percent, memorized, support] of rows) {
    const layers = supportLayers(m!, 0, 100);
    assert.deepEqual([layers.percent, layers.memorized, layers.support], [percent, memorized, support]);
  }
  assert.deepEqual(supportLayers(30, 50, 0), { percent: 34, color: 'yellow', memorized: 34, support: 0, bothFull: false });
});

test('integrate: 両方満点の印は M=100 かつ K=100 のときだけ（Q10）。点数は変えない', () => {
  assert.equal(supportLayers(100, 0, 100).bothFull, true);
  assert.equal(supportLayers(99.9, 100, 100).bothFull, false);
  assert.equal(supportLayers(100, 100, 99).bothFull, false);
  assert.equal(supportLayers(100, 100, 100).percent, supportLayers(100, 100, 0).percent);
});
