// 10問の区切り、結果画面、レベルが上がったときの案内。
import assert from 'node:assert/strict';
import { fillTable, saved, settle, type Context } from './harness.ts';

type Page = any;
const events = (count: number, quizMode: string, partOfSpeech = '動詞') => Array.from({ length: count }, (_, index) => ({ exampleId: `s-${index}`, quizMode, partOfSpeech, correct: true, maxHintLevel: 0 }));
const verb = { conjRangePreferences: JSON.stringify({ version: 1, preset: 'verb' }) };
const count = (page: Page) => page.locator('#sessionCount').innerText();
const mode = async (page: Page, name: string) => { await page.locator(`[data-quiz-mode="${name}"]`).click(); await settle(page); };
const result = (page: Page) => page.locator('#sessionResult');
const sessionState = (page: Page) => page.evaluate("({id:current&&current.id,example:quizState&&quizState.example.exampleId,results:session.results.length,kind:session.kind})");
/** いまの1問に答える。活用表の誤答は、先頭のマスだけ。 */
// 画面が入れ替わって0.5秒以内に同じ場所を押すと、二度押しとして受け取らない（noteScreenSwap）。検査の操作は人より速く、
// ボタンの位置が重なると捨てられるので、人が次を押すまでの時間がたったことにする。二度押しそのものは twice で確かめる。
const later = (page: Page) => page.evaluate('swapPress=null');
async function answer(page: Page, correct = true): Promise<void> {
  if (await page.evaluate('!isIdentificationMode()')) { await fillTable(page, correct ? 0 : 1); await page.evaluate('grade(false)'); }
  else await page.evaluate(`(()=>{
    const ex=quizState.example, ok=${correct};
    if(quizState.quizMode==='lemma')quizState.selectedAnswer=ok?lemmaTerminalWritten(current):'ん';
    else{
      quizState.selectedAnswer=quizChoices.find(c=>!c.outside&&(quizState.quizMode==='form'?c.canonical===ex.form:c.canonicals.includes(ex.conjugationType))===ok).canonical;
      quizState.selectedRow=quizState.rowMode==='omitted'?'':ex.row||'ア';
    }
    return gradeQuiz();
  })()`);
  await saved(page);
  await page.waitForFunction('answered');
  await later(page);
}
/** 続けて解き、最後の答えのところで止まる。plan の o は正解、x は誤答、- は答えを見る。 */
async function solve(page: Page, plan: string): Promise<void> {
  for (const [index, one] of [...plan].entries()) {
    if (index) await page.evaluate('nextQuestion()');
    if (one === '-') { await page.evaluate('grade(true)'); await saved(page); await later(page); } else await answer(page, one === 'o');
  }
  await settle(page);
}
const finish = async (page: Page) => { assert.equal(await page.locator('#next').innerText(), '結果を見る'); await page.locator('#next').click(); await settle(page); assert.equal(await result(page).isVisible(), true); await later(page); };
/**
 * 「4 / 10」を画面の中央へ動かし、ほかのものに隠れず、重ならずに見えているかを測る。
 * 答えた後は、次へ進むボタンが見える位置まで画面がなめらかに動く（revealQuizActions）。動かすのと測るのを
 * 別の命令に分けると、その間に画面が動いて、数字が画面の外にあるときに測ることがある。必ず一度に行う。
 */
const countHidden = (page: Page) => page.evaluate(() => {
  document.querySelector('.meta')!.scrollIntoView({ block: 'center' });
  const count = document.getElementById('sessionCount')!, box = count.getBoundingClientRect();
  count.style.pointerEvents = 'auto';
  const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
  count.style.pointerEvents = '';
  const hits = [...document.querySelectorAll<HTMLElement>('.quiz-mode-tabs button,#posTag,#lemma,#kind,#perfectResult.show img,.katsuyo,#gloss')].filter((one) => {
    const other = one.getBoundingClientRect();
    return other.width && other.left < box.right - 1 && other.right > box.left + 1 && other.top < box.bottom - 1 && other.bottom > box.top + 1;
  }).map((one) => one.id || one.className || one.textContent);
  return { small: parseFloat(getComputedStyle(count).fontSize) < 11, covered: count.contains(top) ? false : top ? `${top.tagName}#${top.id}.${top.getAttribute('class') ?? ''}` : '画面の外', hits };
});
const pick = (page: Page, name: string, value: string) => page.locator(`#studyDialog label:has(input[name="${name}"][value="${value}"])`).click();

