import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FORMS, isPublicQuizEligible } from '../../conj/conj-quiz-engine.mjs';
import { resolveDrillRecords } from '../../conj/conj-quiz-adapter.mjs';
import { auxExamplesExpected, heldDataExpected, quizExamplesPath, wordExamplesPath } from '../../tools/conj-layout-check/held-data.ts';

// 2026-12-25: 活用表用に集めた用例を、活用判別（活用形・活用の種類・終止形）でも出す。
// 用例の本文（aux-examples.json・word-examples.json）は公開ツリーに無い。作業リポジトリでは必ず検査する。
const file = (name: string) => new URL('../../conj/data/' + name, import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'));
const have = auxExamplesExpected() && heldDataExpected(wordExamplesPath) && heldDataExpected(quizExamplesPath);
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

dataTest('drill quiz: 判定は、いまの用例と判定から作った照合値に合う（用例か一覧を手で直したら drill.py を回し直す）', () => {
  const byId = new Map(examples.map((r: any) => [r.id, r]));
  const lines = eligibility.records.map((r: any) => {
    const e: any = byId.get(r.id);
    return [r.id, e.itemId, e.form, e.normalizedKey, e.target, e.occurrence, e.example, Number(r.form), Number(r.type)].join('\t');
  });
  assert.equal(eligibility.digest, createHash('sha256').update(lines.join('\n')).digest('hex'));
});

dataTest('drill quiz: 問題バンクにある文の同じ語を、二重に出さない', () => {
  // 文の切り取り方が違っても、問う語の前後が同じなら同じ箇所とみなす。
  const place = (text: string, target: string, occurrence: number) => {
    let at = -1;
    for (let i = 0; i <= occurrence; i++) at = text.indexOf(target, at + 1);
    const plain = (s: string) => s.replace(/[、。「」『』・…\s]/gu, '');
    return plain(text.slice(0, at)).slice(-8) + '【' + plain(target) + '】' + plain(text.slice(at + target.length)).slice(0, 4);
  };
  const bank = new Set(read('conjugation-quiz-examples.json').records.map((r: any) => {
    const shown = r.display ?? { excerpt: r.quotationExcerpt, target: r.originalTarget };
    return place(shown.excerpt, shown.target, r.targetOccurrence ?? 0);
  }));
  const records = resolveDrillRecords(eligibility, examples, items);
  assert.ok(bank.size > 700 && records.length > 900);
  assert.deepEqual(records.filter((r: any) => bank.has(place(r.quotationExcerpt, r.originalTarget, r.targetOccurrence))).map((r: any) => r.exampleId), []);
});

dataTest('drill quiz: 0件・1件だった助動詞に、活用形の問いが増える', () => {
  const records = resolveDrillRecords(eligibility, examples, items).filter((r: any) => isPublicQuizEligible(r, 'form'));
  const forms = (id: string) => new Set(records.filter((r: any) => r.itemId === id).map((r: any) => r.form)).size;
  const total = (id: string) => records.filter((r: any) => r.itemId === id).length;
  for (const id of ['muzu_aux', 'ri_aux', 'tari_assert_aux', 'gotoshi_aux']) assert.ok(forms(id) >= 3, id + ' ' + forms(id));
  for (const id of ['shimu_aux', 'su_aux', 'tsu_aux', 'nari_assert_aux', 'ri_aux']) assert.ok(total(id) >= 10, id + ' ' + total(id));
  assert.ok(records.every((r: any) => FORMS.includes(r.form)));
});

dataTest('drill quiz: 活用形が1つに決まらない用例は、当てはまりうる活用形だけを渡す', () => {
  const open = resolveDrillRecords(eligibility, examples, items).filter((r: any) => r.formCandidates);
  assert.equal(open.length, eligibility.records.filter((r: any) => r.formCandidates).length);
  assert.ok(open.length > 0);
  for (const r of open as any[]) assert.deepEqual([r.form, r.formCandidates.length, isPublicQuizEligible(r, 'form'), isPublicQuizEligible(r, 'type')], [null, 2, false, true], r.exampleId);
  assert.deepEqual((open as any[]).find((r) => r.exampleId === 'drill:aux-ramu-004').formCandidates, ['終止形', '連体形']);
});

dataTest('drill quiz: 語法で決まる用例は、その活用形を示す。二説ある用例をカードに載せるときは「難」の解説を付ける', () => {
  const resolved = new Map(resolveDrillRecords(eligibility, examples, items).map((r: any) => [r.exampleId, r]));
  // 文末の「を」は連体形に付く。
  for (const [id, form] of Object.entries({ 'aux-ji-007': '連体形', 'aux-mashi-014': '連体形' })) {
    const r = resolved.get('drill:' + id) as any;
    assert.deepEqual([r.form, r.formCandidates, isPublicQuizEligible(r, 'form')], [form, undefined, false], id);
  }
  const catalog = readFileSync(new URL('../../conj/kotodama-release/series-catalog.mjs', import.meta.url), 'utf8');
  assert.ok(catalog.includes('"aux-beshi-001"'));
  // カードの未然形「まほしく」「べく」「たく」は仮定の「くは」の例。未然形とも読む説があるので、二説の解説を付けて載せる。
  const onCards = eligibility.records.filter((x: any) => x.formCandidates && catalog.includes('"' + x.id + '"'));
  assert.deepEqual(onCards.map((r: any) => r.id).sort(), ['aux-beshi-001', 'aux-mahoshi-001', 'aux-tashi-001']);
  for (const r of onCards) assert.deepEqual([r.formCandidates[0], Object.keys(r.hardNote.labels)], ['未然形', ['未然形', '連用形']], r.id);
  for (const r of eligibility.records.filter((x: any) => x.formCandidates)) assert.equal((resolved.get('drill:' + r.id) as any).hardNote.text, r.hardNote.text, r.id);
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
  // 「恨みて」は上二段でも四段でも連用形。「恨みむ」は、四段なら「恨まむ」なので上二段に決まる。
  assert.deepEqual([text('word-uramu-002').target, (flag.get('word-uramu-002') as any).type], ['恨み', false]);
  assert.deepEqual([text('word-uramu-001').target, (flag.get('word-uramu-001') as any).type], ['恨み', true]);
  // 「ましかば」の「ましか」は、已然形も同じ形だが、反実仮想の未然形と決まっている。
  const mashikaba = examples.filter((r: any) => r.itemId === 'mashi_aux' && r.target === 'ましか' && /ましかば/.test(r.example));
  assert.ok(mashikaba.length >= 4);
  for (const r of mashikaba) assert.deepEqual([r.form, (flag.get(r.id) as any).form], ['未然形', true], r.id);
  // 漢字1字の語幹でも、見えている仮名で決まる：「見れ（ば）」は已然形、「見よ」は命令形。「見る」は終止形とも連体形とも同じ。
  assert.deepEqual([text('word-miru-010').target, (flag.get('word-miru-010') as any).form], ['見れ', true]);
  assert.deepEqual([text('word-miru-011').target, (flag.get('word-miru-011') as any).form], ['見よ', true]);
  // 一語の形容詞「あらまほし」・副詞の「わきて」は、助動詞・動詞として問わない。
  for (const id of ['aux-mahoshi-002', 'aux-mahoshi-003', 'aux-mahoshi-023', 'word-waku-001', 'word-waku-002'])
    assert.deepEqual([(flag.get(id) as any).form, (flag.get(id) as any).type], [false, false], id);
  const aramahoshi = examples.filter((r: any) => r.itemId === 'mahoshi_aux' && r.example.includes('あら' + r.target));
  assert.ok(aramahoshi.length >= 5);
  // 「先達はあらまほしき事なり」（いてほしい）と「かくこそあらまほしけれ」（こうありたい）は「あり＋まほし」。ほかは問題バンクから外した分も含めて出さない。
  assert.deepEqual(aramahoshi.filter((r: any) => (flag.get(r.id) as any).form || (flag.get(r.id) as any).type).map((r: any) => r.id), ['aux-mahoshi-016', 'aux-mahoshi-019']);
  // 同じ箇所から採った用例は、片方だけ。
  assert.equal([flag.get('aux-maji-005'), flag.get('aux-maji-013')].filter((r: any) => r.form).length, 1);
  // 「絶えて〜じ」は副詞。
  assert.deepEqual([(flag.get('word-tayu-003') as any).form, (flag.get('word-tayu-003') as any).type], [false, false]);
});

// initQuizUI の「用例を集める」部分だけを、通信を差し替えて動かす。
async function collect(over: Record<string, unknown> = {}) {
  const ui = readFileSync(new URL('../../conj/conj-quiz-ui.js', import.meta.url), 'utf8');
  const source = ui.match(/async function collectQuizRecords\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source, 'collectQuizRecords');
  const json = (body: unknown) => ({ ok: true, json: async () => body });
  const env: any = { list: json(allow({ id: 'aux-x', form: true, type: true })), bank: async () => [{ exampleId: 'bank-1' }], ...over };
  const fetched: string[] = [];
  const run = new Function('fetch', 'quizAdapter', 'items', 'auxExampleData', 'wordExampleData', `${source};return collectQuizRecords();`);
  const records = await run(async (url: string) => { fetched.push(url); return env.list; },
    { loadQuizRecords: env.bank, resolveDrillRecords }, items, { records: [sample] }, { records: [] });
  return { ids: records.map((r: any) => r.exampleId), fetched };
}

test('drill quiz: 読み込み済みの用例を使い、問題バンクと一緒に出す', async () => {
  const { ids, fetched } = await collect();
  assert.deepEqual(ids, ['bank-1', 'drill:aux-x']);
  assert.deepEqual(fetched, ['./data/drill-quiz-eligibility.json']);
});

test('drill quiz: 片方が読めなくても、もう片方は出す', async () => {
  assert.deepEqual((await collect({ bank: async () => { throw new Error('404'); } })).ids, ['drill:aux-x']);
  assert.deepEqual((await collect({ list: { ok: false, json: async () => { throw new Error('html'); } } })).ids, ['bank-1']);
  assert.deepEqual((await collect({ list: { ok: true, json: async () => ({ records: 5 }) } })).ids, ['bank-1']);
  assert.deepEqual((await collect({ list: { ok: true, json: async () => ({ records: [null] }) } })).ids, ['bank-1']);
});
