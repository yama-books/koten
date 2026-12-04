import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { History } from '../../packages/hyakunin/src/ui/screens/History.tsx';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import type { Event } from '../../packages/shared/src/domain/event.ts';

/* 記録画面の要確認（統合判定へ接続後）。並びは判定側のまま、初句、空の文言、基準、歌の詳細を開く。 */
const all = poems as Poem[];
const poemIds = all.map(poem => poem.poemId);
let n = 0;
const answer = (poemId: string, localDate: string, outcome: Event['outcome']): Event => ({
  eventId: `e${++n}`, product: 'hyakunin', poemId, sessionId: `s${n}`, itemKey: `${poemId}:text`, kind: 'answer', method: 'free-input', outcome,
  hintUsed: false, effectiveMethod: 'free-input', delta: 0, localDate, sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1,
});
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });
async function openReview(events: Event[]) {
  root = document.createElement('div'); document.body.append(root);
  const summary = summarizeHistory({ events, poemIds, poems: all });
  const port = { listEvents: async () => events } as never;
  act(() => { render(<History summary={summary} onHome={() => {}} port={port} poems={all} />, root!); });
  const tab = Array.from(root.querySelectorAll<HTMLButtonElement>('.rv-tabs button')).find(b => b.textContent === '要確認')!;
  await act(async () => { tab.click(); });
  for (let i = 0; i < 200 && !root.querySelector('.rv-review, .rv-message:not(:empty)')?.textContent?.match(/要確認 |ありません|読み込めません/); i++) {
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  }
  return root;
}

test('要確認：誤答の歌を判定側の並び（最後に誤った日の新しい順）のまま出し、初句を見出しにする', async () => {
  const view = await openReview([answer('p012', '2026-11-01', 'incorrect'), answer('p045', '2026-11-20', 'incorrect'), answer('p003', '2026-11-20', 'correct')]);
  const rows = Array.from(view.querySelectorAll('.rv-review-row'));
  expect(rows.map(row => row.querySelector('.rv-no')!.textContent)).toEqual(['45番', '12番']);
  expect(rows[0]!.querySelector('strong')!.textContent).toBe(all[44]!.ku[0]);
  expect(rows[0]!.textContent).toContain('前回まちがえた（本文）');
  expect(view.textContent?.split('まちがえた歌・わからなかった歌と、日を空けて確かめる時期の歌です。')).toHaveLength(2);
});

test('要確認：理由が無ければ「要確認の歌はありません」、記録が無ければ「まだ学習記録がありません」', async () => {
  expect((await openReview([answer('p003', '2026-11-20', 'correct')])).textContent).toContain('要確認の歌はありません');
  act(() => { render(null, root!); }); root!.remove(); root = undefined;
  expect((await openReview([])).textContent).toContain('まだ学習記録がありません');
});

test('要確認：行を押すと既存の歌の詳細が開く', async () => {
  const view = await openReview([answer('p045', '2026-11-20', 'incorrect')]);
  await act(async () => { view.querySelector<HTMLButtonElement>('.rv-review-row')!.click(); });
  expect(view.querySelector('.poem-overlay')).not.toBeNull();
  expect(view.querySelector('#poem-overlay-title')!.textContent).toContain('45番');
});

test('要確認：かるたが無効なら絞り込みに「かるた」を出さない', async () => {
  const view = await openReview([answer('p045', '2026-11-20', 'incorrect')]);
  expect(Array.from(view.querySelectorAll('.rv-review .rv-chip')).map(chip => chip.textContent)).toEqual(['すべて 1', '暗唱 1']);
});
