import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ClueCat } from '../../packages/hyakunin/src/karuta/CardClue.tsx';

let root: HTMLDivElement;
beforeEach(() => { root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); });
const button = () => root.querySelector('button')!;

test('決まり字の猫: 読まれている間だけ押せて、使ったあとは吹き出しが消える', async () => {
  const use = vi.fn();
  await act(async () => { render(<ClueCat cat={3} used={false} open={false} onUse={use} />, root); });
  expect(button().disabled).toBe(true);
  await act(async () => { render(<ClueCat cat={3} used={false} open onUse={use} />, root); });
  expect(button().getAttribute('aria-label')).toBe('決まり字を見る（1回だけ）');
  expect(button().textContent).toBe('決まり字');
  await act(async () => { button().click(); });
  expect(use).toHaveBeenCalledTimes(1);
  await act(async () => { render(<ClueCat cat={3} used open onUse={use} />, root); });
  expect(button().disabled).toBe(true);
  expect(button().textContent).toBe('');
});

test('決まり字の猫: 札を覚える時間は、1回だけ見られることを知らせる', async () => {
  const use = vi.fn();
  await act(async () => { render(<ClueCat cat={3} used={false} open memorizing onUse={use} />, root); });
  expect(button().disabled).toBe(false);
  expect(button().textContent).toBe('決まり字を1回だけ見ることができます');
  await act(async () => { render(<ClueCat cat={3} used={false} open onUse={use} />, root); });
  expect(button().textContent).toBe('決まり字');
});
