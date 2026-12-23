import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../../packages/shared/src/app-config.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
const manifest = JSON.parse(readFileSync(path.join(root, 'packages/hyakunin/src/data/generated/manifest.json'), 'utf8'));

/**
 * 憲章 §10: README・仕様・使い方・画面文言が一致すること、既知の制約を隠さないこと.
 * The counts below move whenever a ledger is approved, and nothing else notices.
 */
test('README states the question counts the build actually produces', () => {
  const blank = readme.match(/穴埋め \*\*(\d+) 問\*\*|穴埋め \*\*(\d+)\*\* 問|穴埋め (\d+) 問/)?.slice(1).find(Boolean);
  const author = readme.match(/作者 \*\*(\d+) 問\*\*|作者 \*\*(\d+)\*\* 問|作者 (\d+) 問/)?.slice(1).find(Boolean);
  assert.ok(blank, 'README が穴埋めの問題数を書いていない');
  assert.ok(author, 'README が作者の問題数を書いていない');
  assert.equal(Number(blank), manifest.counts.questionsBlank);
  assert.equal(Number(author), manifest.counts.questionsAuthor);
});

test('README does not hide a known limitation behind a blanket claim', () => {
  for (const phrase of ['完全対応', '完全に対応', 'すべての端末で動作']) {
    assert.equal(readme.includes(phrase), false, `README に「${phrase}」がある`);
  }
});

// 2026-12-23: 統計は `flushStats`（main.tsx）が実際に送る。README が「送信しない」と書いたまま残っていたので向きを変えた。
test('README は、利用状況を匿名で集計していることを隠さない', () => {
  assert.match(readFileSync(path.join(root, 'packages/hyakunin/src/main.tsx'), 'utf8'), /void flushStats\(port\)/, '送信をやめたら README とこの試験を書き直すこと');
  assert.match(readme, /利用状況を匿名で一部集計します/);
  assert.equal(/統計(の送信)?は(\*\*)?(行いません|送信しません)/.test(readme), false, 'README が、送っている統計を送らないと書いている');
});

test('README names the blank-unit limitation while only one unit is generated', () => {
  const blanks = JSON.parse(readFileSync(path.join(root, 'packages/hyakunin/src/data/generated/questions.blank.json'), 'utf8'));
  const units = new Set(blanks.map((question: { blankUnit: string }) => question.blankUnit));
  assert.ok(units.size > 0, '穴埋めが 0 件では検査にならない');
  // APP_SPEC §15 item 5 asks for three units. Until all three exist, the README must say so.
  if (units.size === 1) assert.match(readme, /句を丸ごと隠す形だけ|「句」単位だけ/, `生成は ${[...units]} だけなのに README が制約を書いていない`);
});

test('README は既知の制約とテスト公開であることを明記する', () => {
  assert.equal(appConfig.isOfficial, false, 'isOfficial を true にしたらこの試験を書き直すこと');
  assert.match(readme, /まだできないこと/);
  assert.match(readme, /正式公開ではありません/);
});
