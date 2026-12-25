import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTypeChoices, formChoices, shuffleChoices } from '../../conj/conjugation-quiz-engine.js';

const readJson = (name: string) => JSON.parse(readFileSync(new URL(`../../conj/data/${name}`, import.meta.url), 'utf8'));
const bank = readJson('conjugation-quiz-bank-127.meta.json');
const config = readJson('conjugation-quiz-config.json');
const all = bank.records as Array<Record<string, unknown>>;
// The representative 127 come first; the 2026-12 collected batch (batch) has its own rules below.
const records = all.filter((r) => !r.batch);
const batch = all.filter((r) => r.batch === '2026-12-collected');
const supplement = all.filter((r) => r.batch === '2026-12-supplement');

test('conj identification bank: representative 127 metadata is complete and source-balanced', () => {
  assert.equal(bank.schemaVersion, '1.0');
  assert.equal(bank.status, 'public-quiz-metadata');
  assert.equal(records.length, 127);
  const tally = (key: string) => Object.fromEntries([...new Set(records.map((r) => String(r[key])))].sort().map((k) => [k, records.filter((r) => String(r[key]) === k).length]));
  assert.deepEqual(tally('partOfSpeech'), {
    adjectivalVerb: 18,
    adjective: 21,
    auxiliary: 29,
    verb: 59,
  });
  assert.deepEqual(tally('classification'), { attention: 38, standard: 89 });
  assert.equal(bank.counts.representative, 127);
  assert.equal(new Set(records.map((r) => r.exampleId)).size, 127);
});

// 語法で活用形が決まるが、説明が分かれるなどの理由で活用形の問いには出さないもの（decisions.py の FORM_READ、2026-12-26）。
const READ_FORMS: Record<string, string> = { 'aux-122': '終止形', 'verb-160': '終止形', 'verb-177': '連体形', 'aux-421': '連体形', 'aux-424': '連体形' };

test('conj identification bank: answer keys and gates are explicit and quotations stay out of metadata', () => {
  const forms = new Set(formChoices());
  const heldIds = new Set(bank.publicationBoundary.heldIds as string[]);
  const withdrawn = new Set(bank.publicationBoundary.withdrawn.ids as string[]);
  assert.deepEqual([...heldIds], ['aux-289','aux-290']);
  // aux-288 は一語の形容詞「あらまほし」なので、2026-12-25 の利用者の決定で取り下げた。
  assert.equal(records.filter((r) => r.publicEnabled === true).length, 124);
  assert.deepEqual([...forms], ['未然形','連用形','終止形','連体形','已然形','命令形']);
  for (const r of records) {
    assert.ok(['verb','adjective','adjectivalVerb','auxiliary'].includes(String(r.partOfSpeech)), String(r.exampleId));
    assert.ok(forms.has(String(r.form)), String(r.exampleId));
    assert.ok(String(r.lemma), String(r.exampleId));
    assert.ok(String(r.conjugationType), String(r.exampleId));
    assert.equal(r.formQuizEligible, !(String(r.exampleId) in READ_FORMS) && !r.formCandidates, String(r.exampleId));
    assert.equal(r.typeQuizEligible, true, String(r.exampleId));
    assert.equal(r.reviewStatus, 'ai-audited', String(r.exampleId));
    assert.equal(r.humanApprovalStatus, 'approved', String(r.exampleId));
    // Only primary-source-audited records are published; 未確認 records keep every gate closed.
    const audited = !heldIds.has(String(r.exampleId)), open = audited && !withdrawn.has(String(r.exampleId));
    assert.equal(audited, (r.primarySourceAudit as Record<string, unknown>).judgment !== '未確認', String(r.exampleId));
    assert.equal(r.publicEnabled, open, String(r.exampleId));
    for (const gate of ['quotationStatus','finalComplianceStatus','releaseQaStatus']) {
      assert.equal(r[gate], open ? 'approved' : 'pending', `${r.exampleId}: ${gate}`);
    }
    assert.equal(bank.publicationBoundary.humanApprovalSatisfied, true);
    for (const held of ['quotationExcerpt','originalTarget','anchor','attentionNote']) {
      assert.ok(!(held in r), `${r.exampleId}: held field leaked: ${held}`);
    }
  }
});

