import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heldDataExpected, wordExamplesPath } from '../../tools/conj-layout-check/held-data.ts';
import { buildMasterPractice } from '../../conj/conj-quiz-adapter.mjs';

// 2026-12: 活用表ドリルの動詞・形容詞に、活用形ごとの CHJ の実例（word-examples.json）を加える。
const html = readFileSync(new URL('../../conj/index.html', import.meta.url), 'utf8');
const adapterSrc = readFileSync(new URL('../../conj/adjv-runtime-adapter.js', import.meta.url), 'utf8');
const read = (name: string) => JSON.parse(readFileSync(new URL(`../../conj/data/${name}`, import.meta.url), 'utf8'));

type Item = { id: string; pos: string; lemma: string; kind: string; forms: string[][]; forms2?: (string[] | null)[] | null;
  example?: string; target?: string; occurrence?: number; poem?: number; source?: string };
type Example = { id: string; itemId: string; track: 'main' | 'sub'; formIndex: number; form: string; normalizedKey: string;
  target: string; occurrence: number; example: string; work: string; source: string; origin: string; provenance: Record<string, unknown> };

function embeddedItems(): Item[] {
  const start = html.indexOf('const items=[') + 'const items=['.length - 1;
  let depth = 0, i = start, quote = '';
  for (; i < html.length; i++) {
    const c = html[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '[') depth++;
    else if (c === ']' && --depth === 0) { i++; break; }
  }
  return new Function(`const F=a=>a; return ${html.slice(start, i)};`)() as Item[];
}
function fnSource(n: string) {
  const m = html.match(new RegExp(`(?:async )?function ${n}\\([^)]*\\)\\{[\\s\\S]*?\\n\\}`));
  assert.ok(m, n);
  return m[0];
}
const FORMS = ['未然形', '連用形', '終止形', '連体形', '已然形', '命令形'];
const PROSE = new Set(['竹取物語', '伊勢物語', '土佐日記', '枕草子', '徒然草', '方丈記', '源氏物語', '更級日記', '大和物語', '宇治拾遺物語',
  '平家物語', '蜻蛉日記', '今昔物語集', '十訓抄', '大鏡', '堤中納言物語', '紫式部日記', '和泉式部日記', '落窪物語',
  '平中物語', '保元物語', '平治物語', '十六夜日記', 'とはずがたり']);
const words = embeddedItems().filter((x) => x.pos === 'verb' || x.pos === 'adj');
const wordById = new Map(words.map((x) => [x.id, x]));
// word-examples.json は内部扱いのデータ（CHJ の引用と書誌データ）で、公開ツリーには無い。作業リポジトリでは必ず検査する。
const have = heldDataExpected(wordExamplesPath);
const dataTest = have ? test : test.skip;
const data = have ? read('word-examples.json') : { records: [], counts: {}, sources: {} };
const records = data.records as Example[];
const count = (text: string, target: string) => {
  let n = 0, from = 0;
  for (;;) { const p = text.indexOf(target, from); if (p < 0) return n; n++; from = p + target.length; }
};

dataTest('word examples: every record sits in a real table cell of a drill verb or adjective', () => {
  assert.equal(data.schemaVersion, '1.0');
  assert.equal(new Set(records.map((r) => r.id)).size, records.length, 'ids are unique');
  assert.equal(data.counts.records, records.length);
  assert.ok(records.length >= 500, String(records.length));
  for (const r of records) {
    const item = wordById.get(r.itemId);
    assert.ok(item, `${r.id}: unknown item`);
    assert.match(r.id, /^word-[a-z-]+-\d{3}$/);
    const forms = r.track === 'sub' ? item.forms2 : item.forms;
    assert.ok(forms && forms[r.formIndex]?.includes(r.normalizedKey), `${r.id}: ${r.normalizedKey} is not ${r.track} ${FORMS[r.formIndex]}`);
    assert.equal(r.form, FORMS[r.formIndex], r.id);
    assert.ok(count(r.example, r.target) > r.occurrence, `${r.id}: target not in example`);
    // 送り仮名で活用形が見える見出しだけ（「見」「来」だけの見出しは使わない）
    assert.match(r.target, /[ぁ-ゖ]$/u, r.id);
    assert.ok(!r.example.includes('#'), r.id);
    // 用例の下には作品名だけを出す（出典は出典一覧に1か所）
    assert.equal(r.origin, 'chj', r.id);
    assert.equal(r.source, r.work, r.id);
    assert.ok(PROSE.has(r.work), `${r.id}: ${r.work} is not one of the prose works`);
    assert.equal(r.provenance.corpus, 'CHJ', r.id);
  }
  assert.equal(data.sources.chj.url, 'https://clrd.ninjal.ac.jp/chj/');
});

dataTest('word examples: no cell has more than two, and both are from different works and sentences', () => {
  const byCell = new Map<string, Example[]>();
  for (const r of records) {
    const k = `${r.itemId}|${r.track}|${r.formIndex}`;
    byCell.set(k, [...(byCell.get(k) ?? []), r]);
  }
  for (const [k, list] of byCell) {
    assert.ok(list.length <= 2, k);
    assert.equal(new Set(list.map((r) => r.work)).size, list.length, k);
  }
  const sentences = records.map((r) => `${r.itemId}|${r.example}`);
  assert.equal(new Set(sentences).size, sentences.length, 'one sentence is used once per word');
});

