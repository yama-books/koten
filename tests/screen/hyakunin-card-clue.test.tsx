import { expect, test } from 'vitest';
import { render } from 'preact';
import { CardClue } from '../../packages/hyakunin/src/karuta/CardClue.tsx';

test('札の決まり字: 5文字以上だけ字間を詰め、読み上げには重ねて出さない', () => {
  const root = document.createElement('div');
  render(<><CardClue text="こころに" /><CardClue text="わたのはらや" /></>, root);
  const clues = [...root.querySelectorAll<HTMLElement>('.karuta-card-clue')];
  expect(clues.map((clue) => clue.textContent)).toEqual(['こころに', 'わたのはらや']);
  expect(clues.map((clue) => clue.hasAttribute('data-long'))).toEqual([false, true]);
  expect(clues.every((clue) => clue.getAttribute('aria-hidden') === 'true')).toBe(true);
});