test('conj identification bank: 一語の形容詞「あらまほし」は、助動詞「まほし」の問題に出さない', () => {
  // 2026-12-25 利用者の決定。「ここにいたい」の意味の aux-153 だけは「あり＋まほし」なので残す。
  const ids = ['aux-146','aux-148','aux-154','aux-160','aux-165','aux-166','aux-288'];
  assert.deepEqual(bank.publicationBoundary.withdrawn.ids, ids);
  assert.equal(bank.publicationBoundary.withdrawn.decidedBy, 'user');
  for (const id of ids) {
    const record = all.find((r) => r.exampleId === id)!;
    assert.equal(record.publicEnabled, false, id);
    assert.match(String(record.holdReasons), /あらまほし/, id);
  }
  const shown = (readJson('conjugation-quiz-examples.json').records as Array<Record<string, any>>).filter((r) => {
    const { excerpt, target } = r.display ?? { excerpt: r.quotationExcerpt, target: r.originalTarget };
    return String(target).startsWith('まほし') && String(excerpt).includes('あら' + target);
  });
  assert.deepEqual(shown.map((r) => r.exampleId), ['aux-153']);
});

test('conj identification bank: AI primary-source audit stays separate from approval and publication gates', () => {
  const audit = bank.primarySourceAudit;
  const judgments = ['一致','表記差','表記差・訓読差','本文差','未確認'];
  assert.equal(audit.kind, 'ai-primary-source-collation');
  assert.deepEqual(audit.judgments, judgments);
  assert.deepEqual(audit.totals, { '一致':105, '表記差':17, '表記差・訓読差':3, '本文差':0, '未確認':2, total:127 });
  assert.deepEqual(audit.pendingIds, ['aux-289','aux-290']);
  const byId = new Map(records.map((r) => [String(r.exampleId), r.primarySourceAudit as Record<string, unknown>]));
  for (const id of audit.pendingIds) assert.equal(byId.get(id)?.judgment, '未確認', id);
  for (const id of ['adjv-114','adjv-053','adjv-004']) assert.equal(byId.get(id)?.judgment, '一致', id);
  const tally: Record<string, number> = { total: 0 };
  for (const r of records) {
    const a = byId.get(String(r.exampleId));
    assert.ok(a && judgments.includes(String(a.judgment)), String(r.exampleId));
    assert.equal(a.auditedBy, 'ai', String(r.exampleId));
    // Held text stays out of public metadata: no quotations or alternate-edition spellings.
    assert.deepEqual(Object.keys(a).filter((k) => !['judgment','basis','location','note','auditedBy','recordedOn'].includes(k)), [], String(r.exampleId));
    tally[String(a.judgment)] = (tally[String(a.judgment)] ?? 0) + 1;
    tally.total++;
  }
  assert.deepEqual({ ...Object.fromEntries(judgments.map((j) => [j, 0])), ...tally }, audit.totals);
});

test('conj identification bank: the quotation payload holds exactly the published records', () => {
  const examples = readJson('conjugation-quiz-examples.json');
  const payload = examples.records as Array<Record<string, unknown>>;
  const published = all.filter((r) => r.publicEnabled === true).map((r) => r.exampleId);
  assert.deepEqual(payload.map((r) => r.exampleId), published);
  assert.equal(payload.length, bank.counts.publicEnabled);
  assert.equal(payload.filter((r) => records.some((b) => b.exampleId === r.exampleId)).length, 124);
  for (const id of ['aux-289','aux-290']) assert.ok(!payload.some((r) => r.exampleId === id), id);
  for (const r of payload) {
    const excerpt = String(r.quotationExcerpt), target = String(r.originalTarget);
    assert.ok(excerpt.replace(/[　 ]+/g,'').includes(target.replace(/[　 ]+/g,'')), `${r.exampleId}: target not in excerpt`);
    assert.ok(String(r.source), String(r.exampleId));
    for (const gate of ['quotationStatus','finalComplianceStatus','releaseQaStatus']) assert.equal(r[gate], 'approved', `${r.exampleId}: ${gate}`);
    // AI audit details (with JapanKnowledge text) are not published.
    assert.ok(!('primarySourceAudit' in r), String(r.exampleId));
  }
  assert.equal(examples.sources.chj.url, 'https://clrd.ninjal.ac.jp/chj/');
});

