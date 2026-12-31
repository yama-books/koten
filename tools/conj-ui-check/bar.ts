// 画面の下に固定したボタンの行が、答えの文・正解の選択肢・書いているマスを隠さない。
import assert from 'node:assert/strict';
import { answerQuiz, settle, showTable, type Context } from './harness.ts';

const sizes = [{ width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1180, height: 820 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }];

export async function bar(context: Context): Promise<void> {
  const failures: string[] = [];
  /** 要素の上端と下端の内側が、ほかのものに覆われず画面に出ている。 */
  const seen = (page: any, selector: string) => page.evaluate((name: string) => {
    const element = document.querySelector(name);
    if (!element) return 'ない';
    const box = element.getBoundingClientRect();
    for (const y of [box.top + 2, (box.top + box.bottom) / 2, box.bottom - 2]) {
      const top = document.elementFromPoint((box.left + box.right) / 2, y);
      if (!top || !(top === element || element.contains(top) || top.contains(element))) return `y=${y.toFixed(0)} が ${top ? top.id || top.className : '画面の外'}`;
      if (top !== element && !element.contains(top) && top.closest('.actions')) return 'ボタンの行の裏';
    }
    return '';
  }, selector);
  await Promise.all(sizes.map(async (size) => {
    const tag = `${size.width}×${size.height}`;
    const page = await context.open(size, { reducedMotion: 'reduce' });
    for (const name of ['form', 'type']) {
      await page.evaluate((value: string) => (document.querySelector(`[data-quiz-mode="${value}"]`) as HTMLElement).click(), name);
      for (let turn = 0; turn < 4; turn += 1) {
        await settle(page);
        await answerQuiz(page, false);
        await settle(page);
        for (const selector of ['#feedback', '#quizChoices .is-correct']) {
          // 答えの位置まで送るのは描き直し（rAF 2回）の後。WebKit は rAF だけが2秒以上途切れることがあるので、5秒まで待つ。
          let why = await seen(page, selector);
          for (let wait = 0; why && wait < 50; wait += 1) { await page.waitForTimeout(100); why = await seen(page, selector); }
          if (why) failures.push(`${tag} ${name}: 答えの後の ${selector} が見えない（${why}）`);
        }
        await page.evaluate('nextQuestion()');
      }
    }
    await page.evaluate(() => (document.querySelector('[data-quiz-mode="table"]') as HTMLElement).click());
    for (const id of ['naku', 'kanasi', 'maji_aux']) {
      await showTable(page, id);
      await page.evaluate('scrollTo(0,0)');
      const count = await page.locator('.katsuyo .editable-answer').count();
      await page.evaluate('focusFirstBlank()');
      for (let step = 0; step < count; step += 1) {
        const why = await seen(page, '.editor input');
        if (why) failures.push(`${tag} ${id}: ${step + 1}番目のマスが見えない（${why}）`);
        await page.keyboard.type('あ');
        if (step < count - 1) await page.keyboard.press('Enter');
      }
      await page.evaluate('closeEditor(false)');
    }
    await page.context().close();
  }));
  assert.equal(failures.length, 0, `${failures.length} 件\n  ${failures.slice(0, 40).join('\n  ')}`);
}