export async function session(context: Context): Promise<void> {
  await Promise.all([progress(context), visible(context), restart(context), edges(context), levelUps(context), silent(context)]);
  await Promise.all([scores(context), retry(context), lower(context), screens(context), cards(context)]);
  await Promise.all([twice(context), peak(context), otherTab(context)]);
}

async function progress(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  for (const name of ['table', 'form', 'type', 'lemma']) {
    if (name !== 'table') await mode(page, name);
    assert.equal(await count(page), '1 / 10', name);
    await answer(page);
    assert.equal(await count(page), '1 / 10', `${name}: 答えが出ても、まだ1問目`);
    assert.equal(await page.locator('#next').innerText(), '次の問題', name);
    await page.locator('#next').click();
    assert.equal(await count(page), '2 / 10', name);
    await solve(page, 'ooooooooo');
    assert.equal(await count(page), '10 / 10', name);
    await finish(page);
    assert.equal(await page.locator('main.card').isVisible(), false);
    await page.locator('#nextSession').click();
    await settle(page);
    assert.deepEqual([await result(page).isVisible(), await page.locator('main.card').isVisible(), await count(page)], [false, true, '1 / 10'], name);
  }
  // 「答えを見る」は1問進むが、記録は増えない。
  await mode(page, 'table');
  const total = await page.evaluate('stats.total');
  await page.locator('#reveal').click();
  await page.locator('#next').click();
  assert.deepEqual([await count(page), await page.evaluate('stats.total')], ['2 / 10', total]);
  // 続けて押しても、1問に1件。
  await answer(page);
  await page.evaluate("document.getElementById('next').click();document.getElementById('next').click();document.getElementById('next').click()");
  assert.equal((await sessionState(page)).results, 2);
  await answer(page);
  await page.evaluate("document.activeElement.blur()");
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  assert.equal((await sessionState(page)).results, 3);
  await page.context().close();
}

/** 進み具合の数字は、どのモードでも、答えの前後でも読める。 */
async function visible(context: Context): Promise<void> {
  await Promise.all([{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 820, height: 1180 }, { width: 667, height: 375 }].map(async (size) => {
    const page = await context.open(size, { storage: verb });
    for (const name of ['table', 'form', 'type', 'lemma']) {
      if (name !== 'table') await mode(page, name);
      assert.deepEqual(await countHidden(page), { small: false, covered: false, hits: [] }, `${size.width} ${name}: 答える前`);
      await answer(page);
      await settle(page);
      assert.deepEqual(await countHidden(page), { small: false, covered: false, hits: [] }, `${size.width} ${name}: 答えた後`);
    }
    await page.context().close();
  }));
}

async function restart(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 });
  const two = async () => { await answer(page); await page.locator('#next').click(); await settle(page); assert.equal(await count(page), '2 / 10'); };
  await two();
  await mode(page, 'form');
  assert.equal(await count(page), '1 / 10', 'モードを変えても戻らない');
  for (const [name, value] of [['rangePreset', 'verb'], ['levelMode', 'manual']]) {
    await two();
    await page.locator('#rangeChip').click();
    await pick(page, name, value);
    await page.locator('#startStudy').click();
    await settle(page);
    assert.equal(await count(page), '1 / 10', `${name} を変えても戻らない`);
  }
  await two();
  await page.locator('#rangeChip').click();
  await page.locator('#supportLevel').check();
  await page.locator('#startStudy').click();
  await page.evaluate("applyConjTheme('sumi')");
  assert.equal(await count(page), '2 / 10', '見せ方で戻る');
  await page.reload();
  await page.waitForFunction("!document.getElementById('quizMode').disabled&&window.ConjRecordReady===true");
  assert.equal(await count(page), '1 / 10');
  await page.context().close();
}

