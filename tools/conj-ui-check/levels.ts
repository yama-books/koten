// レベルの表示と保存。用言と助動詞を分けて数え、一度上がったら下がらない。
import assert from 'node:assert/strict';
import { answerQuiz, fillTable, saved, settle, showTable, type Context } from './harness.ts';

const badge = (page: any) => page.locator('#levelBadge').innerText();
const mode = async (page: any, name: string) => { await page.evaluate((value: string) => (document.querySelector(`[data-quiz-mode="${value}"]`) as HTMLElement).click(), name); await settle(page); };
const range = async (page: any, selection: object) => { await page.evaluate((value: object) => { (globalThis as any).setRangeSelection(value); }, selection); await page.evaluate('startSession()'); await settle(page); };
const pos = async (page: any, value: string) => { await page.evaluate((next: string) => { const select = document.getElementById('pos') as HTMLSelectElement; select.value = next; select.dispatchEvent(new Event('change')); }, value); await settle(page); };
const active = (page: any) => page.evaluate('activeLevels');
const kept = (page: any) => page.evaluate(() => JSON.parse(localStorage.getItem('conjLevels') || 'null')?.reached ?? null);
const events = (count: number, quizMode: string, partOfSpeech: string) => Array.from({ length: count }, (_, index) => ({ exampleId: `level-${index}`, quizMode, partOfSpeech, correct: true, maxHintLevel: 0 }));
/** 前の版の記録。動詞のマスを count 個、1回ずつ正解している。 */
const oldRecord = (count: number) => JSON.stringify({ slots: Object.fromEntries(['naku', 'omou', 'miru', 'nu_verb', 'kohu', 'ari'].flatMap((id) => [0, 1, 2, 3, 4, 5].map((i) => `${id}:main:${i}`)).slice(0, count).map((slot) => [slot, { c: 1, w: 0 }])) });
const allOnes = { table: { yogen: 1, aux: 1 }, form: { yogen: 1, aux: 1 }, type: { yogen: 1, aux: 1 }, lemma: { yogen: 1, aux: 1 } };

export async function levels(context: Context): Promise<void> {
  await Promise.all([everyLevel(context), separate(context), firstOpen(context), broken(context), erase(context), dialog(context)]);
}

/** どの語でも、レベルが1つ上がれば、空欄が増えるか、活用の種類が隠れる。空欄は減らない。 */
async function everyLevel(context: Context): Promise<void> {
  const page = await context.open({ width: 1280, height: 800 });
  const result: { count: number; bad: string[] } = await page.evaluate(() => {
    const saved = [current, tablePrefs, blankSlots, questionLevel], bad: string[] = [];
    for (const item of items) {
      const seen = [1, 2, 3, 4, 5, 6].map((manualLevel) => {
        current = item; tablePrefs = { mode: 'manual', manualLevel }; chooseBlankSlots();
        return { blanks: blankSlots.size, hidden: (item.pos === 'aux' ? auxLevelPresets : generalLevelPresets)[questionLevel].hideKind };
      });
      if (seen.some((one, i) => i && (one.blanks < seen[i - 1].blanks || (one.blanks === seen[i - 1].blanks && one.hidden === seen[i - 1].hidden)))) bad.push(`${item.id}: ${seen.map((one) => one.blanks)}`);
    }
    [current, tablePrefs, blankSlots, questionLevel] = saved as any;
    return { count: items.length, bad };
  });
  assert.ok(result.count > 200, `調べた語が ${result.count} 語`);
  assert.deepEqual(result.bad, [], '前のレベルと同じ出題になる語がある');
  await page.context().close();
}

