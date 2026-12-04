import { useLayoutEffect, useRef } from 'preact/hooks';
import { animateRoute } from './motion-layout.ts';
import { motionAllowed } from '../list-motion.ts';
import { restorePagePosition, type PagePosition } from './page-position.ts';
import { routePendingAbove } from './RouteViewportV03.tsx';

export type RouteDirection = 'forward' | 'back';
const UNSAFE = 'dialog, .poem-overlay, .interrupt-layer, .karuta-countdown, .karuta-game, .friend-learning, [role="dialog"], [data-result-enter], [data-history-glide], [data-history-draw], [data-hy-motion-enter], .tomofuda-summary[data-clear]';

/** Use the actual committed route identity; do not remount screens or wait.
 * Existing timed boards, fixed overlays and dedicated entrances are excluded.
 * Ref direction is sampled for the route change only, not for data rerenders. */
export function useRouteArrival(
  root: { readonly current: HTMLElement | null },
  route: string | null,
  direction: RouteDirection | null,
  selector: string,
  backOnReentry?: string,
  returnPosition?: PagePosition | null,
) {
  const directionRef = useRef(direction);
  directionRef.current = direction;
  const returnRef = useRef(returnPosition);
  returnRef.current = returnPosition;
  const last = useRef<string | null>(null);
  const visited = useRef(false);
  useLayoutEffect(() => {
    if (last.current === route) return;
    last.current = route;
    if (route === null) return;
    const back = visited.current && route === backOnReentry;
    visited.current = true;
    const actual = back ? 'back' : directionRef.current;
    const el = root.current;
    // A migrated route viewport owns movement and return-position restoration.
    // The app-wide viewport moves the page when the app route changes; inner routes (viewer, menus)
    // still arrive on their own. Never both in one commit.
    if (el && routePendingAbove(el)) { if (actual === 'back' && returnRef.current) restorePagePosition(returnRef.current); return; }
    if (el?.closest('.hy-route-v03 .hy-route-v03')) return;
    if (el && actual === 'back' && returnRef.current) {
      restorePagePosition(returnRef.current);
      return; // a returning screen must not visibly drift during its arrival
    }
    if (!actual || !motionAllowed(el) || document.hidden) return;
    const target = [...el.querySelectorAll<HTMLElement>(selector)].find(item => {
      if (item.matches(UNSAFE) || item.querySelector(UNSAFE)) return false;
      const rect = item.getBoundingClientRect();
      const style = getComputedStyle(item);
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight &&
        style.position !== 'fixed' && style.position !== 'sticky' &&
        (!style.transform || style.transform === 'none') &&
        (!style.animationName || style.animationName === 'none') &&
        (item.getAnimations?.().length ?? 0) === 0;
    });
    if (!target) return;
    let cancel: () => void;
    try {
      cancel = animateRoute(target);
    } catch {
      return; // optional presentation must not break navigation
    }
    el.addEventListener('pointerdown', cancel, true);
    el.addEventListener('keydown', cancel, true);
    window.addEventListener('resize', cancel);
    window.addEventListener('scroll', cancel, { passive: true });
    return () => {
      cancel();
      el.removeEventListener('pointerdown', cancel, true);
      el.removeEventListener('keydown', cancel, true);
      window.removeEventListener('resize', cancel);
      window.removeEventListener('scroll', cancel);
    };
  }, [root, route, selector, backOnReentry]);
}