async function edges(context: Context): Promise<void> {
  // ナ変だけ（1〜2語）でも10問で終わる。
  const small = await context.open({ width: 375, height: 667 }, { storage: { conjRangePreferences: JSON.stringify({ version: 1, preset: 'custom', verbFamilies: ['na_hen'], adjectiveFamilies: [], auxiliaryItemIds: [] }) } });
  await solve(small, 'oooooooooo');
  await finish(small);
  // 保存できないとき。知らせて、10問は進む。
  await small.locator('#nextSession').click();
  await small.evaluate(() => { const original = Storage.prototype.setItem; (globalThis as any).__restore = () => { Storage.prototype.setItem = original; }; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await answer(small);
  assert.match(await small.locator('#sessionNotice').innerText(), /記録を保存できませんでした/);
  await small.evaluate('__restore()');
  await small.locator('#next').click();
  assert.deepEqual([await count(small), await small.locator('#sessionNotice').isVisible()], ['2 / 10', false]);
  await small.context().close();
  // 出せる問題がない。
  const empty = await context.open({ width: 375, height: 667 });
  await empty.evaluate("quizRecords=[];quizMasterPractice={form:[],type:[],lemma:[]}");
  await mode(empty, 'form');
  assert.deepEqual([await empty.locator('#quizEmpty').isVisible(), await empty.locator('#sessionProgress').isVisible()], [true, false]);
  await mode(empty, 'table');
  assert.equal(await empty.locator('#sessionProgress').isVisible(), true);
  await empty.context().close();
}

async function levelUps(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  const badge = () => page.locator('#levelBadge').innerText();
  // 5問正解で上がる条件を満たしても、10問のあいだは同じレベル。
  await mode(page, 'type');
  await solve(page, 'oooooo');
  assert.equal(await badge(), '用言 レベル1');
  assert.equal(await page.evaluate('quizState.masteryStage'), 0);
  // 途中でモードを変えると、次の1問目で知らせる。もう一度変えても出ない。
  await mode(page, 'form');
  assert.equal(await page.locator('#sessionNotice').innerText(), '活用の種類：用言がレベル2に上がりました');
  const notice = await page.evaluate(() => { const one = document.getElementById('sessionNotice')!, box = one.getBoundingClientRect(); return { role: one.getAttribute('role'), through: !one.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)), inside: box.left >= 0 && box.right <= innerWidth && box.top >= 0 }; });
  assert.deepEqual(notice, { role: 'status', through: true, inside: true });
  await page.locator('#sessionNotice').waitFor({ state: 'hidden', timeout: 6000 });
  await mode(page, 'type');
  assert.equal(await page.locator('#sessionNotice').isVisible(), false, '同じ案内がもう一度出る');
  assert.equal(await badge(), '用言 レベル2');
  // 10問目まで解いたときは、結果で知らせる。
  await solve(page, 'oooooooooo');
  await finish(page);
  assert.match(await page.locator('#resultLevelUp').innerText(), /^用言がレベル\dに上がりました/);
  assert.match(await page.locator('#resultLevelUp').innerText(), /レベルが上がるほど、出る活用の種類と選択肢が増えます/);
  assert.match(await badge(), /用言 レベル[34]/);
  await page.locator('#nextSession').click();
  await settle(page);
  assert.equal(await page.locator('#sessionNotice').isVisible(), false, '結果で知らせたものを、次の10問でも知らせる');

  // 活用表の案内は、上がった先で変わることだけ。
  await mode(page, 'table');
  const told = await page.evaluate("[[3,4],[4,5]].map(([from,to])=>{renderResultLevels([{mode:'table',group:'yogen',from,to}]);return document.querySelector('#resultLevelUp span').textContent;})");
  assert.deepEqual(told, ['レベルが上がるほど、空欄が増えます。', '次からは、活用の種類も表示されなくなります。']);
  await mode(page, 'type');

  // 自分で決めているあいだは知らせない。おまかせに戻すと、上がったレベルになる。
  await page.evaluate("setManualLevel('lemma',1)");
  await mode(page, 'lemma');
  await solve(page, 'oooooooooo');
  await finish(page);
  assert.equal(await page.locator('#resultLevelUp').isVisible(), false);
  await page.evaluate("setManualLevel('lemma',null);restartQuestions()");
  assert.notEqual(await badge(), '用言 レベル1');
  assert.equal(await page.locator('#sessionNotice').isVisible(), false);
  await page.context().close();

  // 答えのあとすぐ閉じた人には、次に開いたとき1度だけ知らせる。
  const closed = await context.open({ width: 375, height: 667 }, { storage: verb });
  await mode(closed, 'type');
  await solve(closed, 'oooooo');
  const again = async () => { await closed.reload(); await closed.waitForFunction("!document.getElementById('quizMode').disabled&&window.ConjRecordReady===true"); };
  await again();
  assert.equal(await closed.locator('#sessionNotice').innerText(), '活用の種類：用言がレベル2に上がりました');
  await again();
  assert.equal(await closed.locator('#sessionNotice').isVisible(), false);
  await closed.context().close();
}

