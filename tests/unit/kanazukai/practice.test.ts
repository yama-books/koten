import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { computeMastery } from '../../../packages/shared/src/domain/mastery/compute.ts';
import { computePoints } from '../../../packages/shared/src/domain/points/compute.ts';
import type { Event } from '../../../packages/shared/src/domain/event.ts';
import type { Word } from '../../../packages/kanazukai/src/data/schema.ts';
import { diagnose, isCorrect } from '../../../packages/kanazukai/src/domain/diagnose.ts';
import { buildEvent, eventIdFor, hintStepsFor, localDateOf, type EventInput } from '../../../packages/kanazukai/src/domain/practice.ts';
import { chooseWords, NEW_WORDS_PER_SESSION, ruleStates, wordStates } from '../../../packages/kanazukai/src/domain/recommend.ts';
import { RULE_STAGES, stageOf } from '../../../packages/kanazukai/src/domain/stages.ts';

const words = JSON.parse(readFileSync('packages/kanazukai/src/data/generated/words.json', 'utf8')) as Word[];
const word = (historical: string): Word => words.find((item) => item.historical === historical)!;
const check = (historical: string, answer: string) => { const { kind, rules } = diagnose(word(historical), answer); return [kind, ...rules]; };

test('採点: 正規化してから完全一致で判定する', () => {
  assert.ok(isCorrect(word('てうづ'), '　チョウズ '));
  assert.ok(!isCorrect(word('てうづ'), 'ちょーず'));
  assert.ok(words.every((item) => isCorrect(item, item.modern)));
});

test('誤答診断: 部分適用で、残っている規則を名指しする', () => {
  assert.deepEqual(check('てうづ', 'てうづ'), ['untouched', 'D1', 'L3', 'S1']);
  assert.deepEqual(check('てうづ', 'ちょうづ'), ['remaining', 'D1']);
  assert.deepEqual(check('てうづ', 'てうず'), ['remaining', 'L3']);
  assert.deepEqual(check('てうづ', 'ちようず'), ['small-kana', 'S1']);
  assert.deepEqual(check('たふとし', 'たうとし'), ['remaining', 'L1']);
  assert.deepEqual(check('しやうぐわつ', 'しょうぐわつ'), ['remaining', 'K1']);
});

test('誤答診断: 直しすぎと長音符を見分け、型に無い誤りには理由を付けない', () => {
  assert.deepEqual(check('てうづ', 'ちょーず'), ['long-mark']);
  assert.deepEqual(check('つづく', 'つずく'), ['over-du', 'D1-a']);
  assert.deepEqual(check('はつはな', 'わつはな'), ['over-ha', 'H1-a']);
  assert.deepEqual(check('あさひ', 'あさい'), ['over-ha', 'H1-b']);
  assert.deepEqual(check('てうづ', 'あいうえお'), ['unknown']);
  assert.deepEqual(check('てうづ', 'ー'), ['unknown']);
  // E1 は v0 に当たる語がないので、設計書の例で確かめる。
  assert.equal(diagnose({ ...word('まへ'), historical: 'こほり', modern: 'こおり' }, 'こうり').kind, 'long-o');
});

test('誤答診断: どの語でも、正解に理由を付ける対象が無く、未変換は untouched になる', () => {
  for (const item of words.filter(({ historical, modern }) => historical !== modern)) assert.equal(diagnose(item, item.historical).kind, 'untouched', item.historical);
});

const base = (item: Word, order: number, localDate = '2026-12-26'): Omit<EventInput, 'result' | 'diagnosis'> => ({
  word: item, sessionId: 's1', eventId: `${localDate}-${String(order).padStart(5, '0')}-x`, localDate, dataVersion: 1, hintsUsed: 0, repeat: false });
const score = (...events: Event[]) => computeMastery(events).scores[word('てうづ').id] ?? 0;

test('習熟度: ヒントの数で増分と上限が変わる（+9/90、+7/80、+5/65、+1/20）', () => {
  const item = word('てうづ');
  const gain = (hintsUsed: number) => score(buildEvent({ ...base(item, 1), hintsUsed, result: 'correct' }));
  assert.deepEqual([0, 1, 2, 3].map(gain), [9, 7, 5, 5]);
  assert.equal(score(buildEvent({ ...base(item, 1), result: 'viewed' })), 1);
  // 漢字の無い語では、2つ目のヒントが規則になる。
  assert.deepEqual(hintStepsFor(word('をかし')), ['gloss', 'rule']);
});

