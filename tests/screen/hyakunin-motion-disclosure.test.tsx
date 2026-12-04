import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { MotionDisclosure } from '../../packages/hyakunin/src/ui/motion/MotionDisclosure.tsx';
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { act(() => render(null, root!)); root.remove(); root = undefined; } });
it('keeps list identity across closure and exposes only the open controls', () => {
  root = document.createElement('div'); document.body.append(root);
  const draw = (open: boolean) => act(() => render(<>
    <button id="test-trigger" aria-controls="test-fold" aria-expanded={open}>開閉</button>
    <MotionDisclosure id="test-fold" triggerId="test-trigger" open={open}>
      <div data-hy-motion-list><button id="test-item">歌本文</button></div>
    </MotionDisclosure>
  </>, root!));
  draw(false);
  const panel = root.querySelector('#test-fold')!;
  const item = root.querySelector<HTMLButtonElement>('#test-item')!;
  expect(panel.hasAttribute('inert')).toBe(true);
  expect(panel.getAttribute('aria-hidden')).toBe('true');
  draw(true);
  expect(panel.hasAttribute('inert')).toBe(false);
  expect(panel.hasAttribute('aria-hidden')).toBe(false);
  item.focus();
  draw(false);
  expect(root.querySelector('#test-item')).toBe(item);
  expect(panel.hasAttribute('inert')).toBe(true);
  expect(panel.getAttribute('aria-hidden')).toBe('true');
  expect(document.activeElement?.id).toBe('test-trigger');
  draw(true);
  expect(root.querySelector('#test-item')).toBe(item);
});

it('waits for the real grid transition and ignores the stale completion after reopening', async () => {
  root = document.createElement('div'); document.body.append(root);
  const closed = vi.fn();
  const media = vi.stubGlobal('matchMedia', () => ({ matches:false, addEventListener:()=>{}, removeEventListener:()=>{} }));
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const draw = (open:boolean) => act(() => render(<MotionDisclosure id="fold" triggerId="trigger" open={open} onClosed={closed}><input value="keep" /></MotionDisclosure>,root!));
  try {
    draw(true);
    const panel = root.querySelector<HTMLElement>('#fold')!;
    let finish!:()=>void;
    const transition = new Promise<void>(resolve => { finish=resolve; });
    Object.defineProperty(panel,'getAnimations',{configurable:true,value:()=>[{transitionProperty:'grid-template-rows',finished:transition}]});
    draw(false);
    expect(closed).not.toHaveBeenCalled();
    expect(panel.hasAttribute('inert')).toBe(true);
    draw(true);
    await act(async()=>{finish();await Promise.resolve();});
    expect(closed).not.toHaveBeenCalled();
    expect(panel.hasAttribute('inert')).toBe(false);
    Object.defineProperty(panel,'getAnimations',{configurable:true,value:()=>[]});
    draw(false);
    expect(closed).toHaveBeenCalledTimes(1);
  } finally {hidden.mockRestore();vi.unstubAllGlobals();void media;}
});
