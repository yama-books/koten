import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { motionAllowed } from '../list-motion.ts';
import { holdPagePosition } from './page-position.ts';

/** Preserve real details/summary and existing selectors, but keep details open
 * while its content is shrinking. Preserve its visible trigger; no state or data reset. */
export function MotionDetails({ summary, children, class: className, summaryHint, resultEnter, onOpen }: {
  summary: ComponentChildren; children: ComponentChildren; class?: string;
  summaryHint?: string; resultEnter?: boolean; onOpen?: (details: HTMLDetailsElement) => void;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const active = useRef<Animation>();
  const desired = useRef(false);
  const held = useRef<ReturnType<typeof holdPagePosition>>();
  const settle = useRef<() => void>();
  useLayoutEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const finish = () => settle.current?.();
    media?.addEventListener?.('change', finish);
    window.addEventListener('resize', finish);
    document.addEventListener('visibilitychange', finish);
    return () => {
      held.current?.cancel();
      active.current?.cancel();
      settle.current = undefined;
      media?.removeEventListener?.('change', finish);
      window.removeEventListener('resize', finish);
      document.removeEventListener('visibilitychange', finish);
    };
  }, []);
  function toggle() {
    const el = details.current, panel = body.current;
    if (!el || !panel) return;
    held.current?.cancel();
    const hold = holdPagePosition(trigger.current);
    held.current = hold;
    const next = active.current ? !desired.current : !el.open;
    desired.current = next;
    const wasOpen = el.open;
    const from = wasOpen ? panel.getBoundingClientRect().height : 0;
    const current = active.current;
    active.current = undefined;
    current?.cancel();
    if (!next && panel.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
    panel.inert = !next;
    if (next) panel.removeAttribute('aria-hidden'); else panel.setAttribute('aria-hidden', 'true');
    if (next) el.open = true;
    el.dataset.expanded = String(next);
    if (!motionAllowed(panel) || document.hidden) {
      delete el.dataset.animating;
      el.open = next;
      settle.current = undefined;
      if (next && !wasOpen) onOpen?.(el);
      hold.finish();
      return;
    }
    const to = next ? panel.getBoundingClientRect().height : 0;
    el.dataset.animating = '';
    let animation: Animation;
    try {
      animation = panel.animate([{ height: from + 'px' }, { height: to + 'px' }],
        { duration: next ? 260 : 240, easing: 'cubic-bezier(.2,0,0,1)', fill: 'both' });
    } catch {
      delete el.dataset.animating;
      el.open = next;
      settle.current = undefined;
      if (next && !wasOpen) onOpen?.(el);
      hold.finish();
      return;
    }
    active.current = animation;
    const finish = () => {
      if (active.current !== animation) return;
      active.current = undefined;
      settle.current = undefined;
      el.open = next;
      delete el.dataset.animating;
      animation.cancel();
      hold.finish();
    };
    settle.current = finish;
    void animation.finished.then(finish, finish);
    if (next && !wasOpen) onOpen?.(el);
    hold.restore();
  }
  return <details class={className} ref={details} data-hy-native-fold data-result-enter={resultEnter ? '' : undefined}>
    <summary ref={trigger} data-hint={summaryHint} onClick={event => { event.preventDefault(); toggle(); }}>{summary}</summary>
    <div ref={body} class="hy-native-fold-body"><div class="hy-native-fold-content">{children}</div></div>
  </details>;
}
