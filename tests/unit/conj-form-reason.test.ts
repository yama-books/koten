import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMS, questionTier, stageExamples } from '../../conj/conj-quiz-engine.mjs';
import { auxExamplesExpected, heldDataExpected, quizExamplesPath, wordExamplesPath } from '../../tools/conj-layout-check/held-data.ts';

// 2026-12-26: 活用形の問いの答え合わせに理由を出し、見分けにくい用例はレベルが上がってから出す。
const read = (name: string) => JSON.parse(readFileSync(new URL('../../conj/data/' + name, import.meta.url), 'utf8'));
const have = auxExamplesExpected() && heldDataExpected(wordExamplesPath) && heldDataExpected(quizExamplesPath);
const dataTest = have ? test : test.skip;
const compact = (text: string) => text.replace(/[　 ＜＞]/gu, '');
const bank = read('conjugation-quiz-bank-127.meta.json').records;
const drill = read('drill-quiz-eligibility.json').records;
const asked = [
  ...bank.filter((r: any) => r.publicEnabled && r.formQuizEligible).map((r: any) => ({ ...r, id: r.exampleId })),
  ...drill.filter((r: any) => r.form),
];

// 用例 id → 問う語の前後の本文と活用形
function contexts() {
  const at = (body: string, word: string, occurrence: number) => {
    let index = -1;
    for (let i = 0; i <= occurrence; i += 1) index = body.indexOf(word, index + 1);
    return [body.slice(0, index), body.slice(index + word.length)];
  };
  const out = new Map<string, { before: string; after: string; form: string }>();
  const meta = new Map<string, any>(bank.map((r: any) => [r.exampleId, r]));
  for (const r of read('conjugation-quiz-examples.json').records) {
    const shown = r.display ?? { excerpt: r.quotationExcerpt, target: r.originalTarget };
    const [before, after] = at(compact(shown.excerpt), compact(shown.target), r.targetOccurrence ?? meta.get(r.exampleId).targetOccurrence ?? 0);
    out.set(r.exampleId, { before, after, form: meta.get(r.exampleId).form });
  }
  for (const r of [...read('aux-examples.json').records, ...read('word-examples.json').records]) {
    const [before, after] = at(compact(r.example), compact(r.target), r.occurrence ?? 0);
    if (!out.has(r.id)) out.set(r.id, { before, after, form: r.form });
  }
  return out;
}

test('form reason: 活用形を問う用例のすべてに理由があり、問わない用例には付けない', () => {
  assert.ok(asked.length > 1700, String(asked.length));
  for (const r of asked) {
    assert.match(r.formReason, /。$/u, r.id);
    assert.ok(r.formReasonTag.split(' ').length <= 2, r.id);
    for (const part of r.formReasonTag.split(' ')) assert.ok(part.length >= 1 && part.length <= 4, r.id + part);
    assert.ok([undefined, 2, 3].includes(r.formTier), r.id);
    if (r.hardNote) assert.equal(r.formTier, 3, r.id);
  }
  const rest = [...bank.filter((r: any) => !(r.publicEnabled && r.formQuizEligible)), ...drill.filter((r: any) => !r.form)];
  for (const r of rest) assert.deepEqual([r.formReason, r.formReasonTag, r.formTier], [undefined, undefined, undefined], r.exampleId ?? r.id);
});

dataTest('form reason: 理由の文は、正解の活用形と、実際に続く語に合っている', () => {
  const texts = contexts();
  let followed = 0, bound = 0;
  for (const r of asked) {
    const { before, after, form } = texts.get(r.id)!;
    assert.ok(r.formReason.includes(form), `${r.id} ${form}: ${r.formReason}`);
    // 「助動詞「ず」の「ね」に続く」「体言「こと」に続く」は、直後の本文がその語で始まる。
    const next = r.formReason.match(/^(?:伝聞・推定の|断定の|逆接の|打消の|接続)?(?:助動詞|接続助詞|助詞|終助詞|補助動詞|用言|体言)「([^」（]+)(?:（.）)?」(?:の「([^」]+)」)?に続くので/u);
    // 「なめり」（aux-128）は「なるめり」がつづまった形で、本文に「なり」の形は見えない。
    if (next && r.id !== 'aux-128') {
      followed += 1;
      assert.ok(after.replace(/^わが/u, '').startsWith(next[2] ?? next[1]), `${r.id}: ${r.formReason} ／ ${after.slice(0, 8)}`);
    }
    const musubi = r.formReason.match(/^係助詞「(.+?)」の結び/u);
    if (musubi) {
      bound += 1;
      assert.ok(before.includes(musubi[1]), r.id);
      assert.equal(form, musubi[1] === 'こそ' ? '已然形' : '連体形', r.id);
    }
  }
  assert.ok(followed > 1000 && bound > 80, `${followed} ${bound}`);
});

