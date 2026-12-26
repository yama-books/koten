import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMS, buildFormChoices, levelWeight, pickQuestion, questionLevel, stageExamples } from '../../conj/conj-quiz-engine.mjs';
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
    assert.ok([1, 2, 3, 4, 5, 6].includes(r.formLevel), r.id);
    if (r.hardNote) assert.equal(r.formLevel, 6, r.id);
  }
  const rest = [...bank.filter((r: any) => !(r.publicEnabled && r.formQuizEligible)), ...drill.filter((r: any) => !r.form)];
  for (const r of rest) assert.deepEqual([r.formReason, r.formReasonTag, r.formLevel], [undefined, undefined, undefined], r.exampleId ?? r.id);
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

test('question stages: レベルが上がるほど、出る用例の種類が増える', () => {
  const make = (formLevel: number, count: number, extra = {}) => Array.from({ length: count }, (_, i) => ({ exampleId: `t${formLevel}-${i}`, formLevel, ...extra }));
  const pool = [1, 2, 3, 4, 5, 6].flatMap((level) => make(level, 12));
  const shown = (level: number, examples = pool) => [...new Set(stageExamples(examples, { quizMode: 'form', levelOf: () => level }).map((e: any) => e.formLevel))];
  for (const level of [1, 2, 3, 4, 5, 6]) assert.deepEqual(shown(level), [1, 2, 3, 4, 5, 6].slice(0, level));
  // 範囲を狭めて10問に足りないときは、足りるところまで先のレベルへ広げる。足りるなら広げない。
  assert.deepEqual(shown(1, [...make(1, 4), ...make(2, 12), ...make(3, 6)]), [1, 2]);
  assert.deepEqual(shown(1, [...make(1, 4), ...make(4, 3), ...make(5, 6), ...make(6, 6)]), [1, 4, 5]);
  assert.deepEqual(shown(1, make(6, 1)), [6]);
  assert.deepEqual(stageExamples([], { quizMode: 'form', levelOf: () => 1 }), []);
  // 用言と助動詞は、それぞれのレベルで決める。
  const mixed = [...make(1, 10, { partOfSpeech: '動詞' }), ...make(2, 10, { partOfSpeech: '助動詞' })];
  assert.equal(stageExamples(mixed, { quizMode: 'form', levelOf: (e: any) => (e.partOfSpeech === '助動詞' ? 2 : 1) }).length, 20);
});

test('question stages: いまのレベルの用例が半分ほど出る。少ないときは4倍まで', () => {
  const make = (formLevel: number, count: number) => Array.from({ length: count }, (_, i) => ({ exampleId: `t${formLevel}-${i}`, formLevel, partOfSpeech: '動詞' }));
  const share = (examples: any[]) => {
    const weightOf = levelWeight(examples, { quizMode: 'form', levelOf: () => 2 });
    const sum = (list: any[]) => list.reduce((total, e) => total + weightOf(e), 0);
    return sum(examples.filter((e) => e.formLevel === 2)) / sum(examples);
  };
  assert.equal(share([...make(1, 30), ...make(2, 10)]), 0.5);
  assert.equal(share([...make(1, 10), ...make(2, 30)]), 0.75, '多いものを減らしはしない');
  assert.equal(share([...make(1, 96), ...make(2, 1)]), 0.04);
  assert.equal(share(make(1, 5)), 0);
  const gates = { publicEnabled: true, humanApprovalStatus: 'approved', quotationStatus: 'approved', finalComplianceStatus: 'approved', releaseQaStatus: 'approved', bucket: 'standard', formQuizEligible: true, form: '未然形' };
  const [first, second] = [make(1, 1)[0], make(2, 1)[0]].map((e) => ({ ...e, ...gates }));
  const weightOf = (e: any) => (e === second ? 3 : 1);
  assert.equal(pickQuestion([first, second], { quizMode: 'form', weightOf, rng: () => 0.2 } as any), first);
  assert.equal(pickQuestion([first, second], { quizMode: 'form', weightOf, rng: () => 0.3 } as any), second);
});

