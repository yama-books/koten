// Copy to tests/screen/ AFTER applying motion. Actual Preact component test.
import { afterEach, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { ReadingLines } from '../../packages/hyakunin/src/karuta/ReadingLines.tsx';
const root = document.createElement('div');
afterEach(() => act(() => render(null, root)));
const lines = [['あ','き','か','ぜ','に'], ['た','な','び','く']];
it('keeps fixed cells, never includes unrevealed text, and preserves already rendered glyph nodes', () => {
  act(() => render(<ReadingLines lines={lines} shown={1} animate />, root));
  const cells = [...root.querySelectorAll('.karuta-reading-cell')];
  const first = root.querySelector('.karuta-reading-char');
  expect(cells).toHaveLength(9);
  expect(root.textContent).toBe('あ');
  expect(root.querySelectorAll('[aria-hidden="true"]')).toHaveLength(8);
  act(() => render(<ReadingLines lines={lines} shown={2} animate emphasize={offset => offset < 2} />, root));
  expect(root.textContent).toBe('あき');
  expect([...root.querySelectorAll('.karuta-reading-cell')]).toEqual(cells);
  expect(root.querySelector('.karuta-reading-char')).toBe(first);
  expect(root.querySelectorAll('[data-emphasized="true"]')).toHaveLength(2);
  act(() => render(<ReadingLines lines={lines} shown={2} animate settled={2} />, root));
  expect(root.querySelectorAll('.karuta-reading-char[data-settled]')).toHaveLength(2);
});
it('does not animate static comparison or revealed answers', () => {
  act(() => render(<ReadingLines lines={lines} shown={Infinity} />, root));
  expect(root.querySelectorAll('.karuta-reading-char[data-settled]')).toHaveLength(9);
  act(() => render(<ReadingLines lines={lines} shown={1} animate showAnswer />, root));
  expect(root.querySelectorAll('.karuta-reading-char[data-settled]')).toHaveLength(9);
});
