import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * 記録画面の「全体の習熟度」の帯は、習熟度の色（灰・赤・黄・青・緑）で塗る（2026-12-01 利用者確認）。
 * 956d3e0 で凡例に合わせて藤色に上書きした退行を防ぐ。CSS の規則だけを見る軽い確認。
 */
const css = readFileSync(new URL('../../packages/hyakunin/src/styles.css', import.meta.url), 'utf8');

test('全体の帯は習熟度の段階ごとの色を持つ', () => {
  for (const level of ['gray', 'red', 'yellow', 'blue', 'green']) {
    assert.ok(css.includes(`.history-overall--${level} { color: var(--mastery-${level}); }`), level);
  }
});

test('全体の帯の色を藤色で上書きする規則がない', () => {
  const rules = css.match(/[^{}]*\{[^{}]*\}/g) ?? [];
  const bad = rules.filter((rule) => /\.history-overall(?![\w-])/.test(rule.split('{')[0]) && /color:\s*var\(--color-wisteria\)/.test(rule));
  assert.deepEqual(bad, []);
});