/** 自分の解答で上がったのでないときは、知らせない。途中の10問のレベルも変えない。 */
async function silent(context: Context): Promise<void> {
  // 前の版の記録がある人が、初めて開いたとき。
  const first = await context.open({ width: 375, height: 667 }, { storage: { ...verb, katsuyoProtoV37: JSON.stringify({ slots: Object.fromEntries(['naku', 'omou', 'miru'].flatMap((id) => [0, 1, 2, 3, 4, 5].map((i) => [`${id}:main:${i}`, { c: 1, w: 0 }]))), quiz: { events: events(20, 'type') } }) } });
  assert.deepEqual(await first.evaluate("[activeLevels.type.yogen,activeLevels.table.yogen>1]"), [4, true]);
  assert.equal(await first.locator('#sessionNotice').isVisible(), false, '初めて開いた人に、上がったと知らせる');
  await first.context().close();

  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  const badge = () => page.locator('#levelBadge').innerText();
  const incoming = () => page.evaluate((list: object[]) => { const saved = loadStats(); saved.quiz.events = [...list, ...saved.quiz.events]; stats = saved; refreshAfterRecordChange(); }, events(20, 'type'));
  await mode(page, 'type');
  await incoming();
  assert.equal(await badge(), '用言 レベル4', '1問目の前に届いた記録は、すぐ使う');
  await page.evaluate("forgetLevels();stats=normalizeStats({});refreshAfterRecordChange();startSession()");
  await answer(page);
  await incoming();
  assert.equal(await badge(), '用言 レベル1', '10問の途中でレベルが変わる');
  await page.evaluate("stats.quiz.events=stats.quiz.events.slice(-1)");
  await page.evaluate("nextQuestion()");
  await solve(page, 'ooooooooo');
  await finish(page);
  assert.equal(await page.locator('#resultLevelUp').isVisible(), false, '届いた記録で上がった分を、自分で上げたと知らせる');
  // 途中で記録を消したら、10問も最初から。解いている問題は変わらない。点数は、その問題のレベルで付く。
  await page.locator('#nextSession').click();
  await mode(page, 'table');
  await page.evaluate("activeLevels.table.yogen=6;startSession()");
  await page.evaluate("activeLevels.table.yogen=6;drawQuestion()");
  const before = await page.evaluate("({id:current.id,level:questionLevel,cells:blankSlots.size})");
  await page.evaluate('confirmEraseRecord()');
  assert.deepEqual(await page.evaluate("({id:current.id,level:questionLevel,cells:blankSlots.size})"), before);
  // 「来」「まし」は1つの活用形に答えの欄が2つあるので、画面の欄の数で数える。
  const expected = await page.evaluate("document.querySelectorAll('.katsuyo .editable-answer').length*pointsForCell(true,6,{c:0,w:0})");
  await answer(page);
  assert.equal(await page.evaluate('stats.points'), expected, '消去のあと、問題を作ったレベルと違う点数になる');
  assert.equal(await page.evaluate('ConjSession.summary(session).points'), expected);
  await page.context().close();
}

