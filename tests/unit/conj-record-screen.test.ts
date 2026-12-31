import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chjQuotationsExpected } from '../../tools/conj-layout-check/held-data.ts';

const html = readFileSync(new URL('../../conj/index.html', import.meta.url), 'utf8');

test('conj: mobile answer editor avoids iOS zoom and focuses synchronously', () => {
  assert.match(html, /@media\(max-width:700px\)[\s\S]*?\.editor input\{font-size:16px\}/);
  assert.match(html, /inp\.focus\(\{preventScroll:true\}\)/);
  assert.doesNotMatch(html, /setTimeout\(\(\)=>\{inp\.focus\(\); inp\.select\(\);\},0\)/);
});

test('conj: header and record screen use cumulative correct wording', () => {
  assert.match(html, /class="score-label">累計正答<\/span>/);
  assert.match(html, /class="score-value" id="scoreValue">0<\/strong>/);
  assert.match(html, /const correct=recordTotals\(\)\.correct;\s*value\.textContent=String\(correct\)/);
  assert.match(html, /<dt>正答数<small>\(累計\)<\/small><\/dt>/);
});

test('conj: cumulative correct count uses a text-only beat after an increase', () => {
  assert.match(html, /let scoreAnimationReady=false/);
  assert.match(html, /scoreAnimationReady && correct>previous/);
  assert.match(html, /score\.classList\.add\("is-updating"\)/);
  assert.match(html, /@keyframes score-beat/);
  assert.doesNotMatch(html, /score-ripple|score-splash/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)/);
});