async function separate(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 });
  await mode(page, 'type');
  await pos(page, 'verb');
  assert.equal(await badge(page), '用言 レベル1');
  assert.equal(await page.evaluate('quizState.shortLabels'), false);
  await page.evaluate((list: object[]) => { stats.quiz.events = list; startSession(); }, events(20, 'type', '動詞'));
  await settle(page);
  assert.equal(await badge(page), '用言 レベル4');
  assert.deepEqual(await page.evaluate('[quizState.shortLabels,quizState.choiceScope,quizState.rowMode]'), [true, 'part_of_speech', 'select']);
  await pos(page, 'adj');
  assert.equal(await badge(page), '用言 レベル4', '形容詞も用言のレベルを使う');
  assert.equal(await page.evaluate('quizState.shortLabels'), true);
  await pos(page, 'aux');
  assert.equal(await badge(page), '助動詞 レベル1');
  assert.equal(await page.evaluate('quizState.shortLabels'), false);
  await mode(page, 'form');
  assert.equal(await badge(page), '助動詞 レベル1');

  // 誤答が続いても、開き直しても、下がらない。
  await mode(page, 'type');
  await pos(page, 'verb');
  await answerQuiz(page, false);
  await page.evaluate("stats.quiz.events=stats.quiz.events.map(event=>({...event,correct:false}));startSession()");
  await settle(page);
  assert.equal(await badge(page), '用言 レベル4', '到達レベルは下がらない');
  assert.equal((await kept(page)).type.yogen, 4);
  assert.doesNotMatch(await page.locator('body').innerText(), /ステージ|Lv\d/);
  await page.context().close();
}

async function firstOpen(context: Context): Promise<void> {
  // 動詞 20 マスを正解 → 20/24=.83 → 前の版のレベル6。
  const page = await context.open({ width: 1280, height: 800 }, { storage: { katsuyoProtoV37: oldRecord(20) } });
  await pos(page, 'verb');
  assert.equal(await badge(page), '用言 レベル6');
  assert.equal((await kept(page)).table.yogen, 6);
  assert.equal((await kept(page)).table.aux, 6, '範囲が「すべて」のとき、前の版は助動詞にも同じレベルを見せていた');
  // 範囲を変えても、用言のレベルは同じ。
  for (const selection of [{ version: 1, preset: 'verb' }, { version: 1, preset: 'custom', verbFamilies: ['yodan'], adjectiveFamilies: [], auxiliaryItemIds: [] }, { version: 1, preset: 'all' }]) {
    await range(page, selection);
    assert.equal((await active(page)).table.yogen, 6, JSON.stringify(selection));
  }
  await page.context().close();

  // 前の版は、選んだ範囲だけで数えていた。狭い範囲で高かった人のレベルを下げない（カ変だけを全部正解 → いちばん上のレベル）。
  const narrow = JSON.stringify({ version: 1, preset: 'custom', verbFamilies: ['ka_hen'], adjectiveFamilies: [], auxiliaryItemIds: [] });
  const [slots, auxCode] = await (async () => { const probe = await context.open({ width: 1280, height: 800 }, { storage: { conjRangePreferences: narrow } }); const found = await probe.evaluate("[selectableSlotKeys(),ConjRange.encodeRangeCode(ConjRange.normalize({preset:'aux'},items),items)]"); await probe.context().close(); return found as [string[], string]; })();
  assert.ok(slots.length > 0 && slots.length < 18, `カ変のマスが ${slots.length} 個`);
  const old = await context.open({ width: 1280, height: 800 }, { storage: { conjRangePreferences: narrow, katsuyoProtoV37: JSON.stringify({ slots: Object.fromEntries(slots.map((slot) => [slot, { c: 1, w: 0 }])) }) } });
  assert.equal((await kept(old)).table.yogen, 6, '更新前に見えていたレベルより下がる');
  assert.equal((await kept(old)).table.aux, 1, '範囲にない助動詞まで上がる');
  await old.context().close();

  // 更新後、最初に先生の範囲（助動詞だけ）で開いても、自分の範囲で見えていたレベルを下げない。
  const taught = await context.open({ width: 1280, height: 800 }, { storage: { conjRangePreferences: narrow, conjTeacherRangeCode: auxCode, katsuyoProtoV37: JSON.stringify({ slots: Object.fromEntries(slots.map((slot) => [slot, { c: 1, w: 0 }])) }) } });
  assert.equal(await taught.evaluate("Boolean(teacherRangeCode)&&pool().every(item=>item.pos==='aux')"), true, '先生の範囲になっていない');
  assert.equal((await kept(taught)).table.yogen, 6, '先生の範囲で開くと、自分の範囲で見えていたレベルより下がる');
  await taught.context().close();
}

