import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { holdPagePosition } from './page-position.ts';

/** Same fold for all controlled disclosures. Only opened panels mount children.
 * The owner controls open state; no navigation or form reset on collapse. */
export function MotionDisclosure({ open, id, triggerId, children, lazy = false, unmountOnClose = false, onClosed }: {
  open: boolean; id: string; triggerId: string; children: ComponentChildren;
  lazy?: boolean; unmountOnClose?: boolean; onClosed?: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const visited = useRef(open || !lazy);
  if (open) visited.current = true;
  const [retained, setRetained] = useState(open);
  const prior = useRef(open);
  const pending = useRef<ReturnType<typeof holdPagePosition>>();
  useLayoutEffect(() => {
    const trigger = document.getElementById(triggerId);
    const capture = () => { pending.current?.cancel(); pending.current = holdPagePosition(trigger); };
    trigger?.addEventListener('click', capture, true);
    return () => { trigger?.removeEventListener('click', capture, true); pending.current?.cancel(); };
  }, [triggerId]);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useLayoutEffect(() => {
    if (open) setRetained(true);
    const wasOpen = prior.current;
    prior.current = open;
    if (!open && panel.current?.contains(document.activeElement)) {
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    }
    if (open === wasOpen) return;
    const hold = pending.current;
    pending.current = undefined;
    const complete = () => {
      const afterLayout = !open && wasOpen && Boolean(closed.current);
      if (!open && wasOpen) {
        if (unmountOnClose) setRetained(false);
        closed.current?.();
      }
      hold?.finish(afterLayout);
    };
    if (!hold && (open || (!closed.current && !unmountOnClose))) return;
    hold?.restore();
    const el = panel.current;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!el || media?.matches || document.hidden) {
      complete();
      return;
    }
    // Flush the committed grid change so its CSS transition can be observed.
    // No independent clock: if there is no actual transition, settle now.
    void getComputedStyle(el).gridTemplateRows;
    const folds = (el.getAnimations?.() ?? []).filter(animation =>
      'transitionProperty' in animation && animation.transitionProperty === 'grid-template-rows');
    // WebKit can expose a CSS transition one frame later. Keep the body
    // mounted until actual geometry settles when the animation list is empty.
    const closingStillVisible = !open && el.getBoundingClientRect().height > 1;
    if (!folds.length && !closingStillVisible) { complete(); return; }
    let watchdog: Animation | undefined;
    let done = false;
    const cleanup = () => {
      watchdog?.cancel();
      el.removeEventListener('transitionend', onTransitionEnd);
      media?.removeEventListener?.('change', finish);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    const finish = () => {
      if (done) return;
      done = true;
      cleanup();
      complete();
    };
    const onVisibility = () => { if (document.hidden) finish(); };
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === el && event.propertyName === 'grid-template-rows') finish();
    };
    media?.addEventListener?.('change', finish);
    document.addEventListener('visibilitychange', onVisibility);
    if (folds.length) void Promise.allSettled(folds.map(animation => animation.finished)).then(results => {
      if (results.every(result => result.status === 'fulfilled') || (!open && el.getBoundingClientRect().height <= 1)) finish();
    });
    {
      el.addEventListener('transitionend', onTransitionEnd);
      // A canceled transition may still have visible geometry (rapid reversal).
      // The next effect owns reversal; never remove children on cancel alone.
      // Safety only: a missing CSS event may not leave an inert panel mounted
      // indefinitely. 320ms is beyond the 240ms close token.
      // Uses an empty WAAPI animation as the clock (no UI timers; see no-pressure).
      try { watchdog = el.animate?.([], { duration: 320 }); } catch { watchdog = undefined; }
      void watchdog?.finished.then(finish, () => {});
    }
    return () => { done = true; cleanup(); hold?.cancel(); };
  }, [open, triggerId, unmountOnClose]);
  return <div ref={panel} id={id} class="hy-motion-fold" data-open={String(open)}
    aria-hidden={open ? undefined : true} inert={!open}>
    <div class="hy-motion-fold-inner">{(unmountOnClose ? open || retained : visited.current) && children}</div>
  </div>;
}
