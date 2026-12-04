import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { ExitDialogV03, NavigationHeaderV03, ResumeOfferV03 } from '../../packages/hyakunin/src/ui/components/NavigationV03.tsx';
import { RouteViewportV03 } from '../../packages/hyakunin/src/ui/motion/RouteViewportV03.tsx';
import { MotionDisclosure } from '../../packages/hyakunin/src/ui/motion/MotionDisclosure.tsx';

let root: HTMLDivElement;
beforeEach(() => { root = document.createElement('div'); document.body.append(root); });
afterEach(() => { act(() => render(null, root)); root.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const click = (label: string) => act(() => [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === label)!.click());

it('navigation header has the same back and interruption positions, with one heading', () => {
  const back = vi.fn(), interrupt = vi.fn();
  act(() => render(<NavigationHeaderV03 title="暗記練習" onBack={back} onInterrupt={interrupt}/>,root));
  expect(root.querySelector('.hy-nav-v03-left button')?.textContent).toBe('戻る');
  expect(root.querySelector('h1')?.textContent).toBe('暗記練習');
  expect(root.querySelector('.hy-nav-v03-right button')?.textContent).toBe('中断');
  click('戻る'); click('中断');
  expect(back).toHaveBeenCalledOnce(); expect(interrupt).toHaveBeenCalledOnce();
});
it('interrupt offers two main actions, end requires confirmation, and a failed save stays open', async () => {
  const action = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const dismiss = vi.fn();
  act(() => render(<ExitDialogV03 request={{ kind: 'interrupt', canResume: true }} catSrc="/test/half-cat.webp" onAction={action} onDismiss={dismiss}/>,root));
  expect(root.querySelector('h2')?.textContent).toBe('中断しますか？');
  expect(root.querySelectorAll('.hy-exit-v03-actions button')).toHaveLength(2);
  expect(root.querySelector('img')?.getAttribute('src')).toBe('/test/half-cat.webp');
  expect(root.querySelector('img')?.getAttribute('alt')).toBe('');
  click('練習を終了する');
  expect(action).not.toHaveBeenCalled();
  expect(root.querySelector('h2')?.textContent).toBe('本当に終了しますか？');
  expect(root.textContent).toContain('この練習は続きから再開できなくなります。');
  expect(root.textContent).not.toContain('保存済みの学習記録は残ります。');
  await act(async () => { click('練習を終了する'); });
  expect(root.querySelector('[role="alert"]')).not.toBeNull();
  expect(dismiss).not.toHaveBeenCalled();
  await act(async () => { click('練習を終了する'); });
  expect(action.mock.calls).toEqual([['end'],['end']]);
  expect(dismiss).toHaveBeenCalledWith('done');
});
it('replacement shows the same cat, but cancel performs no action', async () => {
  const action = vi.fn(), dismiss = vi.fn();
  act(() => render(<ExitDialogV03 request={{ kind: 'replace', canResume: true }} catSrc="/test/half-cat.webp" onAction={action} onDismiss={dismiss}/>,root));
  expect(root.querySelector('h2')?.textContent).toBe('新しく始めますか？');
  expect(root.textContent).toContain('前の練習は続きから再開できなくなります。');
  expect(root.querySelectorAll('.hy-exit-v03-actions button')).toHaveLength(2);
  // 取り消しは閉じる動きを待ってから伝える（動きのない環境では即時）。
  await act(async () => { root.querySelector<HTMLButtonElement>('[aria-label="閉じる"]')!.click(); await Promise.resolve(); });
  expect(dismiss).toHaveBeenCalledWith('cancel'); expect(action).not.toHaveBeenCalled();
});
it('unsupported resume is not offered and the compact offer has only one action', () => {
  act(() => render(<ExitDialogV03 request={{ kind: 'interrupt', canResume: false }} onAction={vi.fn()} onDismiss={vi.fn()}/>,root));
  expect(root.textContent).not.toContain('中断して後で続ける');
  click('練習を終了する');
  expect(root.querySelector('h2')?.textContent).toBe('本当に終了しますか？');
  expect(root.querySelector('dialog')?.hasAttribute('aria-describedby')).toBe(false);
  expect(root.textContent).not.toContain('この練習は続きから再開できなくなります。');
  act(() => render(<ResumeOfferV03 mode="暗記練習" detail="残り12首" onResume={vi.fn()}/>,root));
  expect(root.textContent).toContain('中断した練習があります');
  expect(root.querySelectorAll('button')).toHaveLength(1);
});
it('route content is a single animated region, reverses direction, and ignores ordinary rerenders', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const calls: { el: HTMLElement; frames: Keyframe[]; duration: number }[] = [];
  const original = HTMLElement.prototype.animate;
  HTMLElement.prototype.animate = function(frames, options) {
    calls.push({ el: this, frames: frames as Keyframe[], duration: Number((options as KeyframeAnimationOptions).duration) });
    return { cancel() {}, finished: new Promise(() => {}) } as Animation;
  };
  try {
    const draw = (routeKey: string, direction: 'forward' | 'back' | 'peer', value = 0, timed = false) =>
      act(() => render(<RouteViewportV03 routeKey={routeKey} direction={direction} timed={timed}><div>{value}</div><div>second panel</div></RouteViewportV03>,root));
    draw('home','forward');
    expect(calls).toHaveLength(0);
    draw('menu','forward');
    expect(calls[0].el.className).toBe('hy-route-v03-content');
    expect(calls[0].frames[0].transform).toBe('translateX(24px)');
    expect(calls[0].frames[0].opacity).toBe(0);
    expect(calls[0].duration).toBe(520);
    draw('menu','forward',1);
    expect(calls).toHaveLength(1);
    draw('home','back');
    expect(calls[1].frames[0].transform).toBe('translateX(-24px)');
    expect(calls[1].duration).toBe(600);
    draw('game','forward',0,true);
    expect(calls).toHaveLength(2);
  } finally { HTMLElement.prototype.animate = original; }
});
it('lazy preview retains its visible content until the real collapse finishes', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const draw = (open: boolean) => act(() => render(<MotionDisclosure open={open} id="preview" triggerId="trigger" lazy unmountOnClose><p id="body">本文</p></MotionDisclosure>,root));
  draw(true);
  const panel = root.querySelector<HTMLElement>('#preview')!;
  let finish!: () => void;
  const finished = new Promise<void>(resolve => { finish = resolve; });
  Object.defineProperty(panel, 'getAnimations', { configurable:true, value: () => [{ transitionProperty: 'grid-template-rows', finished }] });
  draw(false);
  expect(panel.querySelector('#body')).not.toBeNull();
  expect(panel.hasAttribute('inert')).toBe(true);
  await act(async () => { finish(); await finished; });
  expect(panel.querySelector('#body')).toBeNull();
});
it('karuta quick end skips the second confirmation', async () => {
  const action = vi.fn().mockResolvedValue(undefined), dismiss = vi.fn();
  act(() => render(<ExitDialogV03 request={{ kind: 'interrupt', canResume: false, quickEnd: true }} onAction={action} onDismiss={dismiss}/>,root));
  // 再開できない回は、最初の画面から「本当に終了しますか？」と注記を出し、押せばそのまま終える。
  expect(root.querySelector('h2')?.textContent).toBe('本当に終了しますか？');
  expect(root.textContent).toContain('この練習は途中から再開できません。');
  await act(async () => { click('練習を終了する'); });
  expect(action.mock.calls).toEqual([['end']]);
  expect(dismiss).toHaveBeenCalledWith('done');
});
