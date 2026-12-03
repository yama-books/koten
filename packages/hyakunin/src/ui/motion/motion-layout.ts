import { motionAllowed } from '../list-motion.ts';

export const MOTION_EASE = 'cubic-bezier(.22,.85,.26,1)';
const DEAL_MAX_MS = 440;
const ROUTE_FADE_MS = 280;
export function dealTimings(count: number, remainingMs: number): { duration: number; delay: number }[] {
  if (!Number.isInteger(count) || count < 1 || !Number.isFinite(remainingMs) || remainingMs < 100) return [];
  const available = Math.max(0, Math.floor(remainingMs) - 32);
  const duration = Math.min(DEAL_MAX_MS, Math.floor(available * (count === 1 ? 1 : .78)));
  const step = count === 1 ? 0 : Math.min(55, Math.max(0, Math.floor((available - duration) / (count - 1))));
  return Array.from({length:count}, (_,index)=>({duration,delay:index*step}));
}

/** Return a cancellation function. No game state or timers are changed. */
export function animateDeal(board: HTMLElement | null, deadline: number | null): () => void {
  if (!board || deadline === null || document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};
  const slots = Array.from(board.querySelectorAll<HTMLElement>(':scope > .karuta-slot'));
  const box = board.getBoundingClientRect();
  const rects = slots.map(slot => slot.getBoundingClientRect());
  const timing = dealTimings(slots.length, deadline - performance.now());
  if (!slots.length || timing.length !== slots.length) return () => {};
  const geometry = box.width > 0 && box.height > 0 && rects.every(rect => rect.width > 0 && rect.height > 0);
  const animations: Animation[] = [];
  let fallback = false;
  const offset = (i: number) => ({
    x: geometry ? box.left + box.width / 2 - rects[i].left - rects[i].width / 2 : 0,
    y: geometry ? box.top + box.height / 2 - rects[i].top - rects[i].height / 2 : -18,
  });
  try {
    if (!motionAllowed(board) || !geometry) throw new Error('Use CSS dealing fallback');
    for (const [i, slot] of slots.entries()) {
      const { x, y } = offset(i);
      const animation = slot.animate([
        { opacity: 0, transform: `translate(${x}px, ${y}px) scale(.82)` },
        { opacity: 1, transform: 'none' },
      ], { ...timing[i], easing: MOTION_EASE, fill: 'backwards' });
      void animation.finished.catch(() => {});
      animations.push(animation);
    }
  } catch {
    animations.forEach(animation => animation.cancel());
    fallback = true;
    for (const [i, slot] of slots.entries()) {
      const { x, y } = offset(i);
      slot.style.setProperty('--karuta-deal-x', x + 'px');
      slot.style.setProperty('--karuta-deal-y', y + 'px');
      slot.style.setProperty('--karuta-deal-duration', timing[i].duration + 'ms');
      slot.style.setProperty('--karuta-deal-delay', timing[i].delay + 'ms');
    }
    board.dataset.dealMotion = 'css';
  }
  // On viewport change, tab switch, motion preference change, finish visually
  // at the final layout instead of moving already-positioned cards again.
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const cancel = () => {
    animations.forEach(animation => animation.cancel());
    if (fallback) {
      delete board.dataset.dealMotion;
      for (const slot of slots) for (const key of ['x', 'y', 'duration', 'delay']) slot.style.removeProperty('--karuta-deal-' + key);
    }
  };
  window.addEventListener('resize', cancel);
  document.addEventListener('visibilitychange', cancel);
  media?.addEventListener?.('change', cancel);
  return () => {
    cancel();
    window.removeEventListener('resize', cancel);
    document.removeEventListener('visibilitychange', cancel);
    media?.removeEventListener?.('change', cancel);
  };
}

/** A light opacity change on one safe panel keeps the new route steady. */
export function animateRoute(panel: HTMLElement): () => void {
  if (!motionAllowed(panel) || document.hidden) return () => {};
  const animation = panel.animate([{ opacity: .9 }, { opacity: 1 }], {
    duration: ROUTE_FADE_MS, easing: 'ease-in-out',
  });
  void animation.finished.catch(() => {});
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cancel = () => animation.cancel();
  media.addEventListener?.('change', cancel);
  document.addEventListener('visibilitychange', cancel);
  return () => {
    cancel();
    media.removeEventListener?.('change', cancel);
    document.removeEventListener('visibilitychange', cancel);
  };
}