test('conj identification bank: revised display orthography differs from CHJ only in reviewed ways', () => {
  const repIds = new Set(records.map((r) => r.exampleId));
  const payload = (readJson('conjugation-quiz-examples.json').records as Array<Record<string, any>>).filter((r) => repIds.has(r.exampleId));
  // Beyond dakuten and expanded odoriji, only these display→CHJ substitutions are allowed.
  const substitutions: Record<string, Array<[string, string]>> = {
    'verb-026': [['折', 'お']], 'verb-035': [['折', 'お']], 'verb-046': [['折', 'お']],
    'verb-108': [['ゑ', 'へ']],
    'adj-005': [['ゑ', 'へ'], ['お', 'を']],
  };
  const stripDakuten = (s: string) => s.normalize('NFD').replace(/[゙゚]/g, '').normalize('NFC');
  const expandOdoriji = (s: string) => s.replace(/(.)ゝ/gu, '$1$1');
  const comparable = (s: string, id: string) => {
    let out = s;
    for (const [from, to] of substitutions[id] ?? []) out = out.split(from).join(to);
    return stripDakuten(out);
  };
  const revised = payload.filter((r) => r.display);
  assert.deepEqual(revised.map((r) => r.exampleId).sort(), [
    'adj-005', 'adj-011', 'adj-036', 'adj-083', 'adj-140',
    'verb-026', 'verb-035', 'verb-046', 'verb-064', 'verb-091', 'verb-108', 'verb-121',
    'verb-124', 'verb-222', 'verb-241', 'verb-267', 'verb-299', 'verb-333',
  ]);
  for (const r of revised) {
    const id = String(r.exampleId);
    const { excerpt, target, orthography } = r.display;
    assert.ok(String(orthography).includes('校訂表記'), id);
    assert.ok(excerpt.includes(target), `${id}: display target not in display excerpt`);
    assert.equal(comparable(excerpt, id), stripDakuten(expandOdoriji(String(r.quotationExcerpt))), `${id}: excerpt`);
    assert.equal(comparable(target, id), stripDakuten(String(r.originalTarget)), `${id}: target`);
    // The same number of target matches keeps the reviewed occurrence valid.
    assert.equal(excerpt.split(target).length, String(r.quotationExcerpt).split(String(r.originalTarget)).length, `${id}: occurrences`);
  }
  assert.equal(revised.find((r) => r.exampleId === 'verb-026')?.display.excerpt.startsWith('いな折らじ'), true);
});

test('conj identification bank: reviewed duplicate-target positions stay explicit', () => {
  const byId = new Map(records.map((r) => [String(r.exampleId), r]));
  for (const id of ['aux-012','aux-013','aux-054','aux-055','aux-124','aux-150']) {
    assert.equal(byId.get(id)?.positionStrategy, 'anchor', id);
    assert.equal(byId.get(id)?.targetOccurrence, null, id);
  }
  assert.equal(byId.get('verb-091')?.positionStrategy, 'occurrence');
  assert.equal(byId.get('verb-091')?.targetOccurrence, 3);
  assert.equal(bank.publicationBoundary.targetOccurrenceBase, 0);
});

