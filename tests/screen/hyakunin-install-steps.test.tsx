import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { InstallSteps, installPlatform } from '../../packages/hyakunin/src/ui/components/InstallSteps.tsx';

let root: HTMLDivElement;
beforeEach(() => { root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); });
const steps = () => [...root.querySelectorAll('li')].map((li) => [li.firstChild?.textContent, li.querySelector('img')?.getAttribute('alt') ?? null]);

test('ホーム画面に追加する方法: ブラウザごとの手順を、押す場所の画像つきで出す', async () => {
  expect(installPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 })).toBe('ios-chrome');
  expect(installPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 })).toBe('ios');
  expect(installPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', maxTouchPoints: 5 })).toBe('ios');
  expect(installPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', maxTouchPoints: 5 })).toBe('android');
  expect(installPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', maxTouchPoints: 0 })).toBe('other');

  await act(async () => { render(<InstallSteps platform="ios-chrome" />, root); });
  expect(root.querySelector('summary')?.textContent).toBe('やり方を見る');
  expect(steps()).toEqual([
    ['左上の共有ボタンを押します。', '画面の左上、アドレスの左にある共有ボタンに丸がついた画像'],
    ['出てきた画面で「表示を増やす」を押します。', '右端にある「表示を増やす」に丸がついた画像'],
    ['下へ動かして、「ホーム画面に追加」を押します。', '一覧の下のほうにある「ホーム画面に追加」に丸がついた画像'],
    ['「追加」を押します。「Webアプリとして開く」が出ているときは、オンのままにします。', null],
  ]);
  // Pictures that are hard to read small open larger.
  expect(root.querySelectorAll('button.install-steps__shot')).toHaveLength(2);

  await act(async () => { render(<InstallSteps platform="ios" summary="ホーム画面に追加する方法" />, root); });
  expect(root.querySelector('summary')?.textContent).toBe('ホーム画面に追加する方法');
  expect(steps()[0][0]).toBe('このボタンを押します。見えないときは、「…」を押すと「共有」があります。');

  await act(async () => { render(<InstallSteps platform="android" />, root); });
  expect(steps().map(([text]) => text)).toEqual(['Chrome の右上の「︙」を押します。', '「ホーム画面に追加」を押します。', '「インストール」か「追加」を押します。']);

  await act(async () => { render(<InstallSteps platform="other" />, root); });
  expect(root.innerHTML).toBe('');
});