dataTest('word examples: the adapter accepts every record and the app attaches them after the built-in example', () => {
  const ctx: Record<string, any> = {};
  const documentStub = {
    readyState: 'complete', title: '', addEventListener() {}, head: { appendChild() {} },
    querySelector: () => null, getElementById: () => ({}), createElement: () => ({ dataset: {}, style: {} }),
  };
  new Function('window', 'document', adapterSrc)(ctx, documentStub);
  assert.equal(ctx.ConjAdjvRuntime.validateAuxExamples({ records }).ok, true);
  assert.equal(typeof ctx.ConjAdjvRuntime.loadWordExamples, 'function');

  const items = embeddedItems();
  const window = { ConjAdjvRuntime: { loadWordExamples: async () => ({ records, sources: data.sources }), loadWordExampleTranslations: async () => translations } };
  const load = new Function('items', 'window', 'console', `let wordExampleData;\n${fnSource('auxExampleCellProblem')}\n${fnSource('auxExampleTranslationProblem')}\n${fnSource('loadWordExamples')}\n${fnSource('rotatesExamples')}\nreturn {load:loadWordExamples,rotates:rotatesExamples,data:()=>wordExampleData};`)(
    items, window, { warn: (m: string) => assert.fail(m) });
  return load.load().then((status: { loaded: boolean; examples: number; translations: number }) => {
    assert.equal(status.loaded, true);
    assert.equal(status.examples, records.length, 'no record is dropped at load time');
    assert.equal(status.translations, translations.length, 'no translation is dropped at load time');
    assert.ok(items.filter((x) => x.pos === 'verb' && !(x as any).auxExamples).every((x) => (x as any).translation), 'verbs with only the built-in example');
    const naku = items.find((x) => x.id === 'naku') as any;
    assert.equal(naku.auxExamples[0].id, 'builtin:naku');
    assert.equal(naku.auxExamples[0].poem, 91);
    assert.equal(naku.auxExamples[0].example, naku.example);
    assert.deepEqual(naku.builtinExample, { example: naku.example, target: '鳴く', occurrence: 0, poem: 91, source: null });
    assert.equal(naku.auxExamples[0].translation, translations.find((t) => t.id === 'builtin:naku')!.text);
    assert.equal(load.rotates(naku), true);
    assert.equal(load.rotates(items.find((x) => x.pos === 'adjv')), false);
    assert.equal(load.data().records.length, records.length);
  });
});

dataTest('word examples: 判別モードの百人一首の問題は、表示中の用例ではなく組み込みの用例から作る', () => {
  const items = embeddedItems();
  const naku: any = items.find((x) => x.id === 'naku');
  const before = buildMasterPractice(items).type.find((e: any) => e.itemId === 'naku');
  naku.builtinExample = { example: naku.example, target: naku.target, occurrence: 0, poem: naku.poem, source: null };
  const chj = records.find((r) => r.itemId === 'naku')!;
  Object.assign(naku, { example: chj.example, target: chj.target, occurrence: chj.occurrence, poem: null, source: chj.work });
  const after = buildMasterPractice(items).type.find((e: any) => e.itemId === 'naku');
  assert.ok(before && after);
  assert.equal(after.tableItem.example, before.tableItem.example);
  assert.equal(after.tableItem.poem, 91);
});

test('word examples: wiring in index.html (loaded with the others, credited under CHJ)', () => {
  assert.match(html, /await Promise\.all\(\[loadAdjvRuntimeItems\(\),loadAuxExamples\(\),loadWordExamples\(\)\]\);/);
  assert.match(html, /\.\.\.wordExampleData\.records\.map\(r=>r\.work\)/);
  assert.match(adapterSrc, /base\+"word-examples\.json"/);
});

type Translation = { id: string; target: string; occurrence: number; text: string };
const translations = read('word-example-translations.json').records as Translation[];
const verbs = words.filter((x) => x.pos === 'verb');
const translationProblem = new Function(`${fnSource('auxExampleTranslationProblem')}; return auxExampleTranslationProblem;`)() as (record: unknown, example: unknown) => string;

test('verb example translations: short, own-worded records; every built-in verb example has its own', () => {
  const byId = new Map(translations.map((t) => [t.id, t]));
  assert.equal(byId.size, translations.length, 'ids are unique');
  for (const t of translations) {
    assert.deepEqual(Object.keys(t).sort(), ['id', 'occurrence', 'target', 'text'], t.id);
    assert.ok(t.text === t.text.trim() && t.text.length > 0 && t.text.length <= 40, `${t.id}: ${t.text.length}字`);
    assert.doesNotMatch(t.text, /[<>#…]/, t.id);
  }
  assert.equal(verbs.length, 90);
  for (const item of verbs) {
    const t = byId.get(`builtin:${item.id}`);
    assert.ok(t, item.id);
    assert.equal(translationProblem(t, item), '', item.id);
    assert.notEqual(t.text, item.example, item.id);
  }
});

dataTest('verb example translations: every prose example has one, and it belongs to that example', () => {
  const verbIds = new Set(verbs.map((x) => x.id));
  const prose = new Map(records.filter((r) => verbIds.has(r.itemId)).map((r) => [r.id, r]));
  assert.deepEqual(translations.map((t) => t.id).filter((id) => !id.startsWith('builtin:')).sort(), [...prose.keys()].sort());
  for (const t of translations) {
    const r = prose.get(t.id);
    if (!r) continue;
    assert.equal(translationProblem(t, r), '', t.id);
    assert.notEqual(t.text, r.example, t.id);
    assert.equal(translationProblem({ ...t, target: '無い' }, r), 'target mismatch');
  }
});