test('conj identification bank: current GitHub auxiliary kinds are the type-quiz answers', () => {
  const expected: Record<string,string> = {
    'ず':'特殊型',
    'たし':'形容詞（ク活用）型',
    'べし':'形容詞（ク活用）型',
    'まじ':'形容詞（シク活用）型',
    'まほし':'形容詞（シク活用）型',
  };
  for (const [lemma,kind] of Object.entries(expected)) {
    const rows=records.filter((r)=>r.partOfSpeech==='auxiliary' && r.lemma===lemma);
    assert.ok(rows.length>0, lemma);
    assert.deepEqual(new Set(rows.map((r)=>r.conjugationType)), new Set([kind]), lemma);
  }
});

test('conj identification choices: every eligible record gets the required unique choice count', () => {
  for (const r of all.filter((x) => x.typeQuizEligible === true)) {
    const choices=buildTypeChoices(r,config);
    const expected=r.partOfSpeech==='adjective'||r.partOfSpeech==='adjectivalVerb' ? 2 : 4;
    assert.equal(choices.length, expected, String(r.exampleId));
    assert.equal(new Set(choices).size, choices.length, String(r.exampleId));
    assert.ok(choices.includes(String(r.conjugationType)), String(r.exampleId));
  }
});

test('conj identification choices: verb near-misses prefer the same row when available', () => {
  const row=records.find((r)=>r.partOfSpeech==='verb' && r.conjugationType==='カ行上二段活用');
  assert.ok(row);
  const choices=buildTypeChoices(row,config);
  assert.deepEqual(new Set(choices), new Set([
    'カ行上二段活用',
    'カ行四段活用',
    'カ行下二段活用',
    'カ行上一段活用',
  ]));
});

test('conj identification choices: adjective-like auxiliaries keep the paired adjective type nearby', () => {
  const beshi=records.find((r)=>r.partOfSpeech==='auxiliary' && r.lemma==='べし');
  assert.ok(beshi);
  const choices=buildTypeChoices(beshi,config);
  assert.equal(choices[0], '形容詞（ク活用）型');
  assert.ok(choices.includes('形容詞（シク活用）型'));
});

test('conj identification choices: render-time shuffle preserves the candidate set', () => {
  const source=['A','B','C','D'];
  let i=0;
  const seq=[0.1,0.9,0.2];
  const shuffled=shuffleChoices(source,()=>seq[i++] ?? 0);
  assert.deepEqual(new Set(shuffled),new Set(source));
  assert.notDeepEqual(shuffled,source);
});

