import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FORMS, isPublicQuizEligible } from '../../conj/conj-quiz-engine.mjs';
import { resolveDrillRecords } from '../../conj/conj-quiz-adapter.mjs';

// 2026-12-25: 活用表用に集めた用例を、活用判別（活用形・活用の種類・終止形）でも出す。
// 用例の本文（aux-examples.json・word-examples.json）は公開ツリーに無い。作業リポジトリでは必ず検査する。
const file = (name: string) => new URL('../../conj/data/' + name, import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'));
const have = existsSync(file('aux-examples.json')) && existsSync(file('word-examples.json'));
const dataTest = have ? test : test.skip;
const html = readFileSync(new URL('../../conj/index.html', import.meta.url), 'utf8');
const items = new Function(html.match(/const F=a=>a;[\s\S]*?\n\];/)![0] + ';return items;')();
const eligibility = read('drill-quiz-eligibility.json');
const examples = have ? [...read('aux-examples.json').records, ...read('word-examples.json').records] : [];

const muzu = items.find((x: any) => x.id === 'muzu_aux');
const sample = { id: 'aux-x', itemId: 'muzu_aux', formIndex: 2, form: '終止形', normalizedKey: 'むず',
  target: 'むず', occurrence: 0, example: '消え失せなむず。', work: '竹取物語', source: '竹取物語', poem: null, origin: 'chj' };
const allow = (record: object, gates = eligibility.gates) => ({ gates, records: [record] });

test('drill quiz: 許可した問いにだけ出す', () => {
  const [both] = resolveDrillRecords(allow({ id: 'aux-x', form: true, type: true }), [sample], items);
  assert.ok(isPublicQuizEligible(both, 'form') && isPublicQuizEligible(both, 'type') && isPublicQuizEligible(both, 'lemma'));
  assert.equal(both.exampleId, 'drill:aux-x');
  assert.equal(both.itemId, 'muzu_aux');
  assert.equal(both.lemma, 'むず');
  assert.equal(both.conjugationType, muzu.kind);
  assert.equal(both.partOfSpeech, '助動詞');
  assert.equal(both.form, '終止形');
  assert.equal(both.source, '竹取物語');
  const [typeOnly] = resolveDrillRecords(allow({ id: 'aux-x', form: false, type: true }), [sample], items);
  assert.equal(isPublicQuizEligible(typeOnly, 'form'), false);
  assert.equal(isPublicQuizEligible(typeOnly, 'type'), true);
  const [formOnly] = resolveDrillRecords(allow({ id: 'aux-x', form: true, type: false }), [sample], items);
  assert.equal(isPublicQuizEligible(formOnly, 'type'), false);
  assert.equal(isPublicQuizEligible(formOnly, 'lemma'), false);
});

test('drill quiz: 一覧に無い用例・保留の用例・承認の印が欠けた一覧は、出さない', () => {
  assert.deepEqual(resolveDrillRecords({ gates: eligibility.gates, records: [] }, [sample], items), []);
  assert.deepEqual(resolveDrillRecords(allow({ id: 'aux-x', form: false, type: false }), [sample], items), []);
  assert.deepEqual(resolveDrillRecords(null, [sample], items), []);
  for (const gate of Object.keys(eligibility.gates)) {
    const gates = { ...eligibility.gates, [gate]: undefined };
    assert.deepEqual(resolveDrillRecords(allow({ id: 'aux-x', form: true, type: true }, gates), [sample], items), [], gate);
  }
});

test('drill quiz: 本文・問う語・表の語形が合わない用例は、出さない', () => {
  const ok = allow({ id: 'aux-x', form: true, type: true });
  for (const [name, broken] of Object.entries({
    '語が文に無い': { target: 'むずる' }, '位置が無い': { occurrence: 1 }, '印の字が混じる': { example: '消え失せな<b>むず' },
    '表の行に無い': { normalizedKey: 'むずる' }, '活用形の名が食い違う': { form: '連体形' }, '語が無い': { itemId: 'none' },
  })) assert.deepEqual(resolveDrillRecords(ok, [{ ...sample, ...broken }], items), [], name);
});

