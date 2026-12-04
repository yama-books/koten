/** Closing motion is presentation only. Never depend on animation for a
 * storage receipt or keep a running timed question hidden behind a modal.
 * Owner retains the DOM until this settles; cancellation/unsupported WAAPI
 * is treated as immediate completion. */
export type DialogMotionStyleV03 = 'fade' | 'scale';
const preferredStyle = (): DialogMotionStyleV03 => document.documentElement.dataset.hyDialog === 'fade' ? 'fade' : 'scale';
export async function closeDialogMotionV03(el: HTMLDialogElement | null, style: DialogMotionStyleV03 = preferredStyle()): Promise<void> {
  if (!el?.open || document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    typeof el.animate !== 'function') return;
  let animation: Animation | undefined;
  const finish = () => animation?.finish();
  try {
    el.dataset.closing = '';
    animation = el.animate([{ opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: style === 'scale' ? 'scale(.96)' : 'scale(1)' }],
    { duration: 160, easing: 'ease-in', fill: 'forwards' });
    document.addEventListener('visibilitychange', finish);
    await animation.finished;
  } catch { /* optional motion */ }
  finally {
    document.removeEventListener('visibilitychange', finish);
    animation?.cancel();
    delete el.dataset.closing;
  }
}
