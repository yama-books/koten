// 出題設定（#studyDialog）。範囲・難しさ・モードを1枚で決め、変わったときだけ、閉じたあとに出し直す。
import assert from 'node:assert/strict';
import { settle, showTable, type Context, type Size } from './harness.ts';

const question = (page: any) => page.evaluate("JSON.stringify({id:current.id,blanks:[...blankSlots],answers,example:quizState&&quizState.example.exampleId})");
/** startSession() が呼ばれた回数。 */
const countDraws = (page: any) => page.evaluate("(()=>{const original=startSession;window.__draws=0;startSession=(...rest)=>{window.__draws++;return original(...rest);};})()");
const draws = (page: any) => page.evaluate('window.__draws');
const open = async (page: any) => { await page.locator('#rangeChip').click(); await settle(page); };
const start = async (page: any) => { await page.locator('#startStudy').click(); await settle(page); };
const pick = (page: any, name: string, value: string) => page.locator(`#studyDialog label:has(input[name="${name}"][value="${value}"])`).click();
const chip = async (page: any) => (await page.locator('#rangeChip').textContent()).replace(/\s+/g, ' ').trim();
const slide = (page: any, value: number) => page.locator('#levelSlider').evaluate((input: HTMLInputElement, next: number) => { input.value = String(next); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }, value);

export async function settings(context: Context): Promise<void> {
  await Promise.all([
    ...[{ width: 320, height: 568 }, { width: 820, height: 1180 }].flatMap((size) => [layout(context, size), levels(context, size)]),
    once(context), kept(context), teacher(context), desktop(context), startLevel(context),
  ]);
}

async function layout(context: Context, size: Size): Promise<void> {
  const tag = `${size.width}`;
  const page = await context.open(size);
  assert.equal(await chip(page), '出題：すべて ▾');
  await open(page);
  const dialog = page.locator('#studyDialog');
  assert.equal(await dialog.isVisible(), true, `${tag}: #rangeChip で開かない`);
  assert.equal(await page.evaluate('document.activeElement.id'), 'studyTitle');
  assert.deepEqual(await page.locator('#studyDialog h3').allTextContents(), ['何を練習する？', 'どこから出す？', '難しさは？', '見せ方']);
  assert.deepEqual(await page.locator('#studyDialog label:has(input[name="studyMode"])').allTextContents().then((list: string[]) => list.map((one) => one.trim())), ['活用表', '活用形', '活用の種類', '終止形']);
  for (const [mode, example, support, details] of [['table', true, false, false], ['form', false, true, false], ['type', false, true, true], ['lemma', false, true, false]] as const) {
    await pick(page, 'studyMode', mode);
    assert.deepEqual([await page.locator('#showExample').isVisible(), await page.locator('#supportLevel').isVisible(), await page.locator('#typeDetails').isVisible()], [example, support, details], `${tag} ${mode}: 見せ方か「細かく決める」が違う`);
  }
  // すべて開いても、横にはみ出さず、文字と押す範囲は足り、「この設定で始める」がいつも見える。
  await pick(page, 'levelMode', 'manual');
  await page.evaluate("document.querySelectorAll('#studyDialog details').forEach(one=>one.open=true)");
  // 押したときに縮む動きが終わってから測る。
  await page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one instanceof CSSTransition).map((one) => one.finished.catch(() => undefined))));
  const found = await page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('#studyDialog .study-body')!, start = document.getElementById('startStudy')!, small: string[] = [], hidden: number[] = [];
    for (const one of document.querySelectorAll<HTMLElement>('#studyDialog :is(button,summary,label:has(input:not([type=range])),select,input[type=text])')) {
      const box = one.getBoundingClientRect(), font = parseFloat(getComputedStyle(one).fontSize);
      if (box.width && (box.height < 43.5 || font < 14)) small.push(`${one.id || one.textContent!.trim()} ${box.height.toFixed(0)}px 文字${font}px`);
    }
    for (const top of [0, body.scrollHeight / 2, body.scrollHeight]) { body.scrollTop = top; const box = start.getBoundingClientRect(); const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2); if (box.bottom > innerHeight || hit !== start) hidden.push(top); }
    return { over: [document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth], small, hidden };
  });
  assert.deepEqual(found, { over: [0, 0], small: [], hidden: [] }, tag);
  await page.locator('#closeStudy').click();
  assert.equal(await dialog.isVisible(), false);

  // 歯車には「表示」「記録」「姉妹アプリ」だけ。
  await page.locator('#openSettings').click();
  assert.deepEqual(await page.locator('#settingsDialog [role=tab]').allTextContents(), ['表示', '記録', '姉妹アプリ']);
  assert.equal(await page.locator('[data-settings-tab="display"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#themePicker').isVisible(), true);
  const sizes = await page.locator('#settingsDialog :is([role=tab],#closeSettings)').evaluateAll((list: HTMLElement[]) => list.map((one) => [one.getBoundingClientRect().height, parseFloat(getComputedStyle(one).fontSize)]));
  assert.ok(sizes.every(([height, font]: number[]) => height >= 43.5 && font >= 14), `${tag}: 設定のタブか「閉じる」が小さい ${JSON.stringify(sizes)}`);
  // 姉妹アプリは、アイコンが読み込めて、公開先へ別の画面で開き、横にはみ出さない。
  await page.locator('[data-settings-tab="sister"]').click();
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.sister-apps img')].every((one) => one.complete));
  const sister = await page.evaluate(() => ({
    over: document.querySelector('#settingsDialog')!.scrollWidth - document.querySelector('#settingsDialog')!.clientWidth,
    links: [...document.querySelectorAll<HTMLAnchorElement>('.sister-apps a')].map((one) => [one.querySelector('.sister-apps__name')!.textContent, one.href, one.target, one.querySelector('img')!.naturalWidth > 0, one.getBoundingClientRect().height >= 44]),
  }));
  assert.deepEqual(sister, { over: 0, links: [
    ['百人一首練習帳', 'https://yama-books.github.io/koten/100/', '_blank', true, true],
    ['変体仮名メーカー', 'https://yama-books.github.io/koten/vintage-kana/', '_blank', true, true],
  ] }, `${tag}: 姉妹アプリ`);
  await page.context().close();
}