test('drill quiz: 表示中の別の用例の訳や意味を引き継がない', () => {
  const shown = items.map((x: any) => x.id === 'muzu_aux' ? { ...x, example: '別の文', target: '別', poem: 5, translation: '別の文の訳', exampleMeanings: { meanings: ['意志'] } } : x);
  const [record] = resolveDrillRecords(allow({ id: 'aux-x', form: true, type: true }), [sample], shown);
  assert.equal(record.tableItem.example, sample.example);
  assert.equal(record.tableItem.target, 'むず');
  assert.equal(record.tableItem.poem, null);
  assert.equal(record.tableItem.translation, null);
  assert.equal(record.tableItem.exampleMeanings, null);
  assert.equal(record.tableItem.exampleAvailable, true);
});

dataTest('drill quiz: 一覧は用例とちょうど対応し、許可したものは1件も落ちない', () => {
  assert.deepEqual(eligibility.records.map((r: any) => r.id).sort(), examples.map((r: any) => r.id).sort());
  const records = resolveDrillRecords(eligibility, examples, items);
  const count = (key: 'form' | 'type') => eligibility.records.filter((r: any) => r[key]).length;
  assert.equal(records.filter((r: any) => isPublicQuizEligible(r, 'form')).length, count('form'));
  assert.equal(records.filter((r: any) => isPublicQuizEligible(r, 'type')).length, count('type'));
  assert.equal(new Set(records.map((r: any) => r.exampleId)).size, records.length);
  assert.ok(eligibility.records.every((r: any) => (r.form && r.type) || r.holdReasons?.length), '出さない問いには理由がある');
});

dataTest('drill quiz: 0件・1件だった助動詞に、活用形の問いが増える', () => {
  const records = resolveDrillRecords(eligibility, examples, items).filter((r: any) => isPublicQuizEligible(r, 'form'));
  const forms = (id: string) => new Set(records.filter((r: any) => r.itemId === id).map((r: any) => r.form)).size;
  const total = (id: string) => records.filter((r: any) => r.itemId === id).length;
  for (const id of ['muzu_aux', 'ri_aux', 'tari_assert_aux', 'gotoshi_aux']) assert.ok(forms(id) >= 3, id + ' ' + forms(id));
  for (const id of ['shimu_aux', 'su_aux', 'tsu_aux', 'nari_assert_aux', 'ri_aux']) assert.ok(total(id) >= 10, id + ' ' + total(id));
  assert.ok(records.every((r: any) => FORMS.includes(r.form)));
});

dataTest('drill quiz: 形だけでは決まらない用例を、その問いに出さない', () => {
  const flag = new Map(eligibility.records.map((r: any) => [r.id, r]));
  const text = (id: string) => examples.find((r: any) => r.id === id);
  // 「負けじ心にて」: 「じ」は終止形・連体形が同じ形。直後の語の並びからは決めない。
  assert.equal((flag.get('aux-ji-002') as any).form, false);
  // 「いかにせむ」: 疑問の語があり、結びの連体形とも読める。
  assert.match(text('aux-mu-006').example, /いかにせむ/);
  assert.equal((flag.get('aux-mu-006') as any).form, false);
  // 「人はいふなり」: 四段の終止形・連体形が同じ形で、伝聞か断定かを形では決められない。
  assert.match(text('aux-nari-hearsay-002').example, /人はいふなり/);
  assert.equal((flag.get('aux-nari-hearsay-002') as any).type, false);
  // 「忘れて」は下二段でも四段でも読める。
  assert.match(text('word-wasuru-004').target, /忘れ/);
  assert.equal((flag.get('word-wasuru-004') as any).type, false);
  // 「ましかば」の「ましか」は、已然形も同じ形だが、反実仮想の未然形と決まっている。
  const mashikaba = examples.filter((r: any) => r.itemId === 'mashi_aux' && r.target === 'ましか' && /ましかば/.test(r.example));
  assert.ok(mashikaba.length >= 4);
  for (const r of mashikaba) assert.deepEqual([r.form, (flag.get(r.id) as any).form], ['未然形', true], r.id);
  // 「絶えて〜じ」は副詞。
  assert.deepEqual([(flag.get('word-tayu-003') as any).form, (flag.get('word-tayu-003') as any).type], [false, false]);
});

test('drill quiz: 画面の配線（用例3種の読み込みと、判別の用例への合流）', () => {
  const ui = readFileSync(new URL('../../conj/conj-quiz-ui.js', import.meta.url), 'utf8');
  for (const name of ['aux-examples.json', 'word-examples.json', 'drill-quiz-eligibility.json']) assert.ok(ui.includes(`./data/${name}`), name);
  assert.match(ui, /quizRecords=\[\.\.\.await quizAdapter\.loadQuizRecords\(items\),\.\.\.quizAdapter\.resolveDrillRecords\(/);
});