test('form reason: 直後の語だけでは取り違える用例は、読んで決めた理由を出す', () => {
  const reason = (id: string) => asked.find((r: any) => r.id === id)?.formReason;
  assert.match(reason('aux-184'), /係助詞「か」の結び/u); // いづれをか花とはわかむ
  assert.match(reason('verb-226'), /係助詞「ぞ」の結び/u); // 歌の後ろに次の歌の本文が続く
  assert.match(reason('verb-046'), /仮定条件の「ば」.*係助詞「や」/u); // 折らばや折らむ
  assert.match(reason('adj-022'), /体言「か（香）」/u); // こきかに
  assert.match(reason('adj-112'), /終助詞「なむ」/u);
  assert.match(reason('adj-131'), /ラ変型に活用する語/u);
  assert.equal(asked.some((r: any) => r.id === 'aux-122'), false); // 「まじげ」は語幹の役
});

test('question stages: 難しい用例は、レベルが上がってから出す', () => {
  const make = (tier: number, count: number, extra = {}) => Array.from({ length: count }, (_, i) => ({ exampleId: `t${tier}-${i}`, formTier: tier, ...extra }));
  const pool = [...make(1, 20), ...make(2, 12), ...make(3, 6, { hardNote: { text: '解説' } })];
  const tiers = (quizMode: string, level: number, maxLevel: number, examples = pool) =>
    [...new Set(stageExamples(examples, { quizMode, maxLevel, levelOf: () => level }).map((e: any) => questionTier(e, 'form')))].sort();
  assert.deepEqual([1, 2, 3].map((level) => tiers('form', level, 3)), [[1], [1, 2], [1, 2, 3]]);
  // 活用の種類・終止形では、「難」の解説が付くものだけを、いちばん上のレベルまで待たせる。
  assert.deepEqual([1, 3, 4].map((level) => tiers('type', level, 4)), [[1, 2], [1, 2], [1, 2, 3]]);
  assert.deepEqual([1, 2, 3].map((level) => tiers('lemma', level, 3)), [[1, 2], [1, 2], [1, 2, 3]]);
  // 範囲を狭めて10問に足りないときは、次の難しさまで広げる。足りるなら広げない。
  assert.deepEqual(tiers('form', 1, 3, [...make(1, 4), ...make(2, 12), ...make(3, 6)]), [1, 2]);
  assert.deepEqual(tiers('form', 1, 3, make(3, 1)), [3]);
  assert.deepEqual(stageExamples([], { quizMode: 'form', maxLevel: 3, levelOf: () => 1 }), []);
  // 用言と助動詞は、それぞれのレベルで決める。
  const mixed = [...make(1, 10, { partOfSpeech: '動詞' }), ...make(2, 10, { partOfSpeech: '助動詞' })];
  assert.equal(stageExamples(mixed, { quizMode: 'form', maxLevel: 3, levelOf: (e: any) => (e.partOfSpeech === '助動詞' ? 2 : 1) }).length, 20);
});

dataTest('question stages: 最初のレベルでも、6つの活用形がすべて出る', () => {
  const texts = contexts();
  const forms = (keep: (r: any) => boolean) => new Set(asked.filter((r: any) => !r.formTier && keep(r)).map((r: any) => texts.get(r.id)!.form));
  assert.equal(forms((r) => r.partOfSpeech && r.partOfSpeech !== 'auxiliary').size, FORMS.length);
  assert.equal(forms((r) => r.partOfSpeech === 'auxiliary' || r.id.startsWith('aux-')).size, FORMS.length);
  const count = (tier: number) => asked.filter((r: any) => (r.formTier ?? 1) === tier).length;
  assert.ok(count(1) > count(2) && count(2) > count(3) && count(3) < 40, [1, 2, 3].map(count).join());
});