test('conj identification bank: the 2026-12 collected batch follows the user ruling and holds what needs judgment', () => {
  const ids = new Set(all.map((r) => r.exampleId));
  assert.equal(ids.size, all.length);
  assert.equal(batch.length, 783);
  assert.equal(records.length + batch.length, 910);
  assert.equal(all.length, 910 + supplement.length);
  const ruling = bank.publicationBoundary.collectedApproval;
  assert.equal(ruling.decidedBy, 'user');
  assert.equal(ruling.batch, '2026-12-collected');
  const c = bank.counts.collected2026_12;
  assert.equal(c.total, 783);
  assert.equal(c.publicEnabled + c.held, 783);
  assert.equal(c.publicEnabled, batch.filter((r) => r.publicEnabled).length);
  assert.ok(c.publicEnabled > 600, 'most collected examples are asked');
  for (const r of batch) {
    const id = String(r.exampleId);
    assert.ok(Array.isArray(r.holdReasons), id);
    const reasons = r.holdReasons as string[];
    // 利用者が確認ページで採用したもの（adopted.json）は、採用した問いだけ保留を解く。
    if (r.reviewStatus === 'user-adopted') {
      const over = r.adoptedOver as string[];
      const kinds = r.adoptedFor as string[];
      assert.ok(over.length > 0 && kinds.length > 0, id);
      for (const k of kinds) assert.equal(r[k === 'form' ? 'formQuizEligible' : 'typeQuizEligible'], true, `${id}: ${k}`);
      assert.equal(r.publicEnabled, true, id);
      continue;
    }
    assert.equal(r.reviewStatus, 'rule-screened', id);
    // Held for one kind only when the reason names that kind; held for both otherwise.
    assert.equal(r.publicEnabled, r.formQuizEligible === true || r.typeQuizEligible === true, id);
    assert.equal(reasons.length === 0, r.formQuizEligible === true && r.typeQuizEligible === true, id);
    if (r.formQuizEligible !== true && r.typeQuizEligible === true && !(id in READ_FORMS)) assert.ok(reasons.every((x) => x.startsWith('語形が') || x.startsWith('引用の中に疑問語・係助詞') || x.startsWith('疑問語の結び')), id);
    if (r.typeQuizEligible !== true && r.formQuizEligible === true) assert.ok(reasons.every((x) => x.includes('別の活用の種類')), id);
    assert.equal(r.humanApprovalStatus, r.publicEnabled ? 'approved' : 'pending', id);
    for (const gate of ['quotationStatus','finalComplianceStatus','releaseQaStatus']) assert.equal(r[gate], r.publicEnabled ? 'approved' : 'pending', `${id}: ${gate}`);
    for (const held of ['quotationExcerpt','originalTarget','anchor','attentionNote']) assert.ok(!(held in r), `${id}: held field leaked: ${held}`);
    // Headings are classical: no modern-kana endings such as 〜わし／〜える.
    assert.doesNotMatch(String(r.lemma), /(える|れる|ちる|びる|ずる|わし|ずかし)$/u, id);
  }
  // 規則で決めた保留の例。利用者が採用したもの（user-adopted）は対象から外す。
  const byId = new Map(batch.filter((r) => r.reviewStatus === 'rule-screened').map((r) => [String(r.exampleId), r]));
  const ruled = (id: string) => byId.has(id);
  // 「たつ」は四段の連体形とも下二段の終止形とも読めるので、種類は問わない（「しのぶ」と同じ扱い）。
  if (ruled('verb-197')) {
    assert.equal(byId.get('verb-197')?.typeQuizEligible, false);
    assert.equal(byId.get('verb-197')?.formQuizEligible, true);
  }
  // 「わするれ」は下二段にしかない語形なので、種類の問いを止めない。
  if (ruled('verb-278')) {
    assert.ok(!(byId.get('verb-278')?.holdReasons as string[]).some((x) => x.includes('別の活用の種類')));
  }
  // 未然形と連用形が同じ語形で、直後からも決まらないもの（「見ぬ」）は活用形を問わない。
  if (ruled('verb-001')) {
    assert.equal(byId.get('verb-001')?.formQuizEligible, false);
    assert.equal(byId.get('verb-001')?.typeQuizEligible, true);
  }
  // 引用の中の疑問語の結び（いかなる・いづこ・いかばかり）は、学校で教える係り結びと異なるので活用形を問わない。
  // 用例としては残す（種類の問いには出す）。2026-12-13 ユーザー判断。
  for (const id of ['aux-254', 'aux-263', 'aux-267']) {
    const r = all.find((x) => x.exampleId === id);
    assert.equal(r?.formQuizEligible, false, id);
    assert.equal(r?.publicEnabled, true, id);
    assert.ok((r?.holdReasons as string[]).some((x) => x.startsWith('引用の中に疑問語・係助詞')), id);
  }
  // 「身を棄ててや往にけむと」は係助詞「や」の結びなので、原資料の終止形を連体形に直して問う。
  // 「三月ばかりや侍りけむ」「友のみや…思ひいづらむ」「をりにや人は死ぬらむ」も同じ（2026-12-25）。
  for (const id of ['aux-249', 'aux-246', 'aux-266', 'aux-270']) {
    const yaKetsubi = all.find((x) => x.exampleId === id);
    assert.deepEqual([yaKetsubi?.form, yaKetsubi?.formCorrectedFrom, yaKetsubi?.formQuizEligible], ['連体形', '終止形', true], id);
  }
  // 「いかに…けむ」は終止形とも連体形とも説明されるので、答え合わせで1つに決めて示さない。読めば決まるもの（「花のみぞ咲く」）は示す。
  const open = (id: string) => all.find((x) => x.exampleId === id)?.formCandidates;
  assert.deepEqual(open('aux-248'), ['終止形', '連体形']);
  assert.deepEqual(open('aux-254'), ['終止形', '連体形']);
  assert.equal(open('verb-230'), undefined);
  for (const r of all.filter((x) => x.formCandidates)) {
    assert.equal((r.formCandidates as string[]).length, 2, String(r.exampleId));
    assert.ok((r.formCandidates as string[]).includes(String(r.form)), String(r.exampleId));
    assert.equal(r.formQuizEligible, false, String(r.exampleId));
  }
  // 仮定の「ずは」「くは」は、未然形＋接続助詞「は」と連用形＋係助詞「は」の二説を並べ、活用形は問わない（2026-12-26 ユーザー裁定）。
  const published = bank.records as Array<Record<string, any>>;
  for (const id of ['aux-001', 'aux-002', 'aux-003', 'aux-118', 'adj-083']) {
    const r = published.find((x) => x.exampleId === id);
    assert.deepEqual([r?.formCandidates, r?.hardNote.labels], [['未然形', '連用形'], { 未然形: ['＋は', '接続助詞'], 連用形: ['＋は', '係助詞'] }], id);
    assert.match(r?.hardNote.text, /という仮定です/u, id);
  }
  // 語法で決まるもの（主語の「の」・係助詞「か」の結びなど）は、決まった活用形を示す。活用形を問うのは「通ふらし」だけ。
  for (const [id, form] of Object.entries({ ...READ_FORMS, 'aux-072': '連用形' })) {
    const r = published.find((x) => x.exampleId === id);
    assert.deepEqual([r?.form, r?.formCandidates, r?.formQuizEligible, r?.typeQuizEligible], [form, undefined, false, true], id);
  }
  const kayofurashi = published.find((x) => x.exampleId === 'aux-260');
  assert.deepEqual([kayofurashi?.form, kayofurashi?.formQuizEligible, kayofurashi?.typeQuizEligible], ['終止形', true, true]);
  // 活用形を特定できない用例と、語法で読んだ用例には、すべて「難」の解説がある。
  for (const r of published.filter((x) => x.publicEnabled && (x.formCandidates || x.exampleId in READ_FORMS))) assert.ok(r.hardNote?.text, r.exampleId);
  // 吹き出しの短い説明は、当てはまりうる活用形のそれぞれに付け、縦に4字までに収める。
  for (const r of published.filter((x) => x.hardNote?.labels)) {
    assert.deepEqual(Object.keys(r.hardNote.labels).sort(), [...r.formCandidates].sort(), r.exampleId);
    for (const line of Object.values<string[]>(r.hardNote.labels).flat()) assert.ok(line.length <= 4, r.exampleId + line);
  }
});

