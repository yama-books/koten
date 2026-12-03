import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { KimarijiGuide } from '../../packages/hyakunin/src/karuta/CardReview.tsx';

vi.mock('../../packages/hyakunin/src/karuta/cards.ts', () => ({
  imageCardsEnabled: true,
  cardImage: (card: { poem: { cardNo: number } }) => '/test/card-' + card.poem.cardNo + '.jpg',
}));
const cards = makeCards(poems as Poem[]);
let root: HTMLDivElement;
let dialog: HTMLDialogElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  act(() => render(<KimarijiGuide cards={cards} images={true} />, root));
  dialog = root.querySelector('dialog')!;
  Object.defineProperty(dialog, 'showModal', { configurable: true, value: () => dialog.setAttribute('open', '') });
  Object.defineProperty(dialog, 'close', { configurable: true, value: () => {
    dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close'));
  } });
  act(() => root.querySelector<HTMLButtonElement>('.karuta-guide-button')!.click());
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.restoreAllMocks();
});

function checkPoem(no: number, prefix: string) {
  const card = cards.find(item => item.poem.cardNo === no)!;
  expect(dialog.querySelector('.friend-kimariji-note dd')?.textContent).toBe(prefix);
  const lines = [...dialog.querySelectorAll('.friend-poem-upper > span, .friend-poem-lower > span')].map(line => {
    const copy = line.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('rt').forEach(rt => rt.remove());
    return copy.textContent;
  });
  expect(lines).toEqual(card.poem.ku);
  expect(dialog.querySelector('figcaption')?.textContent).toBe(card.poem.author.canonical);
  expect(dialog.querySelector('.friend-rivals-toggle')).toBeNull();
  expect(dialog.querySelector('.friend-no-rivals')).toBeNull();
  expect(root.querySelectorAll('dialog')).toHaveLength(1);
}
const back = () => dialog.querySelector<HTMLButtonElement>('.karuta-review-dialog-header button')!;
const example = (no: number) => [...dialog.querySelectorAll<HTMLButtonElement>('.karuta-guide-example')]
  .find(button => button.textContent?.includes(no + '番'))!;

describe('kimariji guide uses the shared canonical detail', () => {
  it('shows only the poem and kimariji for both one-character examples, with the written kanji ruby', () => {
    act(() => dialog.querySelector<HTMLButtonElement>('.karuta-guide-hero')!.click());
    checkPoem(18, 'す');
    expect(dialog.querySelector('.friend-guide-comparison')).toBeNull();
    act(() => back().click());
    act(() => example(22).click());
    checkPoem(22, 'ふ');
    expect(dialog.querySelector('.friend-poem-upper ruby rt mark')?.textContent).toBe('ふ');
    expect(dialog.querySelector('.friend-guide-comparison')).toBeNull();
  });
  it('shows the other two-character teaching example without claiming it is the entire group', () => {
    const body = dialog.querySelector<HTMLElement>('.karuta-guide-body')!;
    const button = example(3);
    body.scrollTop = 64;
    act(() => button.click());
    checkPoem(3, 'あし');
    expect(dialog.querySelector('.friend-guide-comparison-label')?.textContent).toBe('比較例');
    expect(dialog.querySelectorAll('.friend-guide-comparison li')).toHaveLength(1);
    expect(dialog.querySelector('.friend-guide-comparison strong')?.textContent).toBe('あけ');
    expect(dialog.querySelector('.friend-guide-comparison img')?.getAttribute('src')).toBe('/test/card-52.jpg');
    expect(body.scrollTop).toBe(0);
    expect(document.activeElement).toBe(back());
    act(() => back().click());
    expect(body.scrollTop).toBe(64);
    expect(document.activeElement).toBe(button);
    act(() => example(52).click());
    checkPoem(52, 'あけ');
    expect(dialog.querySelectorAll('.friend-guide-comparison li')).toHaveLength(1);
    expect(dialog.querySelector('.friend-guide-comparison strong')?.textContent).toBe('あし');
    expect(dialog.querySelector('.friend-guide-comparison img')?.getAttribute('src')).toBe('/test/card-3.jpg');
    act(() => back().click());
    expect(dialog.querySelector('.friend-poem-layout')).toBeNull();
    expect(dialog.open).toBe(true);
  });
});