test('習熟度: 誤答はヒントなしで −5、ヒント後は −3。同じ回の再回答は半分になる', () => {
  const item = word('てうづ');
  const first = Array.from({ length: 3 }, (_, index) => ({ ...buildEvent({ ...base(item, index + 1), result: 'correct' as const }), sessionId: `s${index}` }));
  const wrong = (hintsUsed: number) => buildEvent({ ...base(item, 9), sessionId: 's9', hintsUsed, result: 'incorrect', diagnosis: diagnose(item, 'てうず') });
  assert.equal(score(...first), 27);
  assert.equal(score(...first, wrong(0)), 22);
  assert.equal(score(...first, wrong(1)), 24);
  assert.deepEqual(wrong(0).analysisKeys, ['type:remaining', 'rule:L3']);
  const retried = buildEvent({ ...base(item, 10), sessionId: 's9', repeat: true, result: 'correct' });
  assert.equal(score(...first, wrong(0), retried), 26);
});

test('習熟度: 90 より上へは、別の日のヒントなし正答でだけ進む', () => {
  const item = word('てうづ');
  const events = Array.from({ length: 12 }, (_, index) => ({ ...buildEvent({ ...base(item, index + 1), result: 'correct' as const }), sessionId: `s${index}` }));
  assert.equal(score(...events), 90);
  const nextDay = (hintsUsed: number) => ({ ...buildEvent({ ...base(item, 1, '2026-12-27'), hintsUsed, result: 'correct' }), sessionId: 'n' });
  assert.equal(score(...events, nextDay(0)), 92);
  assert.equal(score(...events, nextDay(1)), 90);
});

test('1回の正答は語の習熟度だけに入り、規則には加点しない。ポイントは誤答でも減らない', () => {
  const right = buildEvent({ ...base(word('てうづ'), 1), result: 'correct' });
  assert.deepEqual(Object.keys(computeMastery([right]).scores), [word('てうづ').id]);
  const wrong = buildEvent({ ...base(word('まへ'), 2), result: 'incorrect', diagnosis: diagnose(word('まへ'), 'まへ') });
  assert.ok(computePoints([right, wrong]).total > computePoints([right]).total);
});

test('記録の番号は日付と連番で、解いた時刻を含まない', () => {
  assert.equal(eventIdFor('2026-12-26', [], 'r'), '2026-12-26-00001-r');
  assert.equal(eventIdFor('2026-12-26', [buildEvent({ ...base(word('まへ'), 1), result: 'correct' })], 'r'), '2026-12-26-00002-r');
  assert.equal(localDateOf(new Date(2026, 0, 5)), '2026-01-05');
});

function sequence(): () => number { let value = 7; return () => { value = (value * 1103515245 + 12345) % 2147483648; return value / 2147483648; }; }

test('出題: はじめての回は単独の語だけを選び、同じ語を重ねず、同じ規則を続けない', () => {
  const chosen = chooseWords(wordStates(words, [], '2026-12-26'), {}, 10, sequence());
  assert.equal(new Set(chosen.map(({ word: item }) => item.id)).size, 10);
  assert.ok(chosen.every(({ word: item, reason }) => item.rules.length === 1 && reason === 'new'));
  const repeats = chosen.slice(1).filter(({ word: item }, index) => item.rules.some((ruleId) => chosen[index]!.word.rules.includes(ruleId))).length;
  assert.ok(repeats <= 1);
});

test('出題: はじめての語は、やさしい段階から出し、例外の規則は最後に回す', () => {
  assert.equal(new Set(RULE_STAGES.flat()).size, 13);
  const events: Event[] = [];
  const stages: number[][] = [];
  for (let session = 0; words.some(({ id }) => !events.some(({ itemKey }) => itemKey === id)); session += 1) {
    assert.ok(session < 20, '20回のうちに全語が出る');
    const chosen = chooseWords(wordStates(words, events, '2026-12-26'), {}, 10, sequence());
    const fresh = chosen.filter(({ seen }) => !seen);
    assert.equal(chosen.length, 10);
    assert.equal(fresh.length, session === 0 ? 10 : Math.min(NEW_WORDS_PER_SESSION, words.length - new Set(events.map(({ itemKey }) => itemKey)).size));
    stages.push(fresh.map(({ word: item }) => stageOf(item)));
    for (const { word: item } of chosen) events.push({ ...buildEvent({ ...base(item, events.length + 1), result: 'correct' }), sessionId: `n${session}` });
  }
  assert.ok(stages[0]!.every((stage) => stage === 0));
  for (let index = 1; index < stages.length; index += 1) assert.ok(Math.min(...stages[index]!) >= Math.max(...stages[index - 1]!));
});

test('出題: 解いた語が少ないときも、控えたはじめての語で補って10問にする', () => {
  const one = buildEvent({ ...base(word('まへ'), 1), result: 'correct' });
  assert.equal(chooseWords(wordStates(words, [one], '2026-12-26'), {}, 10, sequence()).length, 10);
});