/** 自分で決めるレベル。モードごとの段数、空欄の見本、出題への反映。 */
async function levels(context: Context, size: Size): Promise<void> {
  const page = await context.open(size, { storage: { conjRangePreferences: JSON.stringify({ version: 1, preset: 'verb' }) } });
  await open(page);
  assert.equal(await page.locator('#levelManual').isVisible(), false);
  assert.match(await page.locator('#studyLevelNow').innerText(), /いまは 用言 レベル1/);
  await pick(page, 'levelMode', 'manual');
  const blanks: number[] = [];
  for (let level = 1; level <= 6; level++) {
    await slide(page, level);
    assert.equal(await page.locator('#levelSliderLabel').innerText(), `レベル${level}`);
    blanks.push(await page.locator('#levelSample [data-blank="true"]').count());
    assert.equal(await page.locator('.level-sample-kind').isVisible(), level < 5, `レベル${level}: 見本の活用の種類`);
  }
  assert.deepEqual(blanks, [1, 2, 3, 4, 5, 6]);
  assert.match(await page.locator('#studyLevelNote').innerText(), /^レベルが上がるほど、空欄が増えます。/);
  for (const [mode, max] of [['table', 6], ['form', 6], ['type', 6], ['lemma', 6]] as const) {
    await pick(page, 'studyMode', mode);
    await pick(page, 'levelMode', 'manual');
    assert.equal(await page.locator('#levelSlider').getAttribute('max'), String(max), mode);
    assert.equal(await page.locator('#levelSample').isVisible(), mode === 'table', mode);
    await slide(page, max);
    await start(page);
    assert.equal(await page.locator('#levelBadge').innerText(), `レベル${max}（固定）`, mode);
    assert.equal(await page.evaluate(mode === 'table' ? 'questionLevel' : 'quizState.masteryStage+1'), max, mode);
    await open(page);
  }
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('conjQuizPreferences')!).levels), { form: 6, type: 6, lemma: 6 });
  // おまかせに戻すと、達しているレベルになる。開き直しても、自分で決めたレベルは残る。
  await pick(page, 'levelMode', 'auto');
  await start(page);
  assert.equal(await page.locator('#levelBadge').innerText(), '用言 レベル1');
  await page.reload();
  await page.waitForFunction("!document.getElementById('quizMode').disabled&&window.ConjRecordReady===true");
  assert.equal(await page.locator('#levelBadge').innerText(), 'レベル6（固定）');
  // 活用表も、おまかせに戻せる。
  await open(page);
  await pick(page, 'levelMode', 'auto');
  await start(page);
  assert.deepEqual([await page.locator('#levelBadge').innerText(), await page.evaluate('tablePrefs.mode')], ['用言 レベル1', 'auto']);
  // レベルの説明から、難しさへ直接行ける。
  await page.locator('#levelBadge').click();
  await page.locator('#openLevelSettings').click();
  assert.deepEqual([await page.locator('#levelDialog').isVisible(), await page.locator('#studyDialog').isVisible(), await page.evaluate('document.activeElement.id')], [false, true, 'studyLevelTitle']);
  await page.context().close();
}

