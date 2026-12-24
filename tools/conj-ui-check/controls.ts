// 操作の文字の大きさ、押せる範囲、固定するボタンの行。
import assert from 'node:assert/strict';
import { settle, type Context } from './harness.ts';

const sizes = [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 820, height: 1180 }, { width: 1280, height: 800 }];
const pressable = ['#rangeChip', '#levelBadge', '#openRecord', '#openSettings', '#kdEntry', '#check', '#reveal', '#next', '[data-quiz-mode]', '.example-toggle'];
const modes = ['table', 'form', 'type', 'lemma'];

export async function controls(context: Context): Promise<void> {
  const failures: string[] = [];
  const check = (ok: boolean, message: string) => { if (!ok) failures.push(message); };
  await Promise.all(sizes.map(async (size) => {
    const page = await context.open(size, { storage: { conjRangePreferences: JSON.stringify({ version: 1, preset: 'adjective' }) } });
    await page.locator('#kdEntry').waitFor();
    assert.equal(await page.locator('#openRecord').innerText(), '記録');
    assert.ok((await page.locator('.wrap > header').boundingBox()).height <= 50, `${size.width}: 見出しが2段になる`);
    assert.match(await page.locator('#rangeChip').innerText(), /形容詞・形容動詞/);
    if (size.width > 700) {
      // 広い画面で前から大きかった文字を、縮めない。
      const wide = await page.evaluate(() => Object.fromEntries(['#feedback', '#kind', '#reveal', '#openRecord'].map((name) => [name, parseFloat(getComputedStyle(document.querySelector(name)!).fontSize)])));
      assert.deepEqual(wide, { '#feedback': 13, '#kind': 13, '#reveal': 16, '#openRecord': 16 }, `${size.width}`);
    }
    for (const mode of modes) {
      const tag = `${size.width}×${size.height} ${mode}`;
      await page.evaluate((name: string) => (document.querySelector(`[data-quiz-mode="${name}"]`) as HTMLElement).click(), mode);
      await settle(page);
      for (const phase of ['答える前', '答えの後']) {
        if (phase === '答えの後') { await page.evaluate('grade(true)'); await page.waitForFunction(() => !(window as any).ConjRecordSaving); await settle(page); }
        const found = await page.evaluate((selectors: string[]) => {
          const visible = (element: Element) => (element as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
          const out: Array<{ name: string; font: number; hit: boolean; primary: boolean; width: number; clipped: boolean }> = [];
          for (const selector of selectors) for (const element of document.querySelectorAll<HTMLElement>(selector)) {
            if (!visible(element)) continue;
            element.scrollIntoView({ block: 'nearest' });
            const box = element.getBoundingClientRect();
            const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
            const hit = [-21.5, 21.5].every((offset) => { const top = document.elementFromPoint(x, Math.max(0, Math.min(innerHeight - 1, y + offset))); return !!top && (top === element || element.contains(top)); });
            const inner = element.querySelector('span') ?? element;
            out.push({ name: element.dataset.quizMode ?? selector, font: parseFloat(getComputedStyle(element).fontSize), hit, primary: element.matches('.actions .primary'), width: box.width, clipped: !element.matches('#rangeChip') && inner.scrollWidth > inner.clientWidth + 1 && inner.clientWidth > 0 });
          }
          return out;
        }, pressable);
        check(found.length >= 10, `${tag} ${phase}: 操作が ${found.length} 個しか見えない`);
        for (const one of found) {
          check(one.font >= (one.primary ? 16 : 14), `${tag} ${phase} ${one.name}: 文字が ${one.font}px`);
          check(one.hit, `${tag} ${phase} ${one.name}: 縦44pxの範囲で押せない`);
          check(!one.clipped, `${tag} ${phase} ${one.name}: 文字が切れる`);
        }
        const layout = await page.evaluate(() => {
          scrollTo(0, 0);
          const small: string[] = [];
          const walker = document.createTreeWalker(document.querySelector('.wrap')!, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const parent = walker.currentNode.parentElement!;
            // 表の答え・ルビ・一行書きの用例は、枠に合わせて縮む文字なので除く。
            if (!walker.currentNode.textContent!.trim() || parent.closest('.katsuyo,#exampleText,rt,script,style') || !(parent as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
            const font = parseFloat(getComputedStyle(parent).fontSize);
            if (font < 11) small.push(`${parent.id ? `#${parent.id}` : `.${parent.className}`} ${font}px`);
          }
          const chip = document.getElementById('rangeChip')!.getBoundingClientRect();
          const actions = document.querySelector('.actions')!.getBoundingClientRect();
          return { overflow: document.documentElement.scrollWidth - innerWidth, chip: chip.height, actionsBottom: actions.bottom, small: [...new Set(small)] };
        });
        check(layout.overflow <= 0, `${tag} ${phase}: 横に ${layout.overflow}px はみ出す`);
        check(layout.chip < 50, `${tag}: 範囲の名前が2行になる（${layout.chip}px）`);
        check(!layout.small.length, `${tag} ${phase}: 11px 未満の文字 ${layout.small.join('、')}`);
        if (size.width > 700) check(layout.actionsBottom <= size.height, `${tag} ${phase}: ボタンの行が画面の外（下端 ${layout.actionsBottom.toFixed(0)}）`);
      }
    }
    await page.context().close();
  }));
  assert.equal(failures.length, 0, `${failures.length} 件\n  ${failures.slice(0, 60).join('\n  ')}`);
}
