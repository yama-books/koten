// 手書きのマルとチェック：マスの中に収まり、答えの文字の後ろにある。
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import path from 'node:path';
import { answerQuiz, fillTable, root, saved, settle, showTable, type Context } from './harness.ts';

export async function marks(context: Context): Promise<void> {
  const bytes = ['ok', 'ng'].map((name) => statSync(path.join(root, `conj/img/result-${name}.png`)).size);
  assert.ok(bytes[0] + bytes[1] < 20_000, `マルとチェックの画像が重い: ${bytes.join(' + ')} バイト`);

  for (const size of [{ width: 375, height: 667 }, { width: 1280, height: 800 }]) {
    const page = await context.open(size);
    for (const id of ['naku', 'kanasi']) {
      const tag = `${size.width}×${size.height} ${id}`;
      await showTable(page, id);
      await fillTable(page, 1);
      await page.locator('#check').click();
      await saved(page);
      await settle(page);
      await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.katsuyo .cell-result-icon')].every((icon) => icon.complete));
      // 印は透明や小さい形から動いて現れる。画面の混み具合で動き出す前に当たらないよう、動きが終わった形を測る。
      await page.evaluate(() => Promise.all([...document.querySelectorAll('.katsuyo .cell-result-icon')].flatMap((icon) => icon.getAnimations()).map((animation) => animation.finished)));
      const found = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.katsuyo .cell-result-icon')].map((icon) => {
        const box = (element: Element) => { const { left, top, right, bottom, width, height } = element.getBoundingClientRect(); return { left, top, right, bottom, width, height }; };
        const wrap = icon.closest('.cell-answer-wrap') as HTMLElement;
        const frame = wrap.querySelector('.blank-frame') as HTMLElement;
        const slot = icon.closest('.combo-slot,.multi-form-slot,td') as HTMLElement;
        return {
          rect: box(icon), cell: box(slot), frame: box(frame), src: icon.getAttribute('src'), natural: icon.naturalWidth,
          single: slot.matches('td.single'), zIndex: getComputedStyle(icon).zIndex, isolation: getComputedStyle(wrap).isolation, frameColor: getComputedStyle(frame).backgroundColor,
          // 表は transform で拡大されることがある。見た目ではなく、指定した大きさを見る。
          width: icon.offsetWidth, height: icon.offsetHeight, display: getComputedStyle(icon).display, opacity: getComputedStyle(icon).opacity,
        };
      }));
      assert.ok(found.length >= 5, `${tag}: 印が ${found.length} 個しかない`);
      assert.equal(found.filter((mark: any) => mark.src === './img/result-ng.png').length, 1, `${tag}: チェックは1つ`);
      for (const mark of found) {
        const { rect, cell, frame } = mark;
        assert.ok(mark.natural > 0, `${tag}: 印の画像を読めていない ${mark.src}`);
        assert.ok(mark.display !== 'none' && mark.opacity === '1', `${tag}: 印が見えない ${mark.src} ${mark.display}/${mark.opacity}`);
        assert.ok(rect.left >= cell.left - 0.5 && rect.right <= cell.right + 0.5 && rect.top >= cell.top - 0.5 && rect.bottom <= cell.bottom + 0.5, `${tag}: 印がマスからはみ出す ${JSON.stringify({ rect, cell })}`);
        assert.ok(Math.abs((rect.top + rect.bottom) - (frame.top + frame.bottom)) < 3 && Math.abs((rect.left + rect.right) - (frame.left + frame.right)) < 3, `${tag}: 印が答えの中央にない`);
        assert.ok(mark.zIndex === '-1' && mark.isolation === 'isolate' && mark.frameColor === 'rgba(0, 0, 0, 0)', `${tag}: 答えの文字が印の後ろになる ${mark.zIndex}/${mark.isolation}/${mark.frameColor}`);
        if (mark.single) assert.equal(mark.height, 40, `${tag}: 1列のマスの印の高さ`);
        else assert.ok(Math.min(mark.height, mark.width) >= 22, `${tag}: 狭い枠の印が小さすぎる ${mark.width}×${mark.height}px`);
      }
    }
    // 判別の誤答は、「×」の文字ではなくチェックの画像で示す。
    await page.evaluate("document.querySelector('[data-quiz-mode=\"form\"]').click()");
    await page.locator('#quizChoices button').first().waitFor();
    await answerQuiz(page, false);
    const wrong = page.locator('.quiz-choice.is-wrong');
    assert.equal(await wrong.count(), 1);
    assert.equal(await wrong.locator('img.quiz-wrong-mark').getAttribute('src'), './img/result-ng.png');
    assert.equal(await wrong.evaluate((element: Element) => getComputedStyle(element, '::after').content), 'none');
    assert.equal(await wrong.locator('.quiz-choice-label').evaluate((element: Element) => getComputedStyle(element).zIndex), '1', '選択肢の文字が印の後ろになる');
    assert.match(await wrong.getAttribute('aria-label'), /・あなたの答え$/);
    assert.equal(await page.locator('.quiz-choice.is-correct img.quiz-correct-mark').count(), 1);
    await page.context().close();
  }
}