test('出題: 期限の来た語、まちがえた語、はじめての語の順に選ぶ', () => {
  const old = buildEvent({ ...base(word('まへ'), 1, '2026-12-20'), result: 'correct' });
  const missed = buildEvent({ ...base(word('みづ'), 1), result: 'incorrect', diagnosis: diagnose(word('みづ'), 'みづ') });
  const states = wordStates(words, [old, missed], '2026-12-26');
  const reason = (form: string) => states.find(({ word: item }) => item.historical === form)!.reason;
  assert.deepEqual([reason('まへ'), reason('みづ'), reason('はな')], ['due', 'recent-trouble', 'new']);
  assert.deepEqual(chooseWords(states, {}, 2, sequence()).map(({ word: item }) => item.historical).sort(), ['まへ', 'みづ']);
  assert.deepEqual(chooseWords(states, { troubledOnly: true }, 10, sequence()).map(({ word: item }) => item.historical), ['みづ']);
  assert.ok(chooseWords(states, { rule: 'L3' }, 10, sequence()).every(({ word: item }) => item.rules.includes('L3')));
  assert.ok(chooseWords(states, { category: '日常語' }, 10, sequence()).every(({ word: item }) => item.category === '日常語'));
});

test('規則到達度: 語の習熟度の平均で、誤答が集まった規則だけを弱点にする', () => {
  const events = Array.from({ length: 4 }, (_, index) => buildEvent({ ...base(word('てうづ'), index + 1), sessionId: `s${index}`, result: 'incorrect' as const, diagnosis: diagnose(word('てうづ'), 'ちょうづ') }));
  const states = ruleStates(words, events);
  const state = (ruleId: string) => states.find((item) => item.ruleId === ruleId)!;
  assert.equal(states.length, 12, 'ゐ・ゑ と を は1つに数える');
  assert.equal(state('D1').weak, true);
  assert.equal(state('L3').weak, false);
  const right = buildEvent({ ...base(word('てうづ'), 1), result: 'correct' });
  assert.equal(ruleStates(words, [right]).find((item) => item.ruleId === 'L3')!.reach, 9 / words.filter(({ rules }) => rules.includes('L3')).length);
});

test('規則のまとまり: 「ゐ・ゑ」と「を」は、どちらを選んでも両方が出て、到達度とまちがいも合わせて数える', () => {
  const isWa = ({ rules }: (typeof words)[number]) => rules.includes('W1') || rules.includes('W2');
  const all = words.filter(isWa).map(({ id }) => id).sort();
  const fresh = wordStates(words, [], '2026-12-26');
  for (const rule of ['W1', 'W2'] as const) assert.deepEqual(chooseWords(fresh, { rule }, words.length, sequence()).map(({ word: item }) => item.id).sort(), all);
  const missed = ['こゑ', 'こゑ', 'をとこ', 'をとこ'].map((form, index) => buildEvent({ ...base(word(form), index + 1), sessionId: `w${index}`, result: 'incorrect' as const, diagnosis: diagnose(word(form), form) }));
  const blamed = missed.map((event) => ({ ...event, analysisKeys: [event.itemKey === word('こゑ').id ? 'rule:W1' : 'rule:W2'] }));
  const states = ruleStates(words, blamed);
  assert.equal(states.some(({ ruleId }) => ruleId === 'W2'), false);
  const group = states.find(({ ruleId }) => ruleId === 'W1')!;
  assert.deepEqual([group.words.length, group.attempts, group.errors, group.weak], [all.length, 4, 4, true]);
  // 片方の字だけでまちがえても、もう片方の字の語を弱点として出す。
  const right = buildEvent({ ...base(word('あを'), 9), result: 'correct' });
  const onlyWi = [...blamed.map((event) => ({ ...event, analysisKeys: ['rule:W1'] })), right];
  assert.equal(wordStates(words, onlyWi, '2026-12-26').find(({ word: item }) => item.historical === 'あを')!.reason, 'weak-rule');
});

test('規則のまとまり: 「ゐ・ゑ」の語と「を」の語も、同じ規則として続かないように並べる', () => {
  const few = words.filter(({ historical }) => ['こゑ', 'をとこ', 'はな', 'みづ'].includes(historical));
  assert.equal(few.length, 4);
  for (let seed = 0; seed < 50; seed += 1) {
    let state = seed;
    const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
    const order = chooseWords(wordStates(few, [], '2026-12-26'), {}, 4, random).map(({ word: item }) => item.historical);
    // 最後の1語は、ほかに置く語がなければ続いてしまう。その場合だけを除く。
    const at = order.findIndex((form) => form === 'こゑ' || form === 'をとこ');
    if (at < 2) assert.ok(!['こゑ', 'をとこ'].includes(order[at + 1]!), order.join(' '));
  }
});
