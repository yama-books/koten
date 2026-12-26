import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { convertHistoricalKana } from '../../../packages/kanazukai/src/domain/converter.ts';
import { compileWords, parseWordTable } from '../../../tools/build-data/kanazukai/compile.ts';
import { buildKanazukaiData, kanazukaiPaths } from '../../../tools/build-data/kanazukai/index.ts';
import { outputFiles } from '../../../tools/build-data/emit.ts';

const data = buildKanazukaiData();
const { words, rules } = data;

test('v0: 60語で、出題する13規則に単独3語以上・複合2語以上がある', () => {
  assert.equal(words.length, 60);
  const quizRules = rules.filter(({ scope }) => scope === 'word').map(({ ruleId }) => ruleId);
  assert.equal(quizRules.length, 13);
  for (const ruleId of quizRules) {
    const members = words.filter((word) => word.rules.includes(ruleId));
    assert.ok(members.filter((word) => word.rules.length === 1).length >= 3, `${ruleId} の単独が3語に足りない`);
    assert.ok(members.filter((word) => word.rules.length > 1).length >= 2, `${ruleId} の複合が2語に足りない`);
  }
});

test('v0: 語形が変わらない語は15〜20%で、演習の6語を含む', () => {
  const ratio = words.filter(({ historical, modern }) => historical === modern).length / words.length;
  assert.ok(ratio >= 0.15 && ratio <= 0.2, String(ratio));
  const forms = words.map(({ historical }) => historical);
  for (const form of ['ひとごゑ', 'かはづ', 'をりふし', 'たふとし', 'いへぢ', 'てうづ']) assert.ok(forms.includes(form), form);
});

test('v0: 語彙的例外・2通りの正解・句だけの規則を含まない', () => {
  assert.ok(words.every(({ accepted }) => accepted.length === 0));
  for (const form of ['はは', 'ほほ', 'いふ', 'たまふ', 'くわし']) assert.ok(!words.some(({ historical }) => historical === form), form);
  assert.ok(words.every((word) => !word.rules.some((ruleId) => ['H1-c', 'W2-a', 'L4'].includes(ruleId))));
});

test('全語で変換器の出力が現代仮名遣いと一致する', () => {
  for (const word of words) assert.equal(convertHistoricalKana(word.historical, word.context).output, word.modern, word.historical);
});

test('生成物は正本と一致する', () => {
  for (const { file, content } of outputFiles(kanazukaiPaths.generated, data)) assert.equal(readFileSync(file, 'utf8'), content, file);
});

test('正本の誤りは生成を止める', () => {
  const source = readFileSync(kanazukaiPaths.words, 'utf8');
  const broken = (from: string, to: string) => () => { assert.ok(source.includes(from)); return compileWords(parseWordTable(source.replace(from, to))); };
  assert.throws(broken('| まへ | まえ |', '| まへ | まへ |'), /変換器の出力/);
  assert.throws(broken('| L3, D1 | 複合 |', '| L3 | 単独 |'), /適用規則が変換器と違います/);
  assert.throws(broken('| k0002 |', '| k0001 |'), /重複/);
  assert.throws(broken('| H1-b@3 |', '|  |'), /位置の指定/);
  assert.equal(broken('| 未確認 |', '| 要再確認 |')().length, 59);
});
