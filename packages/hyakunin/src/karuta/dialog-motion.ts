import { captureDialogReturn } from '../ui/motion/page-position.ts';

const closing = new WeakSet<HTMLDialogElement>();
const cardTransitions = new WeakMap<HTMLDialogElement, { from: string; entrance: Animation }>();

function canAnimate(dialog: HTMLDialogElement) {
  return typeof dialog.animate === 'function' && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
}

/** Open ordinary guide dialogs without changing their entrance animation. */
export function showKarutaDialog(dialog: HTMLDialogElement, origin?: Element | null) {
  if (dialog.open) return;
  const restore = captureDialogReturn(origin);
  // Capture-phase close runs before the owner's onClose may unmount/navigate.
  dialog.addEventListener('close', restore, { once: true, capture: true });
  try { dialog.showModal(); }
  catch (error) { dialog.removeEventListener('close', restore, true); throw error; }
}

export function showKarutaCardDialog(dialog: HTMLDialogElement, origin?: Element | null) {
  if (dialog.open) return;
  const source = origin && canAnimate(dialog) ? origin.getBoundingClientRect() : null;
  if (!source?.width || !source.height) {
    showKarutaDialog(dialog, origin);
    return;
  }

  // Measure the final box before the first paint, then expand from the tapped card.
  dialog.dataset.cardOrigin = '';
  showKarutaDialog(dialog, origin);
  const target = dialog.getBoundingClientRect();
  const x = source.left + source.width / 2 - target.left - target.width / 2;
  const y = source.top + source.height / 2 - target.top - target.height / 2;
  const scale = Math.max(0.28, Math.min(0.78, source.width / target.width, source.height / target.height));
  const from = `translate(${x}px, ${y}px) scale(${scale})`;
  const duration = Number(getComputedStyle(dialog).getPropertyValue('--karuta-dialog-open-ms'));
  const entrance = dialog.animate([
    { transform: from, opacity: 0.42 },
    { transform: 'none', opacity: 1 },
  ], { duration, easing: 'ease-out' });
  cardTransitions.set(dialog, { from, entrance });
}

export function dismissKarutaDialog(dialog: HTMLDialogElement | null) {
  if (!dialog?.open || closing.has(dialog)) return;
  const card = cardTransitions.get(dialog);
  const reset = () => {
    card?.entrance.cancel();
    cardTransitions.delete(dialog);
    delete dialog.dataset.cardOrigin;
    delete dialog.dataset.closing;
    closing.delete(dialog);
  };
  if (!canAnimate(dialog)) {
    dialog.close();
    reset();
    return;
  }

  closing.add(dialog);
  dialog.dataset.closing = '';
  const style = getComputedStyle(dialog);
  const exit = dialog.animate([
    { opacity: style.opacity, transform: style.transform },
    { opacity: 0, transform: card?.from ?? 'translateY(12px)' },
  ], { duration: Number(style.getPropertyValue('--karuta-dialog-close-ms')), easing: 'ease-out', fill: 'forwards' });
  card?.entrance.cancel();
  const finish = () => {
    if (dialog.open) dialog.close();
    reset();
    exit.cancel();
  };
  void exit.finished.then(finish, finish);
}

export function onKarutaDialogCancel(event: Event & { currentTarget: HTMLDialogElement }) {
  event.preventDefault();
  dismissKarutaDialog(event.currentTarget);
}
