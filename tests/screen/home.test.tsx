import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { appConfig } from '@koten/shared/app-config';
import { loadJson } from '@koten/shared/data/load';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import type { Session } from '@koten/shared/domain/event';

const homeJsdom = (globalThis as typeof globalThis & { jsdom?: { window: Window } }).jsdom;
if (homeJsdom) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: homeJsdom.window.localStorage });

vi.mock('@koten/shared/data/load', () => ({
  loadJson: vi.fn().mockResolvedValue([]),
}));

import { Home } from '../../packages/hyakunin/src/ui/screens/Home.tsx';

let container: HTMLDivElement | undefined;

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
    container = undefined;
  }
  window.localStorage.clear();
});

async function renderHome(onOpenKaruta?: Parameters<typeof Home>[0]['onOpenKaruta']) {
  const port = { ...createMemoryPort(), saveLocalReport: async () => true };
  await port.saveSettings({ key: 'user', reading: 'no-ruby', writing: 'vertical', order: 'number', soundEnabled: false, noticeConfirmed: true });
  container = document.createElement('div');
  document.body.append(container);
  await act(async () => {
    render(<Home port={port} onOpenKaruta={onOpenKaruta} />, container!);
    await Promise.resolve();
  });
  return container;
}

test('home: renders the product display name', async () => {
  const root = await renderHome();
  expect(root.textContent).toContain(appConfig.products.hyakunin.displayName);
});

test('home: shows the range inputs', async () => {
  const root = await renderHome();
  expect(root.querySelectorAll('input[type="number"]')).toHaveLength(2);
  const count = root.querySelector('.hy-range-v02-fields output');
  expect(count?.textContent).toBe('100首');
  expect(root.querySelector('.hy-range-v02-start')?.firstElementChild).toBe(root.querySelector('.entry-start'));
  expect(root.querySelector('.poem-range-summary')).toBeNull();
});

async function renderRestorableHome(to: number, confirmed = 0) {
  const port = { ...createMemoryPort(), saveLocalReport: async () => true };
  const session: Session = { sessionId: 'resume', product: 'hyakunin', from: 1, to, entry: 'learn', order: 'number', startedOn: '2026-09-06', completed: false, questionCount: 10 };
  port.loadLastSession = async () => session;
  port.listEvents = async () => Array.from(
    { length: confirmed },
    (_, index) => ({ product: 'hyakunin', poemId: `p${String(index + 1).padStart(3, '0')}` }) as never,
  );
  const poems = Array.from({ length: to }, (_, index) => ({ cardNo: index + 1 }));
  container = document.createElement('div');
  document.body.append(container);
  await act(async () => {
    render(<Home port={port} poems={poems as never} />, container!);
    await Promise.resolve();
    await Promise.resolve();
  });
  return container;
}

// v0.3a RES-02: 再開案内は小型。題・モード・範囲と残りの首数・「続きから」だけで、分割の説明や進捗メーターを重ねない。
test('home: a one-chunk restore shows the compact offer with range and remaining cards', async () => {
  const root = await renderRestorableHome(20);
  const restore = root.querySelector('.hy-resume-v03')!;
  expect(restore.textContent).toContain('中断した練習があります');
  expect(restore.textContent).toContain('1〜20番・あと20首');
  expect(restore.textContent).not.toContain('20首ずつ');
  expect(restore.textContent).not.toContain('1回目');
  expect(restore.querySelector('[role="meter"]')).toBeNull();
});

test('home: a multi-chunk restore names only the remaining cards of the whole range', async () => {
  const root = await renderRestorableHome(21, 20);
  const restore = root.querySelector('.hy-resume-v03')!;
  expect(restore.textContent).toContain('1〜21番・あと1首');
  expect(restore.textContent).not.toContain('セット');
  expect(restore.querySelector('[role="meter"]')).toBeNull();
});

// 発注074 工程3。**画面から消すだけでなく、版は名乗り続ける。**
// 「0件である」は、走査対象が空でも通る。**先にフッタと版番号の実在を示してから数える。**
test('074-3: フッタは版番号だけを出し、テスト公開の名乗り・できないこと・公開名義を出さない', async () => {
  const root = await renderHome();
  const footer = root.querySelector('.foot-line');
  expect(footer, 'フッタが無ければ、以下の0件は何も示さない').not.toBeNull();
  expect(footer!.textContent).toContain(appConfig.appVersion);
  for (const phrase of ['テスト公開版', '正式公開ではありません', 'この版でまだできないこと', appConfig.publisher]) {
    expect(footer!.textContent, `フッタに「${phrase}」が残っている`).not.toContain(phrase);
  }
  expect(root.querySelector('.known-limits')).toBeNull();
});