test('conj identification bank: 足りない活用形を補う用例は、決まる問いにだけ出す', () => {
  const texts = new Map((readJson('conjugation-quiz-examples.json').records as Array<Record<string, any>>).map((r) => [r.exampleId, r]));
  const c = bank.counts.supplement2026_12;
  assert.equal(supplement.length, 142);
  assert.deepEqual([c.total, c.publicEnabled, c.formQuizEligible, c.typeQuizEligible, c.formDisputed], [142, 142, 136, 142, 4]);
  assert.equal(bank.publicationBoundary.supplementApproval.decidedBy, 'user');
  for (const r of supplement) {
    const id = String(r.exampleId), text = texts.get(id)!;
    assert.equal(r.reviewStatus, 'ai-judged', id);
    assert.equal(r.formQuizEligible, (r.holdReasons as string[]).length === 0, id);
    assert.equal(r.formDisputed === true || id in READ_FORMS, !r.formQuizEligible, id);
    // 途中で切れた文を出さない。句読点の無い本文は和歌。
    if (/[。、「」『』]/u.test(text.quotationExcerpt)) assert.match(text.quotationExcerpt, /[。、」』]$/u, id);
    if (r.partOfSpeech === 'auxiliary') assert.ok(text.itemId, id);
  }
  const at = (start: string) => supplement.find((r) => String((texts.get(r.exampleId as string)!.display?.excerpt ?? texts.get(r.exampleId as string)!.quotationExcerpt)).includes(start))!;
  // 「ぞ」の結びは連体形、「こそ」の結びは已然形。
  assert.equal(at('汀の方へぞおち給ふらむ').form, '連体形');
  assert.equal(at('風ふきぞしくらし').form, '連体形');
  assert.equal(at('立田姫こそ秋はひくらし').form, '已然形');
  // 「侍らじなれども」は、「なり」が断定か伝聞・推定かで上の活用形が変わるので問わない。
  assert.equal(at('侍らじなれども').formQuizEligible, false);
  // 助動詞は確定していて、活用形だけに異説があるものは、活用の種類だけを問う（ユーザー裁定 2026-12-25）。
  for (const s of ['妻ごひすらし', 'いかに深く染めまし', 'ながらふらむ']) {
    const r = at(s);
    assert.deepEqual([r.partOfSpeech, r.formDisputed, r.formQuizEligible, r.typeQuizEligible], ['auxiliary', true, false, true], s);
  }
  // 係助詞「か」の結びと、主語の「の」を受ける述語は、連体形に決まる。
  for (const s of ['なにかあらまし', 'うるしぬりけむ']) assert.deepEqual([at(s).form, at(s).formDisputed, at(s).formQuizEligible], ['連体形', undefined, false], s);
  // 語や品詞に異説があるものと、一語の形容動詞の一部は入れない。
  const shown = supplement.map((r) => String(texts.get(r.exampleId as string)!.quotationExcerpt)).join('\n');
  for (const out of ['おはしますがごとくなり', 'したがふがごとくなる', 'しづくとなるなれば', '待ちきこえさするに', '衣短かなる']) assert.ok(!shown.includes(out), out);
});

