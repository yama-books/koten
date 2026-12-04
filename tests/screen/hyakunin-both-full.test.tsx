import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import { PoemMasteryContext, MiniPoemMastery } from '../../packages/hyakunin/src/karuta/poem-mastery.tsx';
import type { HistoryEntry } from '../../packages/hyakunin/src/domain/history.ts';

/* 段B（Q10）。両方満点の印は bothFull の歌にだけ出し、読み上げは「暗唱もかるたも満点」。 */
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });
const entry = (extra: Partial<HistoryEntry>): HistoryEntry => ({ poemId: 'p001', cardNo: 1, percent: 100, color: 'green', untouched: false,
  authorUnconfirmed: false, needsReview: false, conquered: true, poem: null, authorPercent: 100, memorizedPercent: 100, supportPercent: 0, ...extra });

test('両方満点の印：bothFull の歌だけに出す', () => {
  root = document.createElement('div'); document.body.append(root);
  const show = (e: HistoryEntry) => act(() => { render(<PoemMasteryContext.Provider value={new Map([['p001', e]])}><MiniPoemMastery poemId="p001" /></PoemMasteryContext.Provider>, root!); });
  show(entry({ bothFull: true }));
  expect(root.querySelector('[aria-label="暗唱もかるたも満点"]')).not.toBeNull();
  show(entry({}));
  expect(root.querySelector('[aria-label="暗唱もかるたも満点"]')).toBeNull();
});