/** 出し直すのは、変わったときに、閉じてから1回だけ。 */
async function once(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 });
  await countDraws(page);
  await showTable(page, 'naku');
  await page.evaluate("answers[key('main',0)]='か'");
  const before = await question(page);

  await open(page);
  await start(page);
  assert.deepEqual([await question(page), await draws(page)], [before, 0], '何も変えていないのに出し直す');
  // マスに書いている途中で開いても、書いた文字は残る。
  await page.locator('.katsuyo .editable-answer').nth(1).click();
  await page.keyboard.type('き');
  await open(page);
  await start(page);
  assert.equal(await page.evaluate("answers[key('main',1)]"), 'き', '書きかけの文字が消える');
  await page.evaluate("delete answers[key('main',1)];render();closeEditor(false)");
  await open(page);
  await page.locator('#showExample').uncheck();
  await page.locator('#closeStudy').click();
  assert.deepEqual([await question(page), await draws(page)], [before, 0], '用例の表示だけで出し直す');
  assert.equal(await page.locator('#examplePanel').isVisible(), false);
  await open(page);
  await pick(page, 'rangePreset', 'aux');
  await pick(page, 'rangePreset', 'all');
  await pick(page, 'studyMode', 'type');
  await pick(page, 'studyMode', 'table');
  await start(page);
  assert.deepEqual([await question(page), await draws(page)], [before, 0], '元に戻したのに出し直す');

  for (const close of ['#startStudy', '#closeStudy', 'Escape', 'outside']) {
    const next = await page.evaluate("rangeSelection.preset") === 'aux' ? 'verb' : 'aux';
    const old = await question(page), drawn = await draws(page);
    await open(page);
    await pick(page, 'rangePreset', 'adjective');
    await pick(page, 'rangePreset', next);
    assert.deepEqual([await question(page), await draws(page)], [old, drawn], '開いているあいだに問題が変わる');
    if (close === 'Escape') await page.keyboard.press('Escape');
    else if (close === 'outside') await page.mouse.click(187, 3);
    else await page.locator(close).click();
    await settle(page);
    assert.equal(await draws(page), drawn + 1, `${close}: 出し直しが1回でない`);
    assert.equal(await page.evaluate('current.pos'), next, close);
    assert.equal(await chip(page), next === 'aux' ? '出題：助動詞 ▾' : '出題：動詞 ▾');
  }

  // 記録の保存中に閉じても、終わってから出し直す。
  const drawn = await draws(page);
  await open(page);
  await pick(page, 'studyMode', 'form');
  await page.evaluate('window.ConjRecordSaving=true');
  await start(page);
  assert.equal(await page.evaluate("document.getElementById('quizMode').value"), 'table', '保存中にモードだけ変わる');
  await page.evaluate('window.ConjRecordSaving=false');
  await page.waitForFunction("quizState?.quizMode==='form'");
  assert.equal(await page.locator('[data-quiz-mode="form"]').getAttribute('aria-pressed'), 'true');
  assert.ok(await draws(page) > drawn);

  // 開いているあいだの Enter は、後ろの問題に効かない。
  await open(page);
  await page.locator('#studyTitle').press('Enter');
  assert.equal(await page.evaluate('answered'), false);
  await page.locator('#closeStudy').click();
  // 上のタブも、保存が終わるまで待つ。
  await page.evaluate('window.ConjRecordSaving=true');
  await page.locator('[data-quiz-mode="table"]').click();
  assert.equal(await page.evaluate("document.getElementById('quizMode').value"), 'form', '保存中にタブでモードだけ変わる');
  await page.evaluate('window.ConjRecordSaving=false');
  await page.waitForFunction("document.getElementById('quizMode').value==='table'&&!quizState");
  // 答え終えた問題でも、開いているあいだの Enter では進まない。
  await page.evaluate('grade(true)');
  const answeredQuestion = await question(page);
  await open(page);
  await page.locator('#studyTitle').press('Enter');
  assert.equal(await question(page), answeredQuestion, '出題設定の Enter で、後ろの問題が進む');
  await page.context().close();
}

