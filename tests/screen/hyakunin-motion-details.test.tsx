import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { MotionDetails } from '../../packages/hyakunin/src/ui/motion/MotionDetails.tsx';
import { motionAllowed } from '../../packages/hyakunin/src/ui/list-motion.ts';

vi.mock('../../packages/hyakunin/src/ui/list-motion.ts', () => ({ motionAllowed: vi.fn() }));
const allowed = vi.mocked(motionAllowed);
let root: HTMLDivElement;
let animations: { finish: () => void; cancel: ReturnType<typeof vi.fn> }[];
let animateDescriptor: PropertyDescriptor | undefined;
beforeEach(() => {
  root = document.createElement('div'); document.body.append(root);
  animations = [];
  allowed.mockReset(); allowed.mockReturnValue(true);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100, toJSON: () => ({})
  });
  animateDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: vi.fn(() => {
    let finish!: () => void;
    const finished = new Promise<void>(resolve => { finish = resolve; });
    const cancel = vi.fn(finish);
    animations.push({ finish, cancel });
    return { finished, cancel };
  }) });
});
afterEach(() => {
  act(() => render(null, root)); root.remove(); vi.restoreAllMocks();
  if (animateDescriptor) Object.defineProperty(HTMLElement.prototype, 'animate', animateDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});
function mount(onOpen = vi.fn()) {
  act(() => render(<MotionDetails summary="設定" onOpen={onOpen}><input aria-label="値" value="保持" /></MotionDetails>, root));
  return { details: root.querySelector('details')!, summary: root.querySelector('summary')!,
    input: root.querySelector('input')!, panel: root.querySelector('.hy-native-fold-body')!, onOpen };
}
async function finish(index: number) {
  await act(async () => { animations[index].finish(); await Promise.resolve(); });
}
it('keeps the native details open during collapse; then closes without replacing its contents', async () => {
  const { details, summary, input, panel, onOpen } = mount();
  act(() => summary.click());
  expect(details.open).toBe(true);
  await finish(0);
  expect(onOpen).toHaveBeenCalledTimes(1);
  act(() => summary.click());
  expect(details.open).toBe(true);
  expect(panel.getAttribute('aria-hidden')).toBe('true');
  await finish(1);
  expect(details.open).toBe(false);
  act(() => summary.click());
  expect(root.querySelector('input')).toBe(input);
  expect(input.value).toBe('保持');
});
it('reverses during closing, ignoring the old animation completion', async () => {
  const { details, summary, panel } = mount();
  act(() => summary.click()); await finish(0);
  act(() => summary.click());
  act(() => summary.click());
  await finish(1); await finish(2);
  expect(details.open).toBe(true);
  expect(panel.hasAttribute('aria-hidden')).toBe(false);
});
it('settles immediately without motion', () => {
  allowed.mockReturnValue(false);
  const { details, summary } = mount();
  act(() => summary.click()); expect(details.open).toBe(true);
  act(() => summary.click()); expect(details.open).toBe(false);
  expect(animations).toHaveLength(0);
});