async function scores(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  const text = () => result(page).innerText();
  await mode(page, 'form');
  await solve(page, 'ooxxoooooo');
  await finish(page);
  assert.match(await text(), /8 \/ 10問 正解/);
  assert.equal(await page.locator('#resultGrid').isVisible(), false, '活用表だけに出す');
  assert.match(await text(), /今回のポイント \d+/);
  // ポイントの左に、記録と同じ猫を小さく出す。
  const cat = await page.evaluate(async () => { const one = document.querySelector<HTMLImageElement>('#resultGain img'); if (!one) return null; await one.decode(); const box = one.getBoundingClientRect(), words = document.getElementById('resultGainText')!.getBoundingClientRect(); return { loaded: one.naturalWidth > 0, size: [box.width, box.height].map((px) => Math.round(px * 100) / 100), beside: box.right <= words.left && box.top < words.bottom && box.bottom > words.top, alt: one.alt }; });
  assert.deepEqual(cat, { loaded: true, size: [28, 28], beside: true, alt: '' });
  assert.equal(await page.locator('#resultMissed li').count(), 2);
  assert.match(await page.locator('#resultMissed li').first().innerText(), /[ぁ-ん]+[\s\S]*活用形[\s\S]*(未然|連用|終止|連体|已然|命令)形/);
  // 8問まちがい: 5件と「ほか3件」。
  await page.locator('#nextSession').click();
  await solve(page, 'xxxxxxxxoo');
  await finish(page);
  assert.equal(await page.locator('#resultMissed li:visible').count(), 5);
  assert.equal(await page.locator('#resultMore').innerText(), 'ほか3件');
  await page.locator('#resultMore').click();
  assert.deepEqual([await page.locator('#resultMissed li:visible').count(), await page.locator('#resultMore').isVisible()], [8, false]);
  // 全問正解: はなまる。もう一度のボタンは出ない。
  await page.locator('#nextSession').click();
  await solve(page, 'oooooooooo');
  await finish(page);
  assert.deepEqual([await page.locator('#resultPerfect').isVisible(), await page.locator('#resultMissed').isVisible(), await page.locator('#retryMissed').isVisible()], [true, false, false]);
  // 活用表: マスの数を主にし、できた表の数を添える。答えを見た問題は成績に入れない。
  // 四段はどれも6マス。「来」は命令形（こ・こよ）の欄が2つに分かれるので、7マスになる。
  const only = (family: string) => page.evaluate((name: string) => { setRangeSelection({ version: 1, preset: 'custom', verbFamilies: [name], adjectiveFamilies: [], auxiliaryItemIds: [] }); }, family);
  await page.evaluate("setManualLevel('table',6)");
  await only('yodan');
  await page.locator('#nextSession').click();
  await mode(page, 'table');
  await solve(page, 'oooooxxx--');
  await finish(page);
  const cells = await page.evaluate('ConjSession.summary(session).cells');
  assert.equal(cells.total, 48);
  assert.ok((await text()).includes(`${cells.correct} / 48マス 正解`), await text());
  assert.match(await text(), /全部できた表 5 \/ 8/);
  // 1問が縦1列、1マスが1つの□。まちがえたのは6〜8問目の先頭、答えを見たのは9・10問目。
  const grid = await page.locator('#resultGrid > *').evaluateAll((columns: HTMLElement[]) => columns.map((column) => [...column.children].map((one) => ({ right: 'o', wrong: 'x', seen: '-' })[(one as HTMLElement).dataset.mark!]).join('')));
  assert.deepEqual(grid, ['oooooo', 'oooooo', 'oooooo', 'oooooo', 'oooooo', 'xooooo', 'xooooo', 'xooooo', '------', '------']);
  assert.equal(await page.locator('#resultGrid').getAttribute('aria-label'), '1問が縦1列。48マス中45マス正解');
  const looks = await page.evaluate(() => ['right', 'wrong', 'seen'].map((mark) => { const style = getComputedStyle(document.querySelector(`#resultGrid [data-mark="${mark}"]`)!); return `${style.backgroundColor} ${style.borderStyle}`; }));
  assert.equal(new Set(looks).size, 3, '3つの塗り分けが同じに見える');
  assert.match(await text(), /答えを見た 2問/);
  await only('ka_hen');
  await page.locator('#nextSession').click();
  await solve(page, '----------');
  await finish(page);
  assert.deepEqual(await page.locator('#resultGrid > *').evaluateAll((columns: HTMLElement[]) => columns.map((column) => column.children.length)), Array(10).fill(7));
  assert.equal(await page.locator('#resultScore').innerText(), '—');
  assert.deepEqual([await page.locator('#lowerLevel').isVisible(), await page.locator('#resultPerfect').isVisible(), await page.locator('#resultGain').isVisible()], [false, false, false]);
  await page.context().close();
}