test('question stages: 活用形のレベル1は3つから選ぶ。先のレベルの用例が出たときは6つから選ぶ', () => {
  const open = (options: any) => buildFormChoices(options).filter((c: any) => !c.outside).map((c: any) => c.canonical);
  assert.deepEqual(open({ level: 1, example: { formLevel: 1 } }), ['未然形', '終止形', '已然形']);
  for (const options of [{ level: 1, example: { formLevel: 3 } }, { level: 2, example: { formLevel: 1 } }, undefined]) assert.deepEqual(open(options), FORMS);
  assert.equal(buildFormChoices({ level: 1, example: { formLevel: 1 } } as any).length, 6, '表の行と位置をそろえる');
});

test('question stages: 活用の種類と終止形は、活用の種類と紛らわしさで決まる', () => {
  const level = (partOfSpeech: string, conjugationType: string, extra = {}) => questionLevel({ partOfSpeech, conjugationType, ...extra }, 'type');
  assert.deepEqual(['カ行四段活用', 'マ行上二段活用', 'マ行上一段活用', 'カ行下一段活用', 'カ行変格活用', 'ラ行変格活用', 'ヤ行下二段活用', 'ワ行上一段活用', 'ア行下二段活用']
    .map((kind) => level('動詞', kind)), [1, 1, 2, 2, 3, 3, 5, 5, 5]);
  assert.deepEqual([level('形容詞', 'シク活用'), level('形容動詞', 'ナリ活用'), level('形容動詞', 'タリ活用')], [1, 1, 3]);
  assert.deepEqual(['四段型', 'ラ変型', '形容詞（ク活用）型', '特殊型', 'ナ変型', 'サ変型', '無変化型'].map((kind) => level('助動詞', kind)), [1, 1, 2, 3, 4, 5, 5]);
  assert.equal(level('助動詞', 'ラ変型（伝聞・推定）', { originalTarget: 'なり' }), 6);
  assert.equal(level('助動詞', '特殊型', { originalTarget: 'ぬ' }), 6);
  assert.equal(level('動詞', 'カ行四段活用', { hardNote: { text: '解説' } }), 6);
});

dataTest('question stages: 活用形のどのレベルにも、用言・助動詞とも10問以上の新しい用例がある', () => {
  const texts = contexts();
  const isAux = (r: any) => r.partOfSpeech === 'auxiliary' || (!r.partOfSpeech && r.id.startsWith('aux-'));
  for (const aux of [true, false]) for (const level of [1, 2, 3, 4, 5, 6]) {
    const fresh = asked.filter((r: any) => isAux(r) === aux && r.formLevel === level);
    assert.ok(fresh.length >= 20, `${aux} ${level}: ${fresh.length}`);
    const forms = new Set(fresh.map((r: any) => texts.get(r.id)!.form));
    if (level === 1) assert.deepEqual([...forms].sort(), ['未然形', '終止形', '已然形'].sort());
  }
  // レベル1は「ず」「ど・ども」に続くものと、引用でない言い切りだけ。係り結びは3から。
  const bound = new Set<number>();
  for (const r of asked) {
    if (r.formLevel === 1) assert.match(r.formReasonTag, /^(?:(?:ず|ども?) に続く|言い切り)$/u, r.id);
    if (/^引用の/u.test(r.formReason)) assert.ok(r.formLevel >= 2, r.id);
    if (/の結び$/u.test(r.formReasonTag)) assert.ok(r.formLevel >= 3, r.id);
    if (/^係助詞「(?:ぞ|なむ|や|か|こそ)」の結び/u.test(r.formReason)) bound.add(r.formLevel);
    assert.equal(/活用表でも、この形は/u.test(r.formReason), r.formLevel === 2, r.id);
  }
  assert.deepEqual([...bound].sort(), [3, 4, 6]);
});
