// 書いて答える欄と、判別の例文。変換を確定した Enter を答えの決定と取り違えないこと、出典が本文に重ならないこと、
// 採点の印が回答欄の左側に出ること。
import assert from 'node:assert/strict';
import { saved, settle, showTable, type Context } from './harness.ts';

const mode = async (page: any, name: string) => {
  await page.evaluate((value: string) => (document.querySelector(`[data-quiz-mode="${value}"]`) as HTMLElement).click(), name);
  await settle(page);
};

/**
 * Safari の順番で変換を終える：compositionend のあとに、確定の Enter が届く。
 * keyCode が 229 でない場合を試すため、13 で送る。
 */
const confirmByEnter = (page: any, selector: string, text: string) => page.evaluate(([target, value]: string[]) => {
  const input = document.querySelector(target) as HTMLInputElement;
  input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: value }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true, cancelable: true } as KeyboardEventInit));
}, [selector, text]);

async function imeEnter(context: Context): Promise<void> {
  const page = await context.open({ width: 390, height: 664 }, { storage: { conjRangePreferences: JSON.stringify({ version: 1, preset: 'verb' }) } });
  await showTable(page, 'tayu');
  await page.evaluate("blankSlots=new Set([key('main',5)]);render();closeEditor(false)");
  await page.locator('.katsuyo .editable-answer').click();
  await confirmByEnter(page, '.editor input', 'え');
  assert.equal(await page.evaluate('answered'), false, '活用表: 変換を確定した Enter で採点された');
  assert.equal(await page.locator('.editor input').inputValue(), 'え', '活用表: 確定したあとに続きを書けない');
  await confirmByEnter(page, '.editor input', 'えよ');
  await page.waitForTimeout(150);
  await page.locator('.editor input').press('Enter');
  await page.waitForFunction('answered');
  await saved(page);
  assert.match(await page.locator('.katsuyo .editable-answer').getAttribute('class'), /\bcorrect\b/, '活用表: 正しい答えが誤答になる');

  await mode(page, 'lemma');
  await confirmByEnter(page, '#quizLemmaInput', 'あ');
  assert.equal(await page.evaluate('quizState.answered'), false, '終止形: 変換を確定した Enter で採点された');
  await page.waitForTimeout(150);
  await page.locator('#quizLemmaInput').press('Enter');
  await page.waitForFunction('quizState.answered');
  await saved(page);

  await mode(page, 'type');
  await page.evaluate(`(()=>{
    quizState.rowMode='input';quizState.selectedAnswer=quizChoices.find(choice=>choice.rowRequired).canonical;renderQuizUI();
  })()`);
  await confirmByEnter(page, '#quizRowInput', 'カ');
  assert.equal(await page.evaluate('quizState.answered'), false, '行の入力: 変換を確定した Enter で採点された');
  await page.waitForTimeout(150);
  await page.locator('#quizRowInput').press('Enter');
  await page.waitForFunction('quizState.answered');
  await saved(page);

  // 範囲コードは、適用すると読めないコードの知らせが出る。その有無で、適用されたかを見る。
  const applied = () => page.evaluate("document.getElementById('rangeCodeMessage').dataset.error==='true'");
  await confirmByEnter(page, '#rangeCodeInput', 'wrong');
  assert.equal(await applied(), false, '範囲コード: 変換を確定した Enter で適用された');
  await page.waitForTimeout(150);
  await page.evaluate("document.getElementById('rangeCodeInput').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
  assert.equal(await applied(), true, '範囲コード: Enter で適用できない');
  await page.context().close();
}

/** いまの例文の配置。重なりは、本文の文字と出典の枠で見る。1列の例文は重なりが1px ほどのこともあるので、間が2px より狭ければ重なりとみなす。 */
const placement = (page: any) => page.evaluate(() => {
  const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(document.getElementById('exampleText')!);
  const ink = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
  const foot = box('exampleFoot'), panel = box('examplePanel'), table = box('tablePanel');
  const hits = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  return {
    overlap: ink.some((rect) => rect.left < foot.right + 2),
    spill: ink.some((rect) => rect.right > panel.right + 1) || foot.left < panel.left - 1,
    table: table.width > 0 && [...ink, foot].some((rect) => hits(rect, table)),
    sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
/** 採点の印は、入力する手で隠れない左側に、答えの文字と重ならずに出す。答えの文字は欄の中央にある。 */
const markPlace = (page: any) => page.evaluate(() => {
  const icon = document.getElementById('quizLemmaResultIcon')!, input = document.getElementById('quizLemmaInput') as HTMLInputElement;
  const mark = icon.getBoundingClientRect(), field = input.getBoundingClientRect();
  return {
    shown: mark.width > 0 && mark.left >= field.left && mark.top >= field.top - 2 && mark.bottom <= field.bottom + 2,
    left: mark.right <= field.left + parseFloat(getComputedStyle(input).paddingLeft),
  };
});
/** 利用者の iPhone で重なっていた例文（2026-12-30）。1列、3列、3列のあとにもう一度1列を、続けて出す。 */
const reported = ['drill:word-fuku-007', 'drill:word-saku-005', 'drill:word-kiku-001', 'drill:word-fuku-007'];
const clear = { overlap: false, spill: false, table: false, sideways: false };

async function sourcePlace(context: Context, size: { width: number; height: number }): Promise<void> {
  const page = await context.open(size);
  await mode(page, 'lemma');
  // 折り返しの多い順に、長さの違う例文を見る。
  const ids: string[] = await page.evaluate(`(()=>{
    const pool=quizRecords.filter(entry=>quizEngine.isPublicQuizEligible(entry,'lemma')&&entry.quotationExcerpt)
      .sort((a,b)=>b.quotationExcerpt.length-a.quotationExcerpt.length);
    return Array.from({length:12},(_,index)=>pool[Math.floor(index*(pool.length-1)/11)].exampleId);
  })()`);
  for (const id of [...reported, ...ids]) {
    await page.evaluate(`(()=>{
      const example=quizRecords.find(entry=>entry.exampleId===${JSON.stringify(id)});
      current={...example.tableItem};answers={};selected=null;answered=false;blankSlots=new Set();
      quizState=quizEngine.createQuizState({example,quizMode:'lemma',choiceScope:'near',supportLevel:0,rowMode:'omitted'});
      quizState.masteryStage=0;quizChoices=[];render();
    })()`);
    await settle(page);
    const tag = `${size.width}×${size.height} ${id}`;
    assert.deepEqual(await placement(page), clear, `${tag}: 出題のとき`);
    await page.evaluate('quizState=quizEngine.requestNextHint(quizState);renderQuizUI()');
    await settle(page);
    assert.deepEqual(await placement(page), clear, `${tag}: ヒントを見たとき`);
    await page.locator('#quizLemmaInput').fill('あ');
    await page.evaluate('gradeQuiz()');
    await saved(page);
    await settle(page);
    assert.deepEqual(await placement(page), clear, `${tag}: 答え合わせのあと`);
    await page.waitForTimeout(500);
    assert.deepEqual(await markPlace(page), { shown: true, left: true }, `${tag}: 採点の印の場所`);
  }
  await page.context().close();
}

export async function answer(context: Context): Promise<void> {
  await imeEnter(context);
  // 幅320pxは、表を出すと例文に使える幅がいちばん狭い。
  for (const size of [{ width: 390, height: 664 }, { width: 375, height: 667 }, { width: 320, height: 640 }, { width: 1280, height: 800 }]) await sourcePlace(context, size);
}