test('conj identification bank: collected waka are shown with restored dakuten only', () => {
  const payload = readJson('conjugation-quiz-examples.json').records as Array<Record<string, any>>;
  const batchIds = new Set([...batch, ...supplement].map((r) => r.exampleId));
  const stripDakuten = (s: string) => s.normalize('NFD').replace(/[゙゚]/g, '').normalize('NFC');
  // 仮名遣いの直し（を／お、ゐ／い、ゑ／へ、ひ／い・ふ／う・は／わ・ほ／を）と踊り字の展開だけを許す。
  const fold = (s: string) => stripDakuten(s).replace(/[をお]/g, 'お').replace(/[ゐい]/g, 'い').replace(/[ゑへえ]/g, 'え').replace(/[ひ]/g, 'い').replace(/[ふう]/g, 'う').replace(/[はわ]/g, 'わ').replace(/[ほ]/g, 'お');
  const expand = (s: string) => s.replace(/(.)ゝ/gu, '$1$1');
  let revised = 0;
  for (const r of payload.filter((x) => batchIds.has(x.exampleId) && x.display)) {
    revised++;
    const id = String(r.exampleId);
    assert.ok(String(r.display.orthography).includes('校訂表記'), id);
    assert.ok(r.display.excerpt.includes(r.display.target), id);
    // 〳〵 の展開は字数が一定しないので、それを含まない用例で本文が同じことを確かめる。
    if (!/[〳〵]/u.test(String(r.quotationExcerpt))) assert.equal(fold(r.display.excerpt), fold(expand(String(r.quotationExcerpt))), id);
  }
  assert.ok(revised > 100, 'the 八代集 waka carry a learner display');
});