async function retry(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: { ...verb, conjTablePreferences: JSON.stringify({ version: 1, mode: 'manual', manualLevel: 3 }) } });
  await solve(page, 'oxoxoooooo');
  const missed = await page.evaluate("session.results.filter(one=>!one.correct).map(one=>({id:one.itemId,blanks:[...one.blankSlots].sort()}))");
  const total = await page.evaluate('stats.total');
  await finish(page);
  assert.equal(await page.locator('#retryMissed').innerText(), 'まちがえた2問をもう一度');
  await page.evaluate('questionLevel=6');
  await page.locator('#retryMissed').click();
  await settle(page);
  assert.equal(await count(page), '1 / 2');
  assert.equal(await page.evaluate('questionLevel'), 3, 'やり直しの問題を、別のレベルとして採点する');
  const shown = () => page.evaluate('({id:current.id,blanks:[...blankSlots].sort()})');
  assert.deepEqual(await shown(), missed[0]);
  await answer(page);
  await page.locator('#next').click();
  assert.deepEqual(await shown(), missed[1]);
  await answer(page, false);
  await finish(page);
  assert.equal(await page.evaluate('stats.total'), total + 2, 'ふつうの解答として記録する');
  assert.equal(await page.locator('#retryMissed').innerText(), 'まちがえた1問をもう一度');
  await page.locator('#nextSession').click();
  assert.equal(await count(page), '1 / 10');
  // 判別は、同じ例文。
  for (const name of ['form', 'type', 'lemma']) {
    await mode(page, name);
    await solve(page, 'xooooxoooo');
    const examples = await page.evaluate("session.results.filter(one=>!one.correct).map(one=>one.example.exampleId)");
    await finish(page);
    await page.locator('#retryMissed').click();
    assert.equal((await sessionState(page)).example, examples[0], name);
    await answer(page);
    await page.locator('#next').click();
    assert.equal((await sessionState(page)).example, examples[1], name);
  }
  await page.context().close();
}

/** 半分に届かないとき。 */
async function lower(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  await mode(page, 'form');
  await solve(page, 'xxxxxxxxoo');
  await finish(page);
  assert.equal(await page.locator('#lowerLevel').isVisible(), false, 'レベル1より下げられない');
  await page.evaluate("activeLevels.form.yogen=reachedLevels.form.yogen=3;ConjLevel.save(localStorage,reachedLevels)");
  await page.locator('#nextSession').click();
  await solve(page, 'xxxxxxoooo');
  await finish(page);
  assert.equal(await page.locator('#lowerLevel').innerText(), 'レベル2に下げて次の10問');
  await page.locator('#lowerLevel').click();
  await settle(page);
  assert.deepEqual([await count(page), await page.locator('#levelBadge').innerText(), await page.evaluate('quizState.masteryStage')], ['1 / 10', 'レベル2（固定）', 1]);
  await page.evaluate("setManualLevel('form',null);restartQuestions()");
  assert.equal(await page.locator('#levelBadge').innerText(), '用言 レベル3', 'おまかせに戻すと、達したレベル');
  await page.context().close();
}

/** 押した場所に別のボタンが入れ替わって出ても、続けて押した2回目では動かない。少し待てば押せる。 */
async function twice(context: Context): Promise<void> {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const page = await context.open(size, { storage: verb, reducedMotion: 'reduce' });
    const tag = `${size.width}`;
    const press = async () => {
      await page.locator('#next').scrollIntoViewIfNeeded();
      const box = await page.locator('#next').boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.click(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await settle(page);
      return [x, y] as const;
    };
    await answer(page);
    await settle(page);
    const at = await press();
    assert.deepEqual([await count(page), await page.evaluate('answered'), await page.evaluate('session.results.length')], ['2 / 10', false, 1], `${tag}: 次の問題の二度押しで、答えが出る`);
    if (await page.evaluate(([x, y]: number[]) => document.elementFromPoint(x, y)?.id, at) === 'reveal') {
      await page.waitForTimeout(600);
      await page.mouse.click(...at);
      await saved(page);
      assert.equal(await page.evaluate('answered'), true, `${tag}: 待っても押せない`);
    }
    await page.evaluate("setManualLevel('form',3)");
    await mode(page, 'form');
    await solve(page, 'xxxxxxxxxx');
    await press();
    assert.deepEqual([await result(page).isVisible(), await page.evaluate("[session.kind,levelFor('form','yogen'),document.getElementById('sourceCredits').open]")], [true, ['normal', 3, false]], `${tag}: 結果を見るの二度押しで、結果のボタンまで押す`);
    await page.context().close();
  }
}