test('home: closing the install notice persists a quiet returning hint', async () => {
  const root = await renderHome();
  const heading = root.querySelector('h1')!;
  const notice = root.querySelector('.install-guide--first')!;
  expect(heading.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  await act(() => { Array.from(notice.querySelectorAll('button')).find((button) => button.textContent === '今後は表示しない')!.click(); });
  expect(window.localStorage.getItem('hyakunin:install-notice-dismissed')).toBe('true');
  expect(root.querySelector('.install-guide--first')).toBeNull();
  expect(root.querySelector('.install-guide--returning')?.textContent).toContain('ホーム画面に追加する');
});

// 「今は追加しない」は、この表示のあいだだけ閉じる。次に開いたとき（新しいセッション）はまた出す。
test('home: "今は追加しない" hides the install notice only for the session', async () => {
  const root = await renderHome();
  const notice = root.querySelector('.install-guide--first')!;
  await act(() => { Array.from(notice.querySelectorAll('button')).find((button) => button.textContent === '今は追加しない')!.click(); });
  expect(root.querySelector('.install-guide--first')).toBeNull();
  expect(window.sessionStorage.getItem('hyakunin:install-notice-session-hidden')).toBe('true');
  expect(window.localStorage.getItem('hyakunin:install-notice-dismissed')).toBeNull();
  window.sessionStorage.removeItem('hyakunin:install-notice-session-hidden');
});

// 閉じたことを覚えているのは、書き込みではなく**次のマウントでの読み出し**である。
// 同じ描画の中だけを見ると、読み出しを落としても全緑になる。
test('home: a reload after closing the install notice keeps it closed', async () => {
  const first = await renderHome();
  await act(() => { Array.from(first.querySelectorAll('.install-guide--first button')).find((button) => button.textContent === '今後は表示しない')!.click(); });
  render(null, first);
  first.remove();
  container = undefined;
  const reloaded = await renderHome();
  expect(reloaded.querySelector('.install-guide--first')).toBeNull();
  expect(reloaded.querySelector('.install-guide--returning')).not.toBeNull();
});

test('home: standalone launch does not show an install notice', async () => {
  const original = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn().mockReturnValue({ matches: true }) });
  const root = await renderHome();
  expect(root.querySelector('.install-guide')).toBeNull();
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: original });
});


test('home: missing questions leave karuta available and can be retried in place', async () => {
  const load = vi.mocked(loadJson);
  const poems = Array.from({ length: 100 }, (_, i) => ({ cardNo: i + 1 }));
  load.mockResolvedValueOnce(poems).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce([]);
  const onOpenKaruta = vi.fn();
  const root = await renderHome(onOpenKaruta);
  const karuta = root.querySelector<HTMLButtonElement>('button[aria-label="かるた練習"]')!;
  expect(karuta).toBeTruthy();
  act(() => karuta.click());
  expect(onOpenKaruta).toHaveBeenCalledWith('practice', poems, { from: 1, to: 100 });
  await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent).toBe('問題を読み込めませんでした。'));
  expect(root.querySelector<HTMLButtonElement>('.entry-start')?.disabled).toBe(true);
  const retry = [...root.querySelectorAll('button')].find(button => button.textContent === 'もう一度読み込む')!;
  const before = load.mock.calls.length;
  load.mockResolvedValueOnce([{}]).mockResolvedValueOnce([]);
  await act(async () => retry.click());
  expect(load.mock.calls.slice(before).map(([url]) => String(url))).toEqual([
    expect.stringContaining('questions.blank'), expect.stringContaining('questions.author'),
  ]);
  await vi.waitFor(() => expect(root.querySelector<HTMLButtonElement>('.entry-start')?.disabled).toBe(false));
  expect(root.querySelector('[role="alert"]')).toBeNull();
});

test('home: a poem fetch failure can be retried without fetching questions again', async () => {
  const load = vi.mocked(loadJson);
  load.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
  const root = await renderHome();
  expect(root.querySelector('[role="alert"]')?.textContent).toBe('歌のデータを読み込めませんでした。');
  const before = load.mock.calls.length;
  await act(async () => root.querySelector('button')!.click());
  expect(load.mock.calls.slice(before).map(([url]) => String(url))).toEqual([expect.stringContaining('poems')]);
  await vi.waitFor(() => expect(root.querySelector('.range-panel')).not.toBeNull());
});