/** 前の版の保存、全部外したとき、「活用表をいつも出す」。 */
async function kept(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: { conjQuizPreferences: JSON.stringify({ choiceScope: 'near', rowMode: 'select', supportLevel: 2 }), conjRangePreferences: JSON.stringify({ version: 1, preset: 'verb' }) } });
  await page.locator('[data-quiz-mode="type"]').click();
  await settle(page);
  assert.deepEqual(await page.evaluate('[quizState.choiceScope,quizState.rowMode,quizState.hintLevel]'), ['near', 'select', 2]);
  assert.equal(await page.locator('#levelBadge').innerText(), '用言 レベル1');
  await page.locator('#levelBadge').click();
  assert.match(await page.locator('#levelDialog').innerText(), /選択肢と動詞の行は、自分で決めた内容で出題しています/);
  await page.locator('#closeLevelDialog').click();
  await open(page);
  assert.deepEqual([await page.locator('#choiceScope').inputValue(), await page.locator('#rowMode').inputValue(), await page.locator('#supportLevel').isChecked(), await page.locator('#typeDetails').evaluate((one: HTMLDetailsElement) => one.open)], ['near', 'select', true, true]);
  assert.equal(await page.locator('#choiceScope option').first().textContent(), 'おまかせ');
  // 問題はそのままで、表だけが消えて、また出る。見た表は、ヒントを使ったものとして残る。
  await countDraws(page);
  const id = await page.evaluate('quizState.example.exampleId');
  await page.locator('#supportLevel').uncheck();
  assert.deepEqual(await page.evaluate('[quizState.example.exampleId,quizState.hintLevel,quizState.maxHintLevel]'), [id, 0, 2]);
  await page.locator('#supportLevel').check();
  await start(page);
  assert.deepEqual(await page.evaluate('[quizState.example.exampleId,quizState.hintLevel,window.__draws]'), [id, 2, 0]);

  // 選択肢と動詞の行は、変えたら1回だけ出し直す。
  for (const [id, value] of [['#choiceScope', 'cross_pos'], ['#rowMode', 'omitted']]) {
    const drawn = await draws(page);
    await open(page);
    await page.locator(id).selectOption(value);
    await start(page);
    assert.equal(await draws(page), drawn + 1, `${id} を変えても出し直さない`);
  }
  await page.evaluate('window.__draws=0');

  // 範囲を全部外したときは、直前の範囲を保つ。
  await open(page);
  await page.locator('#rangeDetails > summary').click();
  await page.locator('#rangeUncheckAll').click();
  assert.equal(await page.locator('#rangeMessage').innerText(), '範囲を1つ以上選ぶと反映されます');
  assert.equal(await page.locator('#rangeMessage').evaluate((one: HTMLElement) => { const box = one.getBoundingClientRect(); return one.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)); }), true, '全部外した知らせが、画面の外にある');
  await start(page);
  assert.deepEqual([await page.evaluate('rangeSelection.preset'), await chip(page), await page.evaluate('window.__draws')], ['verb', '出題：動詞 ▾', 0]);
  await open(page);
  assert.equal(await page.locator('input[name="rangePreset"][value="verb"]').isChecked(), true);
  assert.equal(await page.locator('input[data-range-group="verb"]').first().isChecked(), true, '開き直すと、いまの範囲を示す');
  assert.equal(await page.locator('#rangeMessage').innerText(), '');
  await page.context().close();

  // 壊れた保存は、おまかせとして扱う。
  for (const levels of ['"x"', 'null', '{"form":9,"type":"3","lemma":0}']) {
    const broken = await context.open({ width: 375, height: 667 }, { storage: { conjQuizPreferences: `{"levels":${levels}}` } });
    assert.deepEqual(await broken.evaluate('quizSettings.levels'), { form: null, type: null, lemma: null }, levels);
    await broken.context().close();
  }
}