async function broken(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: { conjLevels: '{bad', katsuyoProtoV37: oldRecord(12) } });
  await pos(page, 'verb');
  assert.equal(await badge(page), '用言 レベル4');
  // conjLevels だけ書けないとき。採点と記録は続き、上がったレベルも開いているあいだは保つ。
  await page.evaluate(() => {
    localStorage.removeItem('conjLevels');
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) { if (key === 'conjLevels') throw new DOMException('full', 'QuotaExceededError'); original.call(this, key, value); };
  });
  await showTable(page, 'naku');
  await fillTable(page);
  await page.locator('#check').click();
  await saved(page);
  assert.equal(await page.evaluate('stats.gradedCells'), 18);
  await page.evaluate('stats.slots={};startSession()');
  await settle(page);
  assert.equal(await badge(page), '用言 レベル4');
  assert.equal(await kept(page), null);
  await page.context().close();
}

async function erase(context: Context): Promise<void> {
  const page = await context.open({ width: 1280, height: 800 }, { storage: { katsuyoProtoV37: oldRecord(20) } });
  await pos(page, 'verb');
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.waitForFunction("!document.getElementById('quizMode').disabled && window.ConjRecordReady===true");
  await pos(other, 'verb');
  assert.equal(await badge(other), '用言 レベル6');
  const question = (target: any) => target.evaluate("({id:current.id,blanks:[...blankSlots].sort(),kind:document.getElementById('kind').className})");
  const before = [await question(page), await question(other)];
  assert.match(before[1].kind, /kind-hidden/, 'レベル6では活用の種類を隠す');
  await page.evaluate('confirmEraseRecord()');
  assert.deepEqual(await active(page), allOnes);
  assert.equal(await badge(page), '用言 レベル1');
  await other.waitForFunction('activeLevels.table.yogen===1');
  assert.deepEqual(await active(other), allOnes, '別のタブも、消したレベルを戻さない');
  assert.notEqual((await other.evaluate(() => localStorage.getItem('conjLevels')) ?? '').includes('6'), true);
  assert.deepEqual([await question(page), await question(other)], before, '解いている問題は変わらない');
  // 隠して始めた活用の種類は、レベルが変わったあとの採点でも見せる。
  await fillTable(other);
  await other.evaluate('grade(false)');
  await saved(other);
  assert.match(await other.locator('#kind').getAttribute('class'), /kind-answer-badge/);
  await page.context().close();
}

