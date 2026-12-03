/** Display duration only: keep the engine's logical timing separate. */
export const readingMotionEasing = 'cubic-bezier(.32,0,.22,1)';
export function readingMotionMs(interval: number): number {
  if (!Number.isFinite(interval) || interval <= 0) throw new RangeError('Invalid reading interval');
  return interval + Math.min(220, Math.round(interval * 220 / 560));
}

/** Align a due reading step to the next paint. No catch-up or pre-reveal. */
export function scheduleReadingFrame(due: number, callback: () => void, align: boolean): () => void {
  let frame = 0;
  let cancelled = false;
  const invoke = () => { if (!cancelled) callback(); };
  const timer = window.setTimeout(() => {
    if (cancelled) return;
    if (align) frame = window.requestAnimationFrame(invoke);
    else invoke();
  }, Math.max(0, due - performance.now()) + 1);
  return () => { cancelled = true; window.clearTimeout(timer); if (frame) window.cancelAnimationFrame(frame); };
}