/** 先生のコード。使っているあいだは範囲を押せず、難しさは変えられる。読めないコードでは、欄を開いて知らせる。 */
async function teacher(context: Context): Promise<void> {
  const page = await context.open({ width: 320, height: 568 });
  await open(page);
  const code = await page.evaluate("ConjRange.encodeRangeCode(ConjRange.normalize({preset:'aux'},items),items)");
  await page.locator('#teacherRangeDetails > summary').click();
  await page.locator('#rangeCodeInput').fill(code);
  await page.locator('#rangeCodeApply').click();
  assert.equal(await page.locator('input[name="rangePreset"]').first().isDisabled(), true);
  assert.equal(await page.locator('#teacherRangeRelease').isVisible(), true);
  await pick(page, 'levelMode', 'manual');
  await slide(page, 5);
  await start(page);
  assert.deepEqual([await chip(page), await page.evaluate('current.pos'), await page.locator('#levelBadge').innerText()], ['出題：先生指定 ▾', 'aux', 'レベル5（固定）']);
  await open(page);
  await page.locator('#teacherRangeRelease').click();
  await start(page);
  assert.equal(await chip(page), '出題：すべて ▾');
  await page.context().close();

  const wrong = await context.open({ width: 320, height: 568 }, { path: '?range=wrong' });
  assert.equal(await wrong.locator('#studyDialog').isVisible(), true, '読めないコードで設定が開かない');
  assert.equal(await wrong.locator('#rangeCodeInput').inputValue(), 'wrong');
  assert.equal(await wrong.locator('#rangeCodeMessage').getAttribute('data-error'), 'true');
  assert.equal(await wrong.locator('#rangeCodeMessage').isVisible(), true);
  await wrong.locator('#closeStudy').click();
  assert.equal(await wrong.evaluate('Boolean(current)'), true);
  await wrong.context().close();
}

/** マウスとキーボードで使う画面。 */
async function desktop(context: Context): Promise<void> {
  const page = await context.open({ width: 1280, height: 800 }, { storage: { conjRangePreferences: JSON.stringify({ version: 1, preset: 'verb' }) } });
  // 欄の中から外へなぞっても閉じない。外側を押したときは閉じる。
  await open(page);
  await page.locator('#teacherRangeDetails > summary').click();
  await page.locator('#rangeCodeInput').fill('0000-0000-000');
  const field = await page.locator('#rangeCodeInput').boundingBox();
  await page.mouse.move(field.x + 60, field.y + field.height / 2);
  await page.mouse.down();
  await page.mouse.move(20, field.y + field.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.locator('#studyDialog').isVisible(), true, '文字をなぞって外で離すと閉じる');
  await page.mouse.click(20, 400);
  assert.equal(await page.locator('#studyDialog').isVisible(), false, '外側を押しても閉じない');

  // 細かく選ぶで外して、戻す。問題も、範囲の名前もそのまま。
  await countDraws(page);
  await showTable(page, 'naku');
  await page.evaluate("answers[key('main',0)]='か'");
  const before = await question(page);
  await open(page);
  await page.locator('#rangeDetails').evaluate((one: HTMLDetailsElement) => { one.open = true; });
  await page.locator('input[data-range-group="verb"]').first().uncheck();
  await page.locator('input[data-range-group="verb"]').first().check();
  await start(page);
  assert.deepEqual([await question(page), await draws(page), await chip(page)], [before, 0, '出題：動詞 ▾'], '外して戻しただけで出し直す');

  // 始めたら、すぐ書ける。何も変えていなければ、押したボタンへ戻る。
  // WebKit は、マウスで押したボタンへフォーカスを移さない。戻り先を確かめるため、キーボードで開く。
  await page.locator('#rangeChip').press('Enter');
  await start(page);
  assert.equal(await page.evaluate('document.activeElement.id'), 'rangeChip');
  await open(page);
  await pick(page, 'rangePreset', 'aux');
  await start(page);
  assert.equal(await page.evaluate('Boolean(selected)'), true, '始めても、最初の空欄が開かない');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#studyDialog').isVisible(), false, 'Enter で出題設定がまた開く');
  await page.context().close();
}

/** 自分で決めるときは、いまのレベルから。用言と助動詞は別。 */
async function startLevel(context: Context): Promise<void> {
  const reached = { yogen: 3, aux: 5 };
  const page = await context.open({ width: 375, height: 667 }, { storage: { conjLevels: JSON.stringify({ version: 2, reached: { table: reached, form: { yogen: 1, aux: 1 }, type: { yogen: 1, aux: 1 }, lemma: { yogen: 1, aux: 1 } } }) } });
  await open(page);
  assert.equal(await page.locator('#studyLevelNow').innerText(), 'いまは 用言 レベル3・助動詞 レベル5');
  for (const [preset, level, now] of [['verb', reached.yogen, 'いまは 用言 レベル3'], ['aux', reached.aux, 'いまは 助動詞 レベル5']] as const) {
    await pick(page, 'rangePreset', preset);
    assert.equal(await page.locator('#studyLevelNow').innerText(), now);
    await pick(page, 'levelMode', 'manual');
    assert.equal(await page.locator('#levelSliderLabel').innerText(), `レベル${level}`, preset);
    await pick(page, 'levelMode', 'auto');
  }
  await page.context().close();
}
