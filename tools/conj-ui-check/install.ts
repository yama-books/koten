// ホーム画面に追加する手順：ブラウザごとの文と画像、拡大と閉じる、問題への影響がないこと。
import assert from 'node:assert/strict';
import { settle, type Context } from './harness.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const CHROME = `${IPHONE} CriOS/131.0.0.0 Mobile/15E148 Safari/604.1`;
const SAFARI = `${IPHONE} Version/18.0 Mobile/15E148 Safari/604.1`;
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const AFTER = ['出てきた画面で「表示を増やす」を押します。', '下へ動かして、「ホーム画面に追加」を押します。', '「追加」を押します。「Webアプリとして開く」が出ているときは、オンのままにします。'];

export async function install(context: Context): Promise<void> {
  const show = (width: number, height: number, userAgent: string) => context.open({ width, height }, { userAgent, storage: { conjInstallNoticeDismissed: '' } });
  const steps = (page: any) => page.locator('#installStepsList li').evaluateAll((list: HTMLElement[]) => list.map((one) => one.firstChild!.textContent));
  /** 画像の名前、縦横の比のずれ、案内の枠からのはみ出し。 */
  const pictures = async (page: any) => {
    // 画面に入ってから読み込む画像なので、1枚ずつ見える所まで送る。
    for (const one of await page.locator('#installStepsList img').all()) { await one.scrollIntoViewIfNeeded(); await one.evaluate((img: HTMLImageElement) => img.decode()); }
    return page.locator('#installStepsList img').evaluateAll((list: HTMLImageElement[]) => list.map((img) => {
      const box = img.getBoundingClientRect(), guide = document.getElementById('installGuide')!.getBoundingClientRect();
      const good = Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) < 0.1 * (box.width / box.height) && box.left >= guide.left && box.right <= guide.right;
      return `${img.src.split('/').at(-1)}${good ? '' : ` 形か位置が違う ${box.width}x${box.height}`}`;
    }));
  };
  const noOverflow = async (page: any, tag: string) => assert.ok(await page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), `${tag}: 横にはみ出す`);

  for (const [tag, width, height, agent, first, shot] of [
    ['iPhone Chrome', 390, 844, CHROME, '左上の共有ボタンを押します。', 'home-share.webp'],
    ['iPhone Safari', 390, 844, SAFARI, 'このボタンを押します。見えないときは、「…」を押すと「共有」があります。', 'home-share-icon.webp'],
    ['iPhone Safari 320', 320, 568, SAFARI, 'このボタンを押します。見えないときは、「…」を押すと「共有」があります。', 'home-share-icon.webp'],
  ] as const) {
    const page = await show(width, height, agent);
    const summary = page.locator('#installSteps > summary');
    assert.equal(await summary.innerText(), 'やり方を見る', tag);
    assert.equal(await page.locator('#installStepsList').isVisible(), false, `${tag}: 初めから開いている`);
    await summary.click();
    assert.deepEqual(await steps(page), [first, ...AFTER], tag);
    assert.deepEqual(await pictures(page), [shot, 'home-more.webp', 'home-ios.webp'], tag);
    assert.deepEqual(await page.locator('#installStepsList button span').allInnerTexts(), ['押すと大きくなります', '押すと大きくなります'], tag);
    await noOverflow(page, tag);
    const viewer = page.locator('#installStepsViewer');
    for (const [index, large] of [[0, 'home-more.webp'], [1, 'home-ios-large.webp']] as const) {
      await page.locator('#installStepsList button').nth(index).click();
      assert.equal(await viewer.evaluate((one: HTMLDialogElement) => one.open), true, `${tag}: ${large} が開かない`);
      const seen = await viewer.locator('img').evaluate(async (img: HTMLImageElement) => { await img.decode(); await new Promise((resolve) => requestAnimationFrame(resolve)); await Promise.all(document.getAnimations().filter((one) => one.effect?.getComputedTiming().iterations !== Infinity).map((one) => one.finished.catch(() => undefined))); const box = img.getBoundingClientRect(); return [img.src.split('/').at(-1), box.width > 200 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight, Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) < 0.05]; });
      assert.deepEqual(seen, [large, true, true], `${tag}: 大きい画像が違うか、画面に収まらない`);
      await viewer.locator('button').click();
      assert.equal(await viewer.isVisible(), false, `${tag}: 押しても閉じない`);
    }
    await page.context().close();
  }

  // Android は文だけ。パソコンには出さない。
  const android = await show(390, 844, ANDROID);
  // Chrome 系では、ブラウザが追加のボタンを出せると分かった時点で、手順を引っ込める。
  await android.locator('#installSteps > summary').click();
  assert.deepEqual(await steps(android), ['Chrome の右上の「︙」を押します。', '「ホーム画面に追加」を押します。', '「インストール」か「追加」を押します。']);
  assert.equal(await android.locator('#installStepsList img').count(), 0);
  await android.evaluate("window.dispatchEvent(new Event('beforeinstallprompt',{cancelable:true}))");
  assert.deepEqual([await android.locator('#installSteps').isVisible(), await android.locator('#installGuideAdd').isVisible()], [false, true]);
  await android.context().close();
  const desktop = await show(1280, 800, WINDOWS);
  assert.deepEqual([await desktop.locator('#installGuide').isVisible(), await desktop.locator('#installSteps').isVisible()], [true, false]);
  await desktop.context().close();

  // キーボードで開け閉めしても、答えたあとの問題は進まない。
  const keys = await show(390, 844, SAFARI);
  await keys.evaluate("document.querySelector('[data-quiz-mode=\"form\"]').click()");
  await settle(keys);
  await keys.evaluate("document.querySelector('#quizChoices button:not(:disabled)').click()");
  await keys.waitForFunction('answered&&!window.ConjRecordSaving');
  const id = await keys.evaluate('quizState.example.exampleId');
  await keys.locator('#installSteps > summary').press('Enter');
  assert.equal(await keys.locator('#installStepsList').isVisible(), true, 'Enter で開かない');
  await keys.locator('#installStepsList button').first().press('Enter');
  await keys.locator('#installStepsViewer').waitFor({ state: 'visible' });
  await keys.locator('#installStepsViewer button').press('Enter');
  assert.equal(await keys.locator('#installStepsViewer').isVisible(), false);
  assert.deepEqual(await keys.evaluate('[answered,quizState.example.exampleId]'), [true, id], '手順を開いた Enter で、問題が進む');
  await keys.context().close();

  // iPad の Safari は Mac を名乗る。タッチ点の数で見分け、手順は文とボタンの下に1行を使って出す。
  const pad = await show(820, 1180, IPAD);
  await pad.evaluate(() => { Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); (window as any).initInstallGuide(); });
  await pad.locator('#installSteps > summary').click();
  assert.equal((await steps(pad)).length, 4);
  assert.equal((await pictures(pad)).length, 3);
  assert.equal(await pad.evaluate("document.getElementById('installSteps').getBoundingClientRect().top>=document.getElementById('installGuideNever').getBoundingClientRect().bottom"), true);
  await noOverflow(pad, 'iPad');
  await pad.context().close();
}