async function dialog(context: Context): Promise<void> {
  const page = await context.open({ width: 320, height: 568 });
  const body = page.locator('#levelDialog');
  /** 段の数、いまの段、色の付いた段の数。 */
  const steps = () => page.locator('#levelSteps li').evaluateAll((list: HTMLElement[]) => ({ count: list.length, here: list.findIndex((one) => one.getAttribute('aria-current') === 'step') + 1, reached: list.filter((one) => one.dataset.reached === 'true').length }));
  const inside = () => page.evaluate(() => { const box = document.getElementById('levelDialog')!.getBoundingClientRect(); const all = [...document.querySelectorAll('#levelDialog *')].map((one) => one.getBoundingClientRect()).filter((one) => one.width); return box.top >= 0 && box.bottom <= innerHeight && all.every((one) => one.left >= box.left - 0.5 && one.right <= box.right + 0.5); });
  const close = () => page.locator('#closeLevelDialog').click();
  await mode(page, 'type');
  await pos(page, 'verb');
  // WebKit は、マウスで押したボタンへフォーカスを移さない。戻り先を確かめるため、キーボードで開く。
  await page.locator('#levelBadge').press('Enter');
  assert.equal(await page.locator('#levelTitle').innerText(), '活用の種類（用言） レベル1');
  assert.match(await body.innerText(), /ヒントなしの正解が、あと最短5問続くと上がります/);
  assert.match(await body.innerText(), /レベルが上がるほど、出る活用の種類と選択肢が増えます/);
  assert.deepEqual(await steps(), { count: 6, here: 1, reached: 1 });
  assert.equal((await body.innerText()).match(/いまここ/g)?.length, 1);
  assert.equal(await inside(), true, 'いちばん下の段で、図がはみ出す');
  // 説明を開いているあいだの Enter は、後ろの問題に効かない。閉じると、押したボタンへ戻る。
  const id = await page.evaluate('quizState.example.exampleId');
  await page.locator('#levelTitle').press('Enter');
  assert.deepEqual(await page.evaluate('[quizState.answered,quizState.example.exampleId]'), [false, id]);
  await close();
  assert.equal(await body.isVisible(), false);
  assert.equal(await page.evaluate('document.activeElement.id'), 'levelBadge');

  // もう上がる条件を満たしたあとは、「あと何問」と言わない。
  await page.evaluate((list: object[]) => { stats.quiz.events = list; }, events(5, 'type', '動詞'));
  await page.locator('#levelBadge').click();
  assert.match(await body.innerText(), /次の10問から、レベル2になります/);
  assert.doesNotMatch(await body.innerText(), /あと最短/);
  await close();
  await page.evaluate('stats.quiz.events=[]');

  await mode(page, 'lemma');
  await page.locator('#levelBadge').click();
  assert.deepEqual(await steps(), { count: 6, here: 1, reached: 1 });
  await close();

  await page.evaluate(() => (document.getElementById('supportLevel') as HTMLElement).click());
  await settle(page);
  await page.locator('#levelBadge').click();
  assert.match(await body.innerText(), /活用表を出しているあいだは、レベルは上がりません/);
  assert.doesNotMatch(await body.innerText(), /あと最短/);
  await close();

  // 活用表は、次の段の途中までが塗られる。24マス中 10 マス正解 = .42（.32〜.48 の 6割ほど）。
  await page.evaluate("stats.slots=Object.fromEntries(slotKeysFor(items.filter(item=>item.pos==='verb')).slice(0,10).map(slot=>[slot,{c:1,w:0}]))");
  await mode(page, 'table');
  await pos(page, 'verb');
  await page.locator('#levelBadge').click();
  assert.deepEqual(await steps(), { count: 6, here: 3, reached: 3 });
  assert.match(await body.innerText(), /次のレベルまで 60%/);
  await page.locator('#levelTitle').press('Enter');
  assert.deepEqual(await page.evaluate("[document.getElementById('emptyGradeConfirm').open,answered]"), [false, false], '説明の上に、空のままの採点の確認が開く');
  assert.match(await body.innerText(), /レベル5からは、活用の種類が表示されません/);
  assert.doesNotMatch(await body.innerText(), /割|の型/);
  assert.equal(await page.locator('#levelSteps li').nth(3).evaluate((one: HTMLElement) => one.style.getPropertyValue('--fill')), '60%');
  await close();

  await page.evaluate("stats.slots=Object.fromEntries(slotKeysFor(items.filter(item=>item.pos==='verb')).slice(0,13).map(slot=>[slot,{c:1,w:0}]))");
  await page.locator('#levelBadge').click();
  assert.match(await body.innerText(), /次の10問から、レベル4になります/);
  assert.doesNotMatch(await body.innerText(), /次のレベルまで/);
  await close();

  // 自分で決めているとき。いちばん上の段でも、図は画面に収まる。
  await page.evaluate('setManualLevel("table",6);restartQuestions()');
  await settle(page);
  assert.equal(await badge(page), 'レベル6（固定）');
  await page.locator('#levelBadge').click();
  assert.match(await body.innerText(), /自分で決めたレベル/);
  assert.doesNotMatch(await body.innerText(), /次のレベルまで/);
  assert.deepEqual(await steps(), { count: 6, here: 6, reached: 6 });
  assert.equal(await inside(), true, 'いちばん上の段で、図がはみ出す');
  // 猫は、今の段にだけ載る。
  assert.deepEqual(await page.locator('.level-cat').evaluateAll((cats: HTMLImageElement[]) => cats.map((cat) => [cat.closest('li')!.getAttribute('aria-current'), cat.naturalWidth > 0])), [['step', true]]);
  await page.context().close();
}