test('conj: cumulative correct label and value stay on two lines on mobile', () => {
  assert.match(html, /\.header-record \.score\{\s*display:flex;\s*flex-direction:column;\s*align-items:center;/);
});

test('conj: record screen keeps summary, legend, rings and bars readable across widths', () => {
  const css = html.match(/\/\* ===== v46: record layout readability guard ===== \*\/([\s\S]*?)<\/style>/);
  assert.ok(css);
  const v46 = css[1];
  const rule = (selector: string) => {
    const escaped = selector.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
    const match = v46.match(new RegExp(escaped + '\\{([^}]*)\\}'));
    assert.ok(match, selector);
    return match[1];
  };
  const fontSize = (selector: string) => {
    const match = rule(selector).match(/font-size:(\d+)px/);
    assert.ok(match, selector);
    return Number(match[1]);
  };

  // v48: the record screen keeps its compact single-column mobile layout at every width,
  // including PC, instead of stretching the same small type across a wider desktop shell
  assert.match(v46, /\/\* ===== v48: keep the compact single-column record layout at every width, PC included, ===== \*\//);
  assert.match(rule('.record-detail-grid'), /grid-template-columns:1fr/);
  assert.doesNotMatch(html, /\.record-shell\{width:min\(100%,900px\)\}/);
  assert.doesNotMatch(html, /grid-template-columns:minmax\(420px,1fr\) minmax\(0,1fr\)/);
  assert.match(html, /\.record-shell\{width:min\(100%,640px\)\}/);
  assert.match(rule('.record-overview'), /grid-template-columns:minmax\(220px,1fr\) 150px;/);
  assert.match(rule('.record-overview .record-breakdown-panel'), /grid-template-columns:96px minmax\(0,1fr\);/);
  assert.doesNotMatch(rule('.record-overview .record-breakdown-panel'), /max-content/);
  assert.match(v46, /@media\(max-width:700px\)\{[\s\S]*?\.record-overview \.record-breakdown-panel\{[\s\S]*?minmax\(0,1fr\)/);
  // 旧「要確認」カードの一覧は、活用の種類の円に置き換えた。
  assert.doesNotMatch(html, /\.record-review\{|\.review-toggle\{|id="recordReview"/);

  for (const selector of [
    '.record-overview .record-stat dt',
    '.record-overview .record-stat:first-child dt',
    '.record-points-label',
    '.breakdown-label',
    '.record-breakdown strong',
    '.review-filters button',
    '.kind-ring-label',
    '.form-bar',
  ]) assert.ok(fontSize(selector) >= 12, selector);

  for (const selector of [
    '.record-donut-center span',
    '.kind-ring-label small',
    '.kind-ring-count',
    '.kind-rings-rule',
    '.form-bar-value small',
  ]) assert.ok(fontSize(selector) >= 10, selector);

  assert.match(html, /<span class="record-donut-caption">累計<\/span>/);
});

test('conj: hanamaru is an overlaid stamp and donut total is centered as one baseline-aligned unit', () => {
  assert.match(html, /\.card\{\s*position:relative;/);
  assert.match(html, /\.perfect-result\{[\s\S]*?position:absolute;[\s\S]*?pointer-events:none;/);
  assert.match(html, /\.perfect-result\.show\{\s*display:block;/);
  assert.match(html, /setAttribute\("alt","はなまる"\)/);
  assert.match(html, /class="record-donut-value"><strong id="recordBreakdownTotal">0<\/strong><span>問<\/span><\/span>/);
  assert.match(html, /\.record-donut-value\{[\s\S]*?align-items:baseline;/);
});

test('conj: headings use historical kana with kanji as a secondary aid', () => {
  assert.match(html, /const HISTORICAL_KANA_HEADINGS=/);
  assert.match(html, /"思ふ":"おもふ"/);
  assert.match(html, /"帰る":"かへる"/);
  assert.match(html, /"匂ふ":"にほふ"/);
  assert.match(html, /document\.getElementById\("lemma"\)\.textContent=lemmaHeadingText\(current\)/);
  assert.match(html, /document\.getElementById\("reviewModalWord"\)\.textContent=lemmaHeadingText\(item\)/);
  assert.match(html, /lemmaAid\.style\.visibility=aidText\?"visible":"hidden"/);
  assert.match(html, /return aid \? String\(aidFull\) : ""/);
  assert.doesNotMatch(html, /`漢字：\$\{aidFull\}`/);
});

test('conj: paired tables center primary track names independently of supplementary notes', () => {
  assert.match(html, /function setPairedTrackLabels\(left,right,item\)/);
  assert.match(html, /left\.textContent="補助活用"/);
  assert.match(html, /left\.dataset\.trackNote=item\?\.pos==="aux" && item\?\.lemma==="ず" \? "（ザリ活用）" : "（カリ活用）"/);
  assert.match(html, /right\.textContent="本活用"/);
  assert.match(html, /\.table-panel\.paired-mode \.track-heads > span:first-child::after\{[\s\S]*?content:attr\(data-track-note\);[\s\S]*?position:absolute;/);
  assert.match(html, /function syncPairedTrackHeads\(panel,table\)/);
  assert.match(html, /heads\.style\.gridTemplateColumns=/);
  assert.doesNotMatch(html, /textContent="左：補助活用　／　右：本活用"/);
});

test('conj: supplementary track note (カリ活用/ザリ活用) reads horizontally', () => {
  const rules = [...html.matchAll(/\.table-panel\.paired-mode \.track-heads > span:first-child::after\{([^}]*)\}/g)]
    .map((m) => m[1]);
  assert.ok(rules.length > 0);
  for (const body of rules) assert.doesNotMatch(body, /vertical-rl|text-orientation:upright/);
  assert.match(rules[0], /writing-mode:horizontal-tb;/);
  assert.match(rules[0], /white-space:nowrap;/);
});

test('conj: examples mark only the conjugated word, not a following auxiliary or particle', () => {
  const helperSrc = html.match(/function markVerticalEllipsis\(html\)\{[\s\S]*?\n\}/);
  assert.ok(helperSrc);
  const src = html.match(/function highlight\(text,target,occurrence\)\{[\s\S]*?\n\}/);
  assert.ok(src);
  const highlight = new Function(`${helperSrc[0]}\n${src[0]}; return highlight;`)() as
    (text: string, target: string, occurrence?: number) => string;
  const expected: [string, RegExp][] = [
    ['furu_snow', /里に<mark>ふれ<\/mark>る白雪/],
    ['wasuru', /^<mark>忘れ<\/mark>じの/],
    ['tayu', /音は<mark>絶え<\/mark>て久しく/],
    ['karu_wither', /草も<mark>かれ<\/mark>ぬと/],
    ['waku', /それとも<mark>わか<\/mark>ぬ間に/],
    ['fuku_late', /小夜<mark>更け<\/mark>て/],
    ['nokoru', /月ぞ<mark>残れ<\/mark>る$/],
    ['sugu', /^春<mark>すぎ<\/mark>て夏/],
    ['sugusu', /世を<mark>すぐし<\/mark>てよとや/],
  ];
  for (const [id, mark] of expected) {
    const item = html.match(new RegExp(`\\{id:"${id}"[\\s\\S]*?target:"([^"]*)",example:"([^"]*)"\\}`));
    assert.ok(item, id);
    assert.match(highlight(item[2], item[1]), mark, id);
  }
});
test('conj: answer reveal is unscored and leaves no redundant feedback sentence', () => {
  assert.match(html, /if\(!revealOnly\)\{[\s\S]*?stats\.gradedCells\+\+/);
  assert.match(html, /if\(!revealOnly\)\{[\s\S]*?stats\.total\+\+/);
  assert.match(html, /document\.getElementById\("feedback"\)\.textContent=""/);
  assert.doesNotMatch(html, /答えを表示しました。/);
});

test('conj: every table level changes the question, with the same blank ratios for both groups', () => {
  const ratios = [...html.matchAll(/\d:\{ratio:(\d+(?:\.\d+)?|\.\d+),\s*includeZero:(?:true|false),\s*hideKind:(?:true|false),\s*label:/g)]
    .slice(0, 6)
    .map(match => Number(match[1]));
  const generalRatios = [...html.matchAll(/\d:\{ratio:(\d+(?:\.\d+)?|\.\d+),\s*hideKind:/g)].map(match => Number(match[1]));
  assert.deepEqual(ratios, [.16, .33, .50, .66, .83, 1]);
  assert.deepEqual(generalRatios, ratios);
  // 空欄の数は表のマス全体から決める。〇の多い助動詞でも段ごとに増えることは check:conj-ui の levels で全語を見る。
  // 6マスの表では 1,2,3,4,5,6。レベル5からは、活用の種類も隠れる。
  assert.deepEqual(ratios.map(ratio => Math.max(1, Math.ceil(6 * ratio))), [1, 2, 3, 4, 5, 6]);
  assert.ok(ratios.every((ratio, index) => index === 0 || ratio > ratios[index - 1]));
  assert.match(html, /4:\{ratio:\.66, includeZero:true,\s+hideKind:false/);
  assert.match(html, /5:\{ratio:\.83, includeZero:true,\s+hideKind:true/);
  assert.match(html, /function blankCount\(total,ratio\)\{\s*return Math\.max\(1,Math\.ceil\(total\*ratio\)\);\s*\}[\s\S]*count=blankCount\(all\.length,p\.ratio\)/);
});

test('conj: record colors keep the palette but map red yellow green navy in POS order', () => {
  assert.match(html, /--record-verb:#935568/);
  assert.match(html, /--record-adj:#b77d55/);
  assert.match(html, /--record-adjv:#39756f/);
  assert.match(html, /--record-aux:#3d566b/);
});

test('conj: attempted count and donut share the same per-POS total', () => {
  assert.match(html, /const total=keys\.reduce\(\(sum,key\)=>sum\+counts\[key\],0\)/);
  assert.match(html, /recordBreakdownTotal"\)\.textContent=total;/);
  assert.doesNotMatch(html, /recordQuestions/);
  assert.match(html, /function reconcilePosCounts\(storedByPos,total,slots\)/);
  assert.match(html, /byPos:reconcilePosCounts\(storedPosCounts,attemptedTotal,slots\)/);
});

test('conj: kind rings default to verbs, switch by POS, and open the full-table modal', () => {
  assert.match(html, /let recordRingPos="verb";/);
  assert.match(html, /recordRingPos=button\.dataset\.reviewPos;\s*renderRecord\(\);\s*redrawKindRings\(\);/);
  assert.match(html, /data-review-pos="verb" aria-pressed="true"/);
  assert.match(html, /data-review-pos="adj" aria-pressed="false"/);
  assert.match(html, /role="dialog" aria-modal="true"/);
  assert.match(html, /function openReviewModal\(item\)/);
  assert.match(html, /button\.setAttribute\("aria-haspopup","dialog"\)/);
  assert.match(html, /id="reviewModalPosTag"/);
  assert.match(html, /class="word" id="reviewModalWord"/);
  assert.match(html, /class="kind" id="reviewModalKind"/);
  assert.match(html, /id="reviewKatsuyo" aria-label="活用表"/);
  assert.match(html, /function renderReviewTable\(item\)/);
  assert.match(html, /id="reviewExamplePanel"/);
  assert.match(html, /id="reviewExampleText"/);
  assert.match(html, /function renderReviewExample\(item\)/);
  assert.match(html, /\.review-modal-card \.lemma-aid\{min-height:14px\}/);
  assert.match(html, /lemmaAid\.style\.visibility=aidText\?"visible":"hidden"/);
  assert.match(html, /\.review-modal-study-layout\{[\s\S]*?display:flex[\s\S]*?justify-content:center/);
  assert.match(html, /table\.className="katsuyo"/);
  assert.match(html, /table\.classList\.add\("adjective-pair"\)/);
  assert.match(html, /table\.classList\.add\("paired-conjugation"\)/);
  assert.match(html, /table\.classList\.add\("one-track"\)/);
  assert.match(html, /event\.target===event\.currentTarget/);
  assert.match(html, /e\.key==="Escape"/);
  assert.doesNotMatch(html, /reviewModalKicker/);
  assert.doesNotMatch(html, /reviewModalTitle/);
  assert.doesNotMatch(html, /`正解例・\$\{item\.label\}`/);
  assert.doesNotMatch(html, /`\$\{item\.lemma\}の活用表`/);
  assert.doesNotMatch(html, /class="review-full-table"/);
  assert.doesNotMatch(html, /className="review-example"/);
});

test('conj: review randomly chooses a word in the selected group and shows its example', () => {
  assert.match(html, /exampleItems:\[\]/);
  assert.match(html, /group\.exampleItems\.push\(item\)/);
  assert.match(html, /function randomReviewItem\(candidates\)/);
  assert.match(html, /Math\.floor\(Math\.random\(\)\*candidates\.length\)/);
  assert.match(html, /openReviewModal\(randomReviewItem\(ring\.exampleItems\)\)/);
  assert.match(html, /text\.innerHTML=highlightExample\(item\)/);
});

test('conj: kind rings keep textbook order, group auxiliaries by word, and mark weak ones after three answers', () => {
  assert.match(html, /const MIN_WEAK_ATTEMPTS=3;/);
  assert.match(html, /const groupKey=pos==="aux" \? item\.id : broadKind\(item\.kind\);/);
  assert.match(html, /const measured=rings\.filter\(ring=>ring\.n>=MIN_WEAK_ATTEMPTS\);/);
  assert.match(html, /stats\.recent=\(stats\.recent\+\(ok\?"1":"0"\)\)\.slice\(-RECENT_WINDOW\);/);
  assert.match(html, /stats\.recent\.length \? Math\.round\(\(recentCorrect\/stats\.recent\.length\)\*100\)\+"%" : "—"/);
});

test('conj: every runtime 形容動詞 heading resolves to kana, leaving kanji for the aid line', () => {
  const read = (name: string) =>
    JSON.parse(readFileSync(new URL(`../../conj/data/${name}`, import.meta.url), 'utf8'));
  const pool = read('adjectival-noun-lemma-pool.json').lemmas as { lemma: string; paradigmId: string; exampleIds: string[] }[];
  const annotations = new Map(
    (read('adjectival-noun-lexical-annotations.json').annotations as { id: string; displayLemma?: string }[])
      .map((a) => [a.id, a]),
  );
  const mapSrc = html.match(/const HISTORICAL_KANA_HEADINGS=\{([\s\S]*?)\};/);
  assert.ok(mapSrc);
  const headings = new Set([...mapSrc[1].matchAll(/"([^"]+)":"[^"]+"/g)].map((m) => m[1]));
  const kanji = /[一-龯々]/;
  const missing = pool
    .map((lemma) => {
      const stems = lemma.exampleIds.map((id) => annotations.get(id)?.displayLemma);
      const stable = stems.length && stems.every((s) => s && s === stems[0]) ? stems[0] : null;
      const suffix = lemma.paradigmId === 'adjv-tari' ? 'たり' : 'なり';
      return stable ? stable + suffix : lemma.lemma;
    })
    .filter((display) => kanji.test(display) && !headings.has(display));
  assert.deepEqual(missing, []);
});

test('conj: 形容動詞 show reviewed public examples, credited once rather than per example', () => {
  const read = (name: string) =>
    JSON.parse(readFileSync(new URL(`../../conj/data/${name}`, import.meta.url), 'utf8'));
  const pool = new Set((read('adjectival-noun-lemma-pool.json').lemmas as { id: string }[]).map((l) => l.id));
  const records = read('adjectival-noun-public-examples.json').records as Record<string, unknown>[];
  const shown = records.filter((r) =>
    r.exampleEnabledPublic === true && r.rightsVerified === true && r.targetVerified === true && r.excerptReviewed === true);
  assert.ok(shown.length > 0);
  for (const r of shown) {
    assert.ok(pool.has(r.lemmaId as string), String(r.id));
    assert.ok((r.example as string).includes(r.publicTarget as string), String(r.id));
    assert.ok(r.sourceLabel && r.sourceUrl && r.sourceLicense, String(r.id));
  }

  const adapter = readFileSync(new URL('../../conj/adjv-runtime-adapter.js', import.meta.url), 'utf8');
  assert.match(adapter, /r\.exampleEnabledPublic!==true \|\| r\.rightsVerified!==true\s*\|\| r\.targetVerified!==true \|\| r\.excerptReviewed!==true/);
  assert.match(html, /publicExamples=await window\.ConjAdjvRuntime\.loadPublicExamples/);
  assert.match(html, /target:ex\.publicTarget/);
  // Examples show only the work name; sources are listed once, in a popup.
  assert.match(html, /source:ex\.work,/);
  assert.match(html, /source:quote\.work,/);
  assert.doesNotMatch(html, /source:ex\.sourceLabel/);
  assert.match(html, /<button class="source-credits-link" id="openSourceCredits" type="button" hidden>用例の出典<\/button>/);
  assert.match(html, /<dialog class="source-credits" id="sourceCredits"/);
  assert.match(html, /renderSourceCredits\(\[\.\.\.publicExamples\.values\(\)\],chj\)/);
  assert.match(html, /\.example-text\.is-prose\{white-space:normal !important\}/);
});

// CHJ の引用は公開ツリーに無い（許可リストで保留。tools/conj-layout-check/held-data.ts）。作業リポジトリでは必ず実行する。
const chjTest = chjQuotationsExpected() ? test : test.skip;

chjTest('conj: every runtime 形容動詞 without open text gets a quoted CHJ example', () => {
  const read = (name: string) =>
    JSON.parse(readFileSync(new URL(`../../conj/data/${name}`, import.meta.url), 'utf8'));
  const pool = read('adjectival-noun-lemma-pool.json').lemmas as { id: string }[];
  const open = new Set((read('adjectival-noun-public-examples.json').records as { lemmaId: string }[]).map((r) => r.lemmaId));
  const chj = read('adjectival-noun-chj-quotations.json');
  assert.ok(chj.source.name && chj.source.url);
  const quoted = new Map((chj.records as { lemmaId: string; target: string; excerpt: string; occurrence: number; work: string }[])
    .map((r) => [r.lemmaId, r]));
  for (const lemma of pool) {
    if (open.has(lemma.id)) continue;
    const r = quoted.get(lemma.id);
    assert.ok(r, lemma.id);
    assert.ok(r.work, lemma.id);
    assert.ok(r.excerpt.split(r.target).length - 1 > r.occurrence, lemma.id);
  }
  assert.match(html, /chj=await window\.ConjAdjvRuntime\.loadChjQuotations/);
  assert.match(html, /occurrence:quote\.occurrence/);
});

test('conj: review card keeps the example within the table height so it does not scroll', () => {
  assert.match(html, /\.review-modal-study-layout \.example-panel\{\s*top:0;\s*bottom:0;\s*\}/);
  assert.match(html, /\.review-modal-study-layout \.example-text\{\s*min-height:0 !important;/);
  assert.match(html, /\.review-modal-card\{[\s\S]*?height:min\(88vh,700px\);/);
});

test('conj: 過ぐ (上二段) and 過ぐす (サ行四段) are separate items with matching examples', () => {
  assert.match(html, /\{id:"sugu",pos:"verb",label:"動詞",lemma:"過ぐ",kind:"ガ行上二段活用",[\s\S]*?poem:2,target:"すぎ",/);
  assert.match(html, /\{id:"sugusu",pos:"verb",label:"動詞",lemma:"過ぐす",kind:"サ行四段活用",\s*forms:\[F\(\["さ"\]\),F\(\["し"\]\),F\(\["す"\]\),F\(\["す"\]\),F\(\["せ"\]\),F\(\["せ"\]\)\],\s*poem:19,target:"すぐし",/);
  assert.match(html, /"過ぐす":"すぐす"/);
});

test('conj: 忍ぶ follows its example しのぶれど as バ行上二段', () => {
  assert.match(html, /\{id:"shinobu",pos:"verb",label:"動詞",lemma:"忍ぶ",kind:"バ行上二段活用",\s*forms:\[F\(\["び"\]\),F\(\["び"\]\),F\(\["ぶ"\]\),F\(\["ぶる"\]\),F\(\["ぶれ"\]\),F\(\["びよ"\]\)\],\s*poem:39,target:"しのぶれ",/);
});

test('conj: source list covers every part of speech, not only 形容動詞', () => {
  assert.match(html, /<p>用例は、次の資料から短く引用しています（空白を詰めて掲載）。<\/p>/);
  assert.doesNotMatch(html, /形容動詞の用例は、次の資料から/);
  assert.match(html, /addGroup\(\["『小倉百人一首』"\],\[\["和歌の用例（歌番号と作者は各用例に表示）"\]\]\)/);
  assert.match(html, /古典作品（作品名は各用例に表示）/);
  // Grouped by provider and license, then by work.
  assert.match(html, /const key=provider\+"\|"\+r\.sourceLicense;/);
  assert.match(html, /const workKey=work\+"\|"\+edition;/);
});

test('conj: no caption under the title, and the title uses the UI round gothic', () => {
  assert.doesNotMatch(html, /app-subtitle|活用表を、静かに、何度でも。/);
  const css = readFileSync(new URL('../../conj/branding.css', import.meta.url), 'utf8');
  assert.match(css, /h1 \{\s*font-family: var\(--conj-font-ui\);/);
});

test('conj: home-screen name is 活用ノート on iOS and Android', () => {
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="活用ノート">/);
  const manifest = JSON.parse(readFileSync(new URL('../../conj/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.short_name, '活用ノート');
});

test('conj: install guide detects home-screen launch and offers to add it otherwise', () => {
  assert.match(html, /function isStandaloneLaunch\(\)\{/);
  assert.match(html, /window\.matchMedia\?\.\("\(display-mode: standalone\)"\)\.matches===true/);
  assert.match(html, /navigator\.standalone===true/);
  assert.match(html, /if\(isStandaloneLaunch\(\) \|\| installNoticeWasDismissed\(\) \|\| installNoticeWasSessionHidden\(\)\) return;/);
});

function plain(text) {
  return text.replace(/<wbr>/g, '');
}

test('conj: install guide shows the iOS share icon wording and an SVG labeled 共有', () => {
  const iosTextMatch = html.match(/textEl\.innerHTML="共有ボタン"\+shareIconSvg\+"([^"]*)";/);
  assert.ok(iosTextMatch);
  assert.equal(plain(iosTextMatch[1]), 'からホーム画面に追加すると、アプリとして扱えます');
  assert.match(html, /viewBox="0 0 24 24" role="img" aria-label="共有"/);
});

test('conj: install guide has button-driven wording for the install-prompt and menu-guide cases', () => {
  const addTextMatch = html.match(/textEl\.innerHTML="([^"]*追加すると[^"]*)";\s*\n\s*addBtn\.hidden=false;/);
  assert.ok(addTextMatch);
  assert.equal(plain(addTextMatch[1]), 'ホーム画面に追加すると、アプリとして扱えます');

  const menuTextMatch = html.match(/textEl\.innerHTML="([^"]*ホーム画面に追加[^"]*)";\s*\n\s*addBtn\.hidden=true;\s*\n\s*\}\s*\n\s*guide\.hidden=false;/);
  assert.ok(menuTextMatch);
  assert.equal(plain(menuTextMatch[1]), 'メニューの「ホーム画面に追加」でアプリとして扱えます');
});

test('conj: install guide offers three actions instead of a corner ×, and distinguishes session vs permanent dismissal', () => {
  assert.doesNotMatch(html, /install-guide__dismiss/);
  assert.match(html, /<button id="installGuideAdd" class="install-guide__btn install-guide__btn--primary" type="button" hidden>ホーム画面に追加する<\/button>/);
  assert.match(html, /<button id="installGuideLater" class="install-guide__btn" type="button">今は追加しない<\/button>/);
  assert.match(html, /<button id="installGuideNever" class="install-guide__btn" type="button">今後は表示しない<\/button>/);

  assert.match(html, /const INSTALL_NOTICE_KEY="conjInstallNoticeDismissed";/);
  assert.match(html, /const INSTALL_NOTICE_SESSION_KEY="conjInstallNoticeSessionHidden";/);
  assert.match(html, /localStorage\.getItem\(INSTALL_NOTICE_KEY\)==="true"/);
  assert.match(html, /localStorage\.setItem\(INSTALL_NOTICE_KEY,"true"\)/);
  assert.match(html, /sessionStorage\.getItem\(INSTALL_NOTICE_SESSION_KEY\)==="true"/);
  assert.match(html, /sessionStorage\.setItem\(INSTALL_NOTICE_SESSION_KEY,"true"\)/);

  assert.match(html, /laterBtn\.addEventListener\("click",dismissForSession\)/);
  assert.match(html, /neverBtn\.addEventListener\("click",dismissPermanently\)/);
});

test('conj: install guide resolves the add-to-home prompt outcome instead of hiding permanently on cancel', () => {
  assert.match(html, /const event=installPrompt;/);
  assert.match(html, /installPrompt=null;/);
  assert.match(html, /await event\.prompt\(\);/);
  assert.match(html, /const choice=await event\.userChoice;/);
  assert.match(html, /if\(choice\?\.outcome==="accepted"\)\{\s*\n\s*dismissPermanently\(\);\s*\n\s*\}else\{\s*\n\s*dismissForSession\(\);\s*\n\s*\}/);
  assert.match(html, /\}catch\{\s*\n\s*\/\/[^\n]*\n\s*dismissForSession\(\);\s*\n\s*\}/);
});

test('conj: install guide folds the numbered steps under its text, with the published pictures', () => {
  assert.match(html, /<p id="installGuideText" class="install-guide__text"><\/p>\s*<details id="installSteps" class="install-steps" hidden><summary>やり方を見る<\/summary><ol id="installStepsList"><\/ol><\/details>/);
  for (const step of [
    '左上の共有ボタンを押します。', 'このボタンを押します。見えないときは、「…」を押すと「共有」があります。', '出てきた画面で「表示を増やす」を押します。',
    '下へ動かして、「ホーム画面に追加」を押します。', '「追加」を押します。「Webアプリとして開く」が出ているときは、オンのままにします。',
    'Chrome の右上の「︙」を押します。', '「ホーム画面に追加」を押します。', '「インストール」か「追加」を押します。',
  ]) assert.ok(html.includes(`["${step}"`), step);
  const pictures = new Set([...html.matchAll(/"(install-steps\/[\w-]+\.webp)"/g)].map((match) => match[1]));
  assert.equal(pictures.size, 5);
  for (const picture of pictures) assert.ok(existsSync(`conj/${picture}`), picture);
  // ブラウザが追加のボタンを出せるときは、手順を出さない。
  assert.match(html, /renderInstallSteps\(installPrompt \? "other" : installPlatform\(installForIos\)\);/);
});

test('conj: install guide sits outside the study card, near the source-credits link', () => {
  assert.match(
    html,
    /<button class="source-credits-link" id="openSourceCredits" type="button" hidden>用例の出典<\/button>\s*<section class="install-guide" id="installGuide" hidden aria-label="ホーム画面への追加">/,
  );
  assert.doesNotMatch(html, /<main class="card">[\s\S]*id="installGuide"[\s\S]*<\/main>/);
});


test('conj: work3 theme system exposes 5 named color schemes, defaults to coffee, and keeps universal/record colors fixed', () => {
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch);
  const css = styleMatch[1];

  const rootMatch = css.match(/:root\{([\s\S]*?)\}/);
  assert.ok(rootMatch);
  const rootBody = rootMatch[1];

  const themeMatches: Record<string, RegExpMatchArray> = {};
  for (const name of ['matcha', 'indigo', 'sumi', 'sakura']) {
    const m = css.match(new RegExp(`:root\\[data-theme="${name}"\\]\\{([\\s\\S]*?)\\}`));
    assert.ok(m, name);
    themeMatches[name] = m;
  }

  const parseVars = (body: string) => {
    const map = new Map<string, string>();
    for (const m of body.matchAll(/--([a-z0-9-]+):([^;]+);/g)) map.set(m[1], m[2]);
    return map;
  };
  const rootVars = parseVars(rootBody);
  const themeVars: Record<string, Map<string, string>> = {};
  for (const [name, m] of Object.entries(themeMatches)) themeVars[name] = parseVars(m[1]);

  // default (no data-theme attribute) is the coffee scheme
  assert.strictEqual(rootVars.get('bg'), '#fbf9f7');
  assert.strictEqual(rootVars.get('accent'), '#a68c6f');

  // matcha preserves the exact colors that were the default before work3
  assert.strictEqual(themeVars.matcha.get('bg'), '#f7fbfa');
  assert.strictEqual(themeVars.matcha.get('accent'), '#6fa696');
  assert.strictEqual(themeVars.matcha.get('accent-strong'), '#477d70');

  // the other two named schemes are present with distinct accent hues
  assert.strictEqual(themeVars.indigo.get('accent'), '#6f7ea6');
  assert.strictEqual(themeVars.sumi.get('accent'), '#878e8c');
  assert.strictEqual(themeVars.sakura.get('accent'), '#a66f7f');

  // universal semantic colors (correctness feedback, error state, modal backdrop) never change with theme
  const UNIVERSAL = [
    'good',
    'bad',
    'danger-ink',
    'review-error-border-base',
    'review-error-ink-base',
    'review-error-border',
    'review-error-bg',
    'review-error-ink',
    'source-backdrop',
  ];
  for (const key of UNIVERSAL) {
    assert.ok(rootVars.has(key), key);
    for (const [name, vars] of Object.entries(themeVars)) {
      if (vars.has(key)) assert.strictEqual(vars.get(key), rootVars.get(key), `${name}:${key}`);
    }
  }

  // record POS palette and donut base color stay out of :root and every theme block, in every scheme
  assert.doesNotMatch(rootBody, /--record-(?:verb|adj|adjv|aux|empty|donut-base):/);
  for (const [name, m] of Object.entries(themeMatches)) {
    assert.doesNotMatch(m[1], /--record-(?:verb|adj|adjv|aux|empty|donut-base):/, name);
  }

  const lastThemeEnd = Math.max(...Object.values(themeMatches).map((m) => m.index! + m[0].length));
  const cssBody = css.slice(lastThemeEnd);
  assert.match(
    cssBody,
    /\/\* ===== v42: muted ink-citrus record palette ===== \*\/\s*\.record-screen\{\s*--record-verb:#935568;\s*--record-adj:#b77d55;\s*--record-adjv:#39756f;\s*--record-aux:#3d566b;\s*--record-empty:#e8eef1;/,
  );
  assert.match(cssBody, /\.record-donut\{[\s\S]*?background:#e7f1ee;/);
  assert.doesNotMatch(cssBody, /\.record-donut\{[^}]*background:var\(--record-empty\)/);

  const themedBody = cssBody
    .replace(/\s*--record-(?:verb|adj|adjv|aux|empty):#[0-9a-fA-F]+;/g, '')
    .replace(/background:#e7f1ee;/, 'background:fixed-record-donut;')
    // the theme-picker swatch dots are deliberately fixed previews of each named theme's own
    // accent color, independent of whichever theme is currently active (checked separately below)
    .replace(/\.theme-swatch\[data-theme="[a-z]+"\] \.theme-swatch__dot\{background:#[0-9a-fA-F]+\}/g, '');
  assert.doesNotMatch(themedBody, /#[0-9a-fA-F]{3,8}\b/);

  for (const line of cssBody.split('\n').filter((line) => line.includes('rgba('))) {
    assert.match(line, /box-shadow:/, line.trim());
  }

  assert.match(cssBody, /body\{background:[\s\S]*?var\(--page-glow-primary\)[\s\S]*?var\(--page-glow-secondary\)[\s\S]*?var\(--bg\)/);
  assert.match(cssBody, /td\.editable:hover\{background:var\(--editable-hover\)\}/);
  assert.match(cssBody, /td\.selected\{background:var\(--editable-selected\)\}/);
  assert.match(cssBody, /\.kind-ring\.is-weak\{border-color:var\(--review-error-border\);background:var\(--review-error-bg\)\}/);
  assert.match(cssBody, /\.kind-ring:hover\{background:var\(--review-hover-bg\)\}/);
  assert.match(cssBody, /\.record-screen\{[\s\S]*?var\(--record-glow-primary\)[\s\S]*?var\(--record-glow-secondary\)[\s\S]*?var\(--bg\)/);
});

test('conj: theme picker is a set of mood-swatch buttons, not a dropdown, and applies before first paint', () => {
  const pickerMatch = html.match(/<div class="theme-picker" id="themePicker" role="group" aria-label="配色テーマ">([\s\S]*?)<\/div>/);
  assert.ok(pickerMatch);
  const picker = pickerMatch[1];
  for (const [theme, label] of [
    ['coffee', '珈琲'],
    ['matcha', '抹茶'],
    ['indigo', '藍'],
    ['sumi', '墨'],
    ['sakura', '桜'],
  ]) {
    assert.match(
      picker,
      new RegExp(`<button class="theme-swatch" type="button" data-theme="${theme}" aria-pressed="false"><span class="theme-swatch__dot" aria-hidden="true"></span>${label}</button>`),
    );
  }
  assert.doesNotMatch(html, /<select id="themeSelect"/);

  // each swatch's dot previews that named theme's own accent color, independent of which theme is currently active
  const swatchDotColors = {
    coffee: '#a68c6f',
    matcha: '#6fa696',
    indigo: '#6f7ea6',
    sumi: '#878e8c',
    sakura: '#a66f7f',
  };
  for (const [theme, hex] of Object.entries(swatchDotColors)) {
    assert.match(html, new RegExp(`\\.theme-swatch\\[data-theme="${theme}"\\] \\.theme-swatch__dot\\{background:${hex}\\}`));
  }

  // an early, synchronous head script restores a saved non-default theme before <style> is parsed, avoiding a flash of the wrong theme
  const headScript = html.match(/<meta name="theme-color"[^>]*>\s*<script>([\s\S]*?)<\/script>\s*<style>/);
  assert.ok(headScript);
  assert.match(headScript[1], /localStorage\.getItem\("conjTheme"\)/);
  assert.match(headScript[1], /document\.documentElement\.setAttribute\("data-theme",t\)/);

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const script = scriptMatch[1];
  assert.match(script, /const CONJ_THEMES=\["coffee","matcha","indigo","sumi","sakura"\];/);
  assert.match(script, /function applyConjTheme\(theme\)\{[\s\S]*?root\.removeAttribute\("data-theme"\)[\s\S]*?root\.setAttribute\("data-theme",theme\)/);
  assert.match(script, /function initThemeSwitcher\(\)\{\s*const buttons=\[\.\.\.document\.querySelectorAll\("#themePicker \.theme-swatch"\)\];/);
  assert.match(script, /button\.setAttribute\("aria-pressed",String\(button\.dataset\.theme===theme\)\)/);
  assert.match(script, /localStorage\.setItem\("conjTheme",next\)/);
  assert.match(script, /async function bootConj\(\)\{\s*initThemeSwitcher\(\);/);
});

test('conj: work4 settings screen hosts the theme picker plus record export/import/erase controls', () => {
  // settings is a wordless gear icon button (identified by aria-label, not visible text)
  assert.match(html, /<button class="ghost icon-button" id="openSettings" type="button" aria-label="設定">\s*<svg class="settings-icon"/);
  assert.doesNotMatch(html, /<button[^>]*id="openSettings"[^>]*>\s*設定\s*<\/button>/);
  assert.match(html, /<dialog class="settings-dialog" id="settingsDialog" aria-labelledby="settingsTitle">/);

  const dialogMatch = html.match(/<dialog class="settings-dialog"[\s\S]*?<\/dialog>/);
  assert.ok(dialogMatch);
  const dialog = dialogMatch[0];

  // the theme picker lives inside the settings dialog, not as a standalone toolbar control
  assert.match(dialog, /<div class="theme-picker" id="themePicker" role="group" aria-label="配色テーマ">/);

  assert.match(dialog, /<button class="ghost" id="exportRecord" type="button">書き出す<\/button>/);
  assert.match(dialog, /<button class="ghost" id="importRecordTrigger" type="button">読み込む<\/button>/);
  assert.match(dialog, /<input type="file" id="importRecordFile" accept="application\/json,\.json" hidden>/);
  assert.match(dialog, /<button class="ghost settings-danger" id="eraseRecord" type="button">消去する<\/button>/);

  // erasing shows an explicit, unmistakable confirmation before touching storage - never a single click, never a native confirm()
  assert.match(dialog, /<div class="settings-erase-confirm" id="eraseConfirm" hidden>/);
  assert.match(dialog, /<p class="settings-erase-confirm__text">本当に消去しますか？もとには戻せません。<\/p>/);
  assert.match(dialog, /<button class="ghost settings-danger" id="eraseConfirmYes" type="button">消去する<\/button>/);
  assert.match(dialog, /<button class="ghost" id="eraseConfirmCancel" type="button">キャンセル<\/button>/);

  assert.match(dialog, /<p class="settings-record-status" id="settingsRecordStatus" role="status"><\/p>/);

  // the danger action color is a universal semantic token, not part of the theme rotation
  assert.match(html, /\.settings-danger\{color:var\(--danger-ink\)\}/);

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const script = scriptMatch[1];

  // Export the canonical ledger, including protected legacy baselines.
  assert.match(script, /function exportRecord\(\)\{[\s\S]*?ConjRecordTransfer\.exportRecord\(localStorage\)/);
  assert.match(script, /a\.download=`katsuyo-record-\$\{stamp\}\.json`;/);

  // Preview and explicit confirmation precede the non-destructive commit.
  assert.match(script, /async function importRecordFromText\(text\)\{[\s\S]*?previewImport\(localStorage,text\)[\s\S]*?window\.confirm\([\s\S]*?commitImport\(localStorage,plan\)/);

  // erase is a two-step flow: the first click only reveals the confirm panel, a second explicit click on eraseConfirmYes performs it
  assert.match(script, /function armEraseRecord\(\)\{\s*document\.getElementById\("eraseRecord"\)\.hidden=true;\s*document\.getElementById\("eraseConfirm"\)\.hidden=false;\s*\}/);
  assert.match(script, /function confirmEraseRecord\(\)\{[\s\S]*?localStorage\.removeItem\(RECORD_STORAGE_KEY\);[\s\S]*?stats=normalizeStats\(\{\}\);/);
  assert.match(script, /document\.getElementById\("eraseRecord"\)\.addEventListener\("click",armEraseRecord\);/);
  assert.match(script, /document\.getElementById\("eraseConfirmYes"\)\.addEventListener\("click",confirmEraseRecord\);/);
  assert.match(script, /document\.getElementById\("eraseConfirmCancel"\)\.addEventListener\("click",resetEraseRecordArm\);/);

  assert.match(script, /const RECORD_STORAGE_KEY="katsuyoProtoV37";/);
  assert.match(script, /function refreshAfterRecordChange\(\)\{\s*absorbRecords\(\);\s*updateLevelUI\(\);\s*updateScore\(\);\s*if\(!document\.getElementById\("recordScreen"\)\.hidden\) renderRecord\(\);\s*\}/);

  // opening the settings dialog resets any leftover erase confirmation state from a previous visit
  assert.match(script, /document\.getElementById\("openSettings"\)\.addEventListener\("click",\(\)=>\{\s*setSettingsRecordStatus\(""\);\s*resetEraseRecordArm\(\);\s*document\.getElementById\("settingsDialog"\)\.showModal\(\);/);
  assert.match(script, /document\.getElementById\("settingsDialog"\)\.addEventListener\("close",resetEraseRecordArm\);/);

  // Escape/Enter handling for the study screen ignores keystrokes while the settings dialog is open, like it already does for the source-credits dialog
  assert.match(script, /if\(document\.getElementById\("sourceCredits"\)\.open\) return;\s*if\(document\.getElementById\("settingsDialog"\)\.open\) return;/);
});

test('conj: work4.7 CHJ excerpt ellipsis rotates to match vertical reading direction', () => {
  // .example-text forces text-orientation:upright so kana/kanji stay upright, but that also
  // keeps "…" lying on its side; a dedicated rule rotates just that character back in line
  assert.match(html, /\.v-ellipsis\{text-orientation:sideways\}/);

  const helperSrc = html.match(/function markVerticalEllipsis\(html\)\{[\s\S]*?\n\}/);
  assert.ok(helperSrc);
  const src = html.match(/function highlight\(text,target,occurrence\)\{[\s\S]*?\n\}/);
  assert.ok(src);
  const highlight = new Function(`${helperSrc[0]}\n${src[0]}; return highlight;`)() as
    (text: string, target: string, occurrence?: number) => string;

  // both a leading/trailing excerpt-edge ellipsis and one produced alongside a <mark> highlight are wrapped
  assert.strictEqual(
    highlight('…屋のさまも…', '', 0),
    '<span class="v-ellipsis">…</span>屋のさまも<span class="v-ellipsis">…</span>',
  );
  assert.strictEqual(
    highlight('…ふれる白雪…', 'ふれ', 0),
    '<span class="v-ellipsis">…</span><mark>ふれ</mark>る白雪<span class="v-ellipsis">…</span>',
  );

  // every excerpt-edge "…" actually present in the CHJ quotation data is reachable through the same wrapper
  // （CHJ の引用は公開ツリーに無い。作業リポジトリでは chjQuotationsExpected() が常に true）
  if (!chjQuotationsExpected()) return;
  const chj = JSON.parse(
    readFileSync(new URL('../../conj/data/adjectival-noun-chj-quotations.json', import.meta.url), 'utf8'),
  );
  const excerptsWithEllipsis = chj.records
    .map((record: any) => record.excerpt)
    .filter((excerpt: unknown): excerpt is string => typeof excerpt === 'string' && excerpt.includes('…'));
  assert.ok(excerptsWithEllipsis.length > 0);
  for (const excerpt of excerptsWithEllipsis.slice(0, 5)) {
    assert.match(highlight(excerpt, '', 0), /<span class="v-ellipsis">…<\/span>/);
  }
});

test('conj: toggling the 用例 checkbox does not reset an already-answered question back to its unanswered button state', () => {
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const script = scriptMatch[1];

  // toggling the checkbox must call the dedicated visibility-only helper, never the full render(),
  // which unconditionally shows 採点/答えを見る and hides 次の問題 regardless of the real answered state
  assert.match(script, /document\.getElementById\("showExample"\)\.onchange=\(\)=>current&&applyExampleVisibility\(\);/);
  assert.doesNotMatch(script, /document\.getElementById\("showExample"\)\.onchange=\(\)=>current&&render\(\);/);

  // the helper only touches the example panel/layout and the height sync, not the answered-state buttons
  const helperMatch = script.match(/function applyExampleVisibility\(\)\{([\s\S]*?)\n\}/);
  assert.ok(helperMatch);
  const helper = helperMatch[1];
  assert.match(helper, /document\.getElementById\("examplePanel"\)\.style\.display=showing\?"block":"none";/);
  assert.match(helper, /syncStudyHeights/);
  assert.doesNotMatch(helper, /getElementById\("check"\)/);
  assert.doesNotMatch(helper, /getElementById\("reveal"\)/);
  assert.doesNotMatch(helper, /getElementById\("next"\)/);

  // render() (used for an actual new question) still applies example visibility as part of its full reset
  assert.match(script, /function render\(\)\{[\s\S]*?applyExampleVisibility\(\);[\s\S]*?renderTable\(\);/);
});

test('conj: activation-form labels (未然形 etc.) are stacked one character per line without writing-mode', () => {
  // iPad Safari mis-measures vertical writing inside table cells: a vertical-rl <th> widened the label
  // column, and a vertical-rl child laid the characters out side by side. Stack the characters with a
  // 1em-wide horizontal box instead, which every engine lays out the same way.
  assert.match(html, /\.katsuyo th\.label \.label-text\{display:inline-block;vertical-align:middle;width:1em;white-space:normal;word-break:break-all;overflow-wrap:anywhere;line-height:1\.18;text-align:center\}/);
  const labelRules = html.match(/\.katsuyo th\.label(?: \.label-text)?\{[^}]*\}/g) ?? [];
  assert.ok(labelRules.length >= 2);
  for (const rule of labelRules) assert.doesNotMatch(rule, /writing-mode/);

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const script = scriptMatch[1];

  // every label cell, in the main study table and the review modal alike, goes through the
  // same builder so the fix (and any future change) can't drift out of sync between the two
  const builderSrc = script.match(/function makeLabelCell\(name\)\{[\s\S]*?\n\}/);
  assert.ok(builderSrc);
  assert.match(builderSrc[0], /th\.className="label";/);
  assert.match(builderSrc[0], /span\.className="label-text";/);
  assert.match(builderSrc[0], /span\.textContent=name;/);
  assert.match(builderSrc[0], /th\.appendChild\(span\);/);

  assert.doesNotMatch(script, /const th=document\.createElement\("th"\);\s*th\.className="label";\s*th\.textContent=name;/);
  const labelCellCallSites = [...script.matchAll(/makeLabelCell\(name\)/g)];
  assert.ok(labelCellCallSites.length >= 8, `expected every label-cell site (main table x4 shapes, review modal x4 shapes) to use makeLabelCell(), found ${labelCellCallSites.length}`);
});

test('conj: question selection favors items with fewer past attempts, without excluding any', () => {
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const script = scriptMatch[1];

  const countsSrc = script.match(/function itemAttemptCounts\(\)\{[\s\S]*?\n\}/);
  assert.ok(countsSrc);
  const pickSrc = script.match(/function pickWeightedQuestion\(list\)\{[\s\S]*?\n\}/);
  assert.ok(pickSrc);

  // itemAttemptCounts sums c+w across every slot key for a given item id (the part before the first ":")
  const stats = {
    slots: {
      'yodan:mizen:0': { c: 8, w: 2 },
      'yodan:renyo:0': { c: 5, w: 1 },
      'kahen:mizen:0': undefined,
    },
  };
  const { itemAttemptCounts: counts2 } = new Function(
    'stats',
    `${countsSrc[0]}\nreturn {itemAttemptCounts};`,
  )(stats);
  const attempts = counts2();
  assert.strictEqual(attempts.get('yodan'), 16);
  assert.strictEqual(attempts.get('kahen') ?? 0, 0);

  // an item absent from stats entirely (never drawn before, e.g. a rare kind like カ変)
  // must end up picked far more often than its plain 1-of-N share, but never guaranteed
  const pool = [{ id: 'kahen' }, ...Array.from({ length: 19 }, (_, i) => ({ id: `practiced${i}` }))];
  // give every "practiced" item the same non-zero attempt count so only kahen's zero-count stands out
  const heavyStats = { slots: Object.fromEntries(pool.filter(x => x.id !== 'kahen').map(x => [`${x.id}:mizen:0`, { c: 10, w: 0 }])) };
  const { pickWeightedQuestion: pickHeavy } = new Function(
    'stats',
    `${countsSrc[0]}\n${pickSrc[0]}\nreturn {pickWeightedQuestion};`,
  )(heavyStats);

  let kahenPicks = 0;
  let otherPicksSeen = new Set();
  const trials = 4000;
  for (let i = 0; i < trials; i++) {
    const picked = pickHeavy(pool);
    if (picked.id === 'kahen') kahenPicks++;
    else otherPicksSeen.add(picked.id);
  }
  // with 20 items uniformly it would land on kahen about 5% of the time; being the only
  // unpracticed item it should land far more often than that (loose bound to avoid flakiness)
  assert.ok(kahenPicks / trials > 0.15, `expected kahen to be picked disproportionately often, got ${kahenPicks}/${trials}`);
  // it must not be the only possible outcome - other items still get drawn sometimes
  assert.ok(otherPicksSeen.size > 1, 'other items must still be reachable, not excluded entirely');
});

test('conj: donut center shows the cumulative total; stats show 正答数 (累計) and recent + cumulative accuracy', () => {
  assert.doesNotMatch(html, /record-stat-questions/);
  assert.match(html, /<div class="record-stat record-stat-correct">\s*<dt>正答数<small>\(累計\)<\/small><\/dt>\s*<dd id="recordCorrectCells">0<\/dd>/);
  assert.match(html, /chart\.classList\.toggle\("is-long",String\(total\)\.length>=4\);/);
  assert.match(html, /\.record-overview \.record-donut\.is-long \.record-donut-center strong\{font-size:16px\}/);
  assert.match(html, /<dd class="record-accuracy-pair">[\s\S]*?<small>直近<\/small><b id="recordRecentAccuracy">—<\/b>[\s\S]*?<small>累計<\/small><b id="recordAccuracy">0%<\/b>/);
  assert.match(html, /\.record-overview \.record-grid \.record-stat\{[\s\S]*?flex-direction:column;/);
  assert.match(html, /const RECENT_WINDOW=100;/);
  assert.match(html, /recent:normalizeRecent\(safe\.recent\),/);
  assert.match(html, /stats\.recent=\(stats\.recent\+\(ok\?"1":"0"\)\)\.slice\(-RECENT_WINDOW\);/);
  assert.match(html, /stats\.recent\.length \? Math\.round\(\(recentCorrect\/stats\.recent\.length\)\*100\)\+"%" : "—"/);
});

test('conj: mastery is accuracy times coverage, and weak rings are the lowest measured ones', () => {
  const block = html.match(/\/\/ 判別モードの累計（stats\.quiz\.totals）[\s\S]*?\n  return rings;\n\}/)?.[0];
  assert.ok(block);
  const make = (items: unknown[], stats: unknown) => new Function('items', 'stats', `
    function broadKind(kind){
      const regular=String(kind).match(/^(.+?)行(四段|上二段|下二段|上一段|下一段)活用$/);
      return regular ? regular[2]+"活用" : kind;
    }
    ${block}
    return {recordTotals,itemRecordTotals,masteryOf,kindRings,kindRingLabel};`)(items, stats);
  const row = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => [x]);
  const items = [
    { id: 'v1', pos: 'verb', kind: 'カ行四段活用', forms: row },
    { id: 'v2', pos: 'verb', kind: 'ラ行下二段活用', forms: row },
    { id: 'v3', pos: 'verb', kind: 'ハ行上二段活用', forms: row },
    { id: 'v4', pos: 'verb', kind: 'マ行上一段活用', forms: row },
    { id: 't1', pos: 'aux', kind: '形容動詞型', lemma: 'たり', forms: row },
  ];
  const stats = {
    correctCells: 6, gradedCells: 8,
    slots: { 'v1:main:0': { c: 3, w: 1 }, 'v1:main:1': { c: 1, w: 0 }, 'v2:main:0': { c: 1, w: 2 }, 'v3:main:5': { c: 1, w: 0 } },
    quiz: { totals: { correct: 2, total: 2, byPos: {}, byForm: {}, byItem: { v1: { c: 1, n: 1 }, v3: { c: 1, n: 1 } }, byCell: { 'v1:2': { c: 1, n: 1 } } } },
  };
  const api = make(items, stats);
  assert.deepEqual(api.recordTotals(), { correct: 8, total: 10 });
  // 四段 counts table and identification answers: 5/6 correct, 3 of 6 cells tried -> 42%
  const rings = api.kindRings('verb', api.itemRecordTotals());
  assert.deepEqual(rings.map((r: { label: string }) => r.label), ['四段', '上一段', '上二段', '下二段']);
  assert.deepEqual(rings.map((r: { value: number }) => r.value), [42, 0, 17, 6]);
  // only rings with three or more answers can be weak; 下二段 is the lower of 四段 and 下二段
  assert.deepEqual(rings.map((r: { weak?: boolean }) => Boolean(r.weak)), [false, false, false, true]);
  assert.deepEqual(api.kindRingLabel(items[4]), { label: 'たり', note: '断定' });
});

test('conj: untouched kind rings are dashed and marked 未, not hidden', () => {
  assert.match(html, /button\.className="kind-ring"\+\(ring\.n \? "" : " is-untouched"\)/);
  assert.match(html, /\.kind-ring\.is-untouched \.kind-ring-meter::after\{[^}]*border:1\.5px dashed var\(--line-strong\)/);
  assert.doesNotMatch(html, /\.kind-ring\.is-thin/);
});

test('conj: 正答数 value is centered in the space right of its label', () => {
  assert.match(html, /\.record-overview \.record-grid \.record-stat-correct dd\{\s*flex:1 1 auto;\s*min-width:0;\s*text-align:center;/);
});

test('conj: table is centered in the card and the example fills the space to its left', () => {
  assert.match(html, /\.study-layout:not\(\.review-modal-study-layout\)\{\s*width:100%;\s*grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\);\s*grid-template-areas:"example table \.";/);
  assert.match(html, /\.study-layout:not\(\.review-modal-study-layout\) \.example-panel\{\s*justify-self:end;/);
  assert.match(html, /\.study-layout:not\(\.review-modal-study-layout\) \.example-text\{font-size:15\.5px\}/);
  assert.match(html, /function fitExampleText\(text\)\{/);
  assert.match(html, /fitExampleText\(text\);\n\}/);
});

test('conj: source credits keep the close button visible while the list scrolls', () => {
  assert.match(html, /\.source-credits\[open\]\{\s*display:flex;\s*flex-direction:column;\s*overflow:hidden;/);
  assert.match(html, /\.source-credits > #sourceCreditsList\{\s*flex:1 1 auto;\s*min-height:0;\s*overflow-y:auto;/);
});

test('conj: record screen entrance motion follows the final prototype without changing the recorded values', () => {
  // The app's main script defines bootConj; the card loader after it is a separate script.
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('async function bootConj')) ?? html;
  // Cards glide in from far right with transform/opacity only; horizontal overflow is clipped.
  assert.match(html, /\.record-screen\{overflow-x:hidden;--record-glide-x:78vw\}/);
  assert.match(html, /@keyframes record-glide\{\s*0%\{opacity:\.04;transform:translate3d\(var\(--record-glide-x\),0,0\) scale\(\.988\)\}/);
  assert.match(html, /\.record-glide\.is-in\{animation:record-glide \.86s cubic-bezier\(\.16,\.82,\.20,1\) var\(--record-glide-delay,0ms\) both\}/);
  // The donut draws all four colors at once from their own start angles; the default is the finished chart.
  assert.match(html, /@property --record-draw\{syntax:"<number>";inherits:false;initial-value:1\}/);
  assert.match(script, /const drawn=`calc\(\$\{start\}% \+ \$\{cursor-start\}% \* var\(--record-draw\)\)`;/);
  // The center disc is the donut hole: it stays visible, only its caption and total fade in.
  assert.match(html, /\.record-donut\.is-waiting \.record-donut-center > \*\{opacity:0\}/);
  assert.doesNotMatch(html, /\.record-donut\.is-(?:waiting|drawing) \.record-donut-center\{/);
  // Reduced motion shows the final state at once.
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)\{\s*\.record-glide\{opacity:1\}\s*\.record-glide\.is-in,\.record-donut\.is-drawing,\.record-donut\.is-drawing \.record-donut-center > \*\{animation:none\}/);
  // PC paints the waiting state for a frame, then staggers top-to-bottom (70ms); phones observe
  // stationary boxes and reveal each card once (75ms).
  assert.match(script, /staggerRecordGlide\(cards,70\)/);
  assert.match(script, /visible\.forEach\(card=>observer\.unobserve\(card\)\);\s*staggerRecordGlide\(visible,75\);/);
  assert.match(script, /function openRecord\(\)\{\s*renderRecord\(\);\s*document\.getElementById\("recordScreen"\)\.hidden=false;\s*playRecordMotion\(\);\s*\}/);
  // Counting ends on exactly the text renderRecord() wrote.
  assert.match(script, /counter\.written=p<1 \? format\(Math\.round\(target\*\(1-Math\.pow\(1-p,4\)\)\)\) : text;/);
});


test('conj: practice settings live in one dialog, and the gear keeps only display, record and sister apps', () => {
  const settings=html.match(/<dialog class="settings-dialog" id="settingsDialog"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  assert.deepEqual([...settings.matchAll(/data-settings-tab="(\w+)"[^>]*>([^<]+)<\/button>/g)].map(match=>[match[1],match[2]]),[['display','表示'],['record','記録'],['sister','姉妹アプリ']]);
  assert.deepEqual([...settings.matchAll(/data-settings-panel="(\w+)"/g)].map(match=>match[1]),['display','record','sister']);
  const study=html.match(/<dialog class="study-dialog" id="studyDialog"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  assert.match(study, /id="rowMode"[\s\S]*?<option value="auto">おまかせ<\/option>/);
  assert.match(study, /id="choiceScope"[\s\S]*?<option value="auto">おまかせ<\/option>/);
  assert.doesNotMatch(study, /id="rowMode"[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="input"/,'the row text-input mode is retired');
  assert.match(study, /id="supportLevel"> 活用表をいつも出す/);
  for(const id of ['rangePresets','rangeDetails','rangeCodeInput','teacherRangeRelease','showExample','quizMode','levelSlider']) assert.match(study,new RegExp(`id="${id}"`),id);
  assert.doesNotMatch(html, /習熟度に合わせる|tableLevelMode|tableManualLevel/);
  assert.match(html, /<label class="pos-control" hidden>品詞[\s\S]*?<select id="pos"/,'the old 品詞 select stays hidden as a compatibility bridge');
  assert.match(html, /id="rangeChip"/,'the range chip replaces the visible 品詞 select');
  assert.doesNotMatch(html, /id="quizControls"/,'card-local detailed controls moved into settings');
  assert.match(html, /<button class="level-badge" id="levelBadge" type="button"/,'one badge opens the explanation of the current level');
  assert.match(html, /<dialog [^>]*id="levelDialog"/);
  assert.doesNotMatch(html, /quizStage|ステージ|\bLv\d/);
  assert.match(html, /function activateSettingsTab\(name\)/);
});
