import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { FriendAlbum } from '../../packages/hyakunin/src/karuta/FriendAlbum.tsx';
import { RecordAlbum } from '../../packages/hyakunin/src/ui/record-view/RecordAlbum.tsx';
import { History } from '../../packages/hyakunin/src/ui/screens/History.tsx';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import type { Event } from '../../packages/shared/src/domain/event.ts';

/*
 * 記録UI v0.3 の本体結合後の画面試験。取れた札（全 100 枚・絞り込み・未確認からの詳細・フォーカス復帰）、
 * 読み込み失敗と空・機能無効の区別、学習記録の暗唱の件数。
 */
const cards = makeCards(poems as Poem[]);
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });
function mount(node: preact.ComponentChild) {
  root = document.createElement('div');
  document.body.append(root);
  act(() => { render(node, root!); });
  return root;
}

test('取れた札：全 100 枚を番号順に並べ、取れた札・再確認済みの数は渡された集合のまま', () => {
  const view = mount(<FriendAlbum cards={cards} confirmed={new Set([3, 1, 70])} retained={new Set([70, 5])} />);
  const tiles = view.querySelectorAll('.rv-deck > li');
  expect(tiles).toHaveLength(100);
  expect(tiles[0]!.getAttribute('data-record-card')).toBe('p001');
  expect(view.querySelector('.rv-metrics')!.textContent).toContain('3');
  // 再確認済みは取れた札のうちだけ数える（5 番は取れていない）。
  expect(view.querySelector('[aria-label^="第七十首、再確認済み"]')).not.toBeNull();
  expect(view.querySelector('[aria-label^="第五首、未確認"]')).not.toBeNull();
  expect(view.textContent).toContain('取れた札');
  expect(view.textContent).not.toContain('帳面');
});

test('取れた札のみ：絞り込むと取れた札だけになり、戻すと 100 枚に戻る', async () => {
  const view = mount(<FriendAlbum cards={cards} confirmed={new Set([2, 9])} retained={new Set()} />);
  const chip = Array.from(view.querySelectorAll<HTMLButtonElement>('.rv-chip')).find(b => b.textContent?.includes('取れた札のみ'))!;
  await act(() => { chip.click(); });
  expect(chip.getAttribute('aria-pressed')).toBe('true');
  expect(view.querySelectorAll('.rv-deck > li')).toHaveLength(2);
  await act(() => { chip.click(); });
  expect(view.querySelectorAll('.rv-deck > li')).toHaveLength(100);
});

test('未確認の札からも歌の詳細を開け、閉じると押した札へフォーカスが戻る', async () => {
  const view = mount(<FriendAlbum cards={cards} confirmed={new Set()} retained={new Set()} />);
  const card = view.querySelector<HTMLButtonElement>('[data-record-card="p010"] button')!;
  const element = view.querySelector('dialog')!;
  Object.defineProperty(element, 'showModal', { configurable: true, value: () => element.setAttribute('open', '') });
  Object.defineProperty(element, 'close', { configurable: true, value: () => { element.removeAttribute('open'); element.dispatchEvent(new Event('close')); } });
  await act(() => { card.click(); });
  const dialog = element.hasAttribute('open') ? element : null;
  expect(dialog).not.toBeNull();
  const close = Array.from(dialog!.querySelectorAll<HTMLButtonElement>('button')).find(b => /閉じる/.test(b.textContent ?? '') || b.getAttribute('aria-label')?.includes('閉じる'));
  expect(close).toBeTruthy();
  await act(() => { close!.click(); });
  await act(async () => { await new Promise(r => setTimeout(r, 400)); });
  expect(document.activeElement).toBe(card);
});

test('読み込み失敗・機能無効・読み込み中を区別し、失敗には読み直しを出す', async () => {
  let retried = 0;
  const view = mount(<RecordAlbum cards={cards} state={{ status: 'error' }} only={false} onOnlyChange={() => {}} onRetry={() => { retried++; }} />);
  expect(view.textContent).toContain('読み込めませんでした');
  await act(() => { view.querySelector<HTMLButtonElement>('.rv-message button')!.click(); });
  expect(retried).toBe(1);
  act(() => { render(<RecordAlbum cards={cards} state={{ status: 'notAvailable' }} only={false} onOnlyChange={() => {}} />, root!); });
  expect(view.textContent).toContain('利用できません');
  expect(view.querySelector('.rv-deck')).toBeNull();
  act(() => { render(<RecordAlbum cards={cards} state={{ status: 'loading' }} only={false} onOnlyChange={() => {}} />, root!); });
  expect(view.textContent).toContain('読み込んでいます');
});

test('記録画面：学習記録の暗唱は実際の記録から数える。かるたが無効なら切り替えを出さない', async () => {
  const event = (poemId: string, n: number): Event => ({
    eventId: `e-${poemId}-${n}`, product: 'hyakunin', poemId, questionId: `${poemId}-q${n}`, sessionId: 's', itemKey: `${poemId}:text`,
    kind: 'answer', method: 'free-input', outcome: 'correct', hintUsed: false, effectiveMethod: 'free-input', delta: 9, rung: 6,
    localDate: '2026-11-01', sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1,
  });
  const events = [event('p001', 1), event('p001', 2), event('p002', 1)];
  const port = createMemoryPort();
  for (const e of events) await port.appendEvent?.(e);
  const poemIds = Array.from({ length: 100 }, (_, i) => `p${String(i + 1).padStart(3, '0')}`);
  const summary = summarizeHistory({ events, poemIds });
  const view = mount(<History summary={summary} onHome={() => {}} port={{ ...port, listEvents: async () => events } as never} />);
  const tab = Array.from(view.querySelectorAll<HTMLButtonElement>('.rv-tabs button')).find(b => b.textContent === '学習記録')!;
  await act(async () => { tab.click(); await new Promise(r => setTimeout(r, 0)); });
  await act(async () => { await new Promise(r => setTimeout(r, 0)); });
  const metrics = view.querySelector('.rv-metrics')!.textContent!;
  expect(metrics).toContain('暗唱の記録がある歌2首');
  expect(metrics).toContain('解答記録3件');
  expect(Array.from(view.querySelectorAll('.history-panel .rv-chip')).map(b => b.textContent)).not.toContain('かるた');
});
