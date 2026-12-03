import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { useRef } from 'preact/hooks';
import { useRouteArrival, type RouteDirection } from '../../packages/hyakunin/src/ui/motion/route-arrival.ts';
import { animateRoute } from '../../packages/hyakunin/src/ui/motion/motion-layout.ts';
import { motionAllowed } from '../../packages/hyakunin/src/ui/list-motion.ts';

vi.mock('../../packages/hyakunin/src/ui/motion/motion-layout.ts', () => ({ animateRoute: vi.fn() }));
vi.mock('../../packages/hyakunin/src/ui/list-motion.ts', () => ({ motionAllowed: vi.fn() }));
let root: HTMLDivElement;
const animate = vi.mocked(animateRoute);
const allowed = vi.mocked(motionAllowed);
const cancel = vi.fn();
beforeEach(() => {
  root = document.createElement('div'); document.body.append(root);
  animate.mockReset(); animate.mockReturnValue(cancel);
  allowed.mockReset(); allowed.mockReturnValue(true);
  cancel.mockClear();
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100, toJSON: () => ({}) }
  );
});
afterEach(() => { act(() => render(null, root)); root.remove(); vi.restoreAllMocks(); });
function Fixture({ route, direction, value }: { route: string | null; direction: RouteDirection | null; value: number }) {
  const panel = useRef<HTMLElement>(null);
  useRouteArrival(panel, route, direction, ':scope > *');
  return <section ref={panel}>
    <div id="fixed" style={{ position: 'fixed' }}>fixed</div>
    <div id="overlay"><dialog>detail</dialog></div>
    <div id="timed" class="karuta-game">board</div>
    <div id="existing" data-hy-motion-enter>existing</div>
    <div id="safe"><button>{value}</button></div>
    <div id="also-safe"><button>second panel</button></div>
  </section>;
}
function draw(route: string | null, direction: RouteDirection | null, value = 0) {
  act(() => render(<Fixture route={route} direction={direction} value={value} />, root));
}
it('animates the first eligible panel once in each direction, and never remounts or animates the exclusions', () => {
  draw('home', null);
  expect(animate).not.toHaveBeenCalled();
  const safe = root.querySelector('#safe');
  draw('chapters', 'forward');
  expect(animate).toHaveBeenCalledTimes(1);
  expect(animate).toHaveBeenLastCalledWith(safe);
  draw('chapters', 'back', 1);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(cancel).not.toHaveBeenCalled();
  draw('album', 'forward');
  expect(animate).toHaveBeenCalledTimes(2);
  expect(cancel).toHaveBeenCalledTimes(1);
  draw('chapters', 'back');
  expect(animate).toHaveBeenCalledTimes(3);
  expect(animate).toHaveBeenLastCalledWith(safe);
  expect(root.querySelector('#safe')).toBe(safe);
  draw(null, null);
  expect(animate).toHaveBeenCalledTimes(3);
});
it('honors motionAllowed, and cancels on another interaction without blocking the route', () => {
  allowed.mockReturnValue(false);
  draw('chapters', 'forward');
  expect(animate).not.toHaveBeenCalled();
  allowed.mockReturnValue(true);
  draw('album', 'forward');
  expect(animate).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event('scroll'));
  expect(cancel).toHaveBeenCalledTimes(1);
  draw('album', 'forward', 3);
  expect(animate).toHaveBeenCalledTimes(1);
});