/** 途中で届いたレベルは、そのあと正答率が下がっても、結果で知らせて使う。 */
async function peak(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  await page.evaluate("window.__compute=computeLevels;computeLevels=()=>({...window.__compute(),table:{yogen:session.results.length===2?5:4,aux:1}});activeLevels.table.yogen=4;reachedLevels.table.yogen=4;ConjLevel.save(localStorage,reachedLevels);startSession()");
  await solve(page, 'ooo');
  await page.locator('#levelBadge').click();
  assert.equal(await page.locator('#levelNext').innerText(), '次の10問から、レベル5になります。');
  await page.locator('#closeLevelDialog').click();
  await page.evaluate('nextQuestion()');
  await solve(page, 'ooooooo');
  await finish(page);
  assert.match(await page.locator('#resultLevelUp').innerText(), /^用言がレベル5に上がりました/);
  assert.equal(await page.locator('#levelBadge').innerText(), '用言 レベル5');
  // 記録を消したら、途中で届いたレベルも残さない。
  await page.evaluate("computeLevels=()=>({...window.__compute(),table:{yogen:session.results.length===1?6:1,aux:1}});startSession()");
  await answer(page);
  assert.equal(await page.evaluate('seenLevels.table.yogen'), 6);
  await page.evaluate("computeLevels=window.__compute;confirmEraseRecord()");
  await saved(page);
  assert.equal(await page.evaluate('activeLevels.table.yogen'), 1, '消した記録からレベルが戻る');
  await page.context().close();
}

/** 別のタブが先に新しいレベルを保存しても、解いたタブで知らせる。 */
async function otherTab(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: verb });
  await mode(page, 'type');
  await solve(page, 'oooooooooo');
  await page.evaluate("ConjLevel.save(localStorage,ConjLevel.raise(activeLevels,computeLevels()).reached)");
  await finish(page);
  assert.match(await page.locator('#resultLevelUp').innerText(), /^用言がレベル[23]に上がりました/);
  // 上がった知らせは、結果で Enter を押しても消えない。
  await page.locator('#sessionResultTitle').press('Enter');
  assert.equal(await page.locator('#resultLevelUp').isVisible(), true, '結果の Enter で知らせが消える');
  // 何も変えずに「この設定で始める」を押しても、次の10問が始まる。
  await page.locator('#rangeChip').click();
  await page.locator('#startStudy').click();
  await settle(page);
  assert.deepEqual([await result(page).isVisible(), await count(page)], [false, '1 / 10'], '「この設定で始める」で始まらない');
  await page.context().close();
}

async function screens(context: Context): Promise<void> {
  await Promise.all([{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 820, height: 1180 }, { width: 667, height: 375 }].map(async (size) => {
    const tag = `${size.width}×${size.height}`;
    const page = await context.open(size, { storage: verb });
    await mode(page, 'type');
    await solve(page, 'xxxxxxxxoo');
    await finish(page);
    assert.equal(await page.evaluate('document.activeElement.id'), 'sessionResultTitle', tag);
    assert.equal(await page.locator('#sessionResultTitle').innerText(), '10問の結果');
    await page.locator('#resultMore').click();
    const found = await page.evaluate(() => {
      const small: string[] = [];
      for (const one of document.querySelectorAll<HTMLElement>('#sessionResult button')) { const box = one.getBoundingClientRect(); if (box.width && (box.height < 43.5 || parseFloat(getComputedStyle(one).fontSize) < 14)) small.push(one.id); }
      return { over: document.documentElement.scrollWidth - innerWidth, small };
    });
    assert.deepEqual(found, { over: 0, small: [] }, tag);
    // 結果・出題設定・札の図鑑を開いているあいだの Enter は、後ろの問題に効かない。
    const before = await sessionState(page);
    await page.locator('#sessionResultTitle').press('Enter');
    assert.deepEqual(await sessionState(page), before, `${tag}: 結果の Enter で進む`);
    await page.locator('#rangeChip').click();
    await page.locator('#studyTitle').press('Enter');
    assert.deepEqual(await sessionState(page), before, `${tag}: 出題設定の Enter で進む`);
    await page.locator('#closeStudy').click();
    assert.equal(await result(page).isVisible(), true, `${tag}: 何も変えずに閉じると結果が消える`);
    // 記録を見て戻ると、同じ結果。
    const shown = await result(page).innerText();
    await page.locator('#resultRecord').click();
    assert.equal(await page.locator('#recordScreen').isVisible(), true);
    await page.locator('#closeRecord').click();
    await settle(page);
    assert.equal(await result(page).innerText(), shown, tag);
    await page.context().close();
  }));
}

/** カードの通知。初めは小さく、答えや解説に重ねない。もらった分は結果にまとめる。 */
async function cards(context: Context): Promise<void> {
  const compactKey = 'koten:conj:kotodama:trial:v1:compact-notice';
  const aux = { conjRangePreferences: JSON.stringify({ version: 1, preset: 'aux' }) };
  await Promise.all([{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 820, height: 1180 }].map(async (size) => {
    const page = await context.open(size, { storage: aux });
    await page.evaluate("window.__cards=[];addEventListener('koten:conj-card',event=>window.__cards.push(event.detail.id))");
    // 通知は2.4秒で消える。遅い機械でも同じものを見られるように、その時計だけ止める。
    await page.evaluate("{const wait=setTimeout;window.setTimeout=(run,ms,...rest)=>wait(run,ms===2400?3e5:ms,...rest);}");
    let seen = 0;
    for (let index = 0; index < 10; index++) {
      if (index) await page.evaluate("document.getElementById('next').click()");
      const before = await page.evaluate('window.__cards.length');
      await answer(page);
      await settle(page);
      if (await page.evaluate('window.__cards.length') === before) continue;
      seen++;
      await page.locator('#kdReward').waitFor({ state: 'visible' });
      const hits = await page.evaluate(() => {
        const notice = document.getElementById('kdReward')!, box = notice.getBoundingClientRect();
        const over = [...document.querySelectorAll<HTMLElement>('#next,#feedback,.card .katsuyo,#gloss,#exampleTranslation,#sessionCount')].filter((one) => {
          const other = one.getBoundingClientRect();
          return other.width && other.height && other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top;
        }).map((one) => one.id || one.className);
        return { over, small: notice.classList.contains('kd-reward-compact'), inside: box.top >= 0 && box.right <= innerWidth };
      });
      assert.deepEqual(hits, { over: [], small: true, inside: true }, `${size.width}`);
    }
    assert.ok(seen > 0, 'カードが1枚も出ていない');
    await finish(page);
    const got = await page.evaluate('window.__cards.length');
    assert.ok((await page.locator('#resultGain').innerText()).endsWith(`札 ${got}枚`), await page.locator('#resultGain').innerText());
    assert.equal(await page.locator('#kdReward').isVisible(), false, '結果の上に通知が残る');
    // 結果を開いたあとに届いた分も足す。
    await page.evaluate("dispatchEvent(new CustomEvent('koten:conj-card',{detail:{id:'x'}}))");
    assert.ok((await page.locator('#resultGain').innerText()).endsWith(`札 ${got + 1}枚`));
    await page.locator('#nextSession').click();
    assert.equal(await page.evaluate('session.cards.length'), 0);
    await page.context().close();
  }));

  const page = await context.open({ width: 375, height: 667 }, { storage: { ...aux, [compactKey]: 'false' } });
  const both = () => page.evaluate("[document.getElementById('compactCardNotice').checked,document.getElementById('kdCompactNotice').checked]");
  assert.deepEqual(await both(), [false, false], '大きい通知を選んだ人が、小さい通知になる');
  await page.locator('#openSettings').click();
  await page.locator('#compactCardNotice').check();
  assert.deepEqual([await both(), await page.evaluate(`localStorage.getItem('${compactKey}')`)], [[true, true], 'true']);
  await page.locator('#closeSettings').click();
  await page.locator('#kdEntry').click();
  await page.locator('#kdCompactNotice').uncheck();
  assert.deepEqual([await both(), await page.evaluate(`localStorage.getItem('${compactKey}')`)], [[false, false], 'false']);
  // 札の図鑑を開いているあいだの Enter は、後ろの問題に効かない。
  await page.locator('#kdClose').click();
  await answer(page);
  const before = await sessionState(page);
  await page.locator('#kdEntry').click();
  await page.locator('#kdProgress').evaluate((one: HTMLElement) => { one.tabIndex = -1; one.focus(); });
  await page.keyboard.press('Enter');
  assert.deepEqual(await sessionState(page), before);
  await page.context().close();

  // カードを使わないときは、設定も出さない。
  const off = await context.open({ width: 375, height: 667 }, { path: '?kotodama=0' });
  await off.locator('#openSettings').click();
  assert.equal(await off.locator('#compactCardNotice').isVisible(), false);
  await off.context().close();
}
