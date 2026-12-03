/** UI-only position snapshots. Do not persist learning state or route history. */
export type PagePosition = Readonly<{ x: number; y: number; anchor?: HTMLElement; anchorTop?: number }>;

export function capturePagePosition(anchor?: HTMLElement | null): PagePosition {
  const rect = anchor?.getBoundingClientRect();
  return { x: window.scrollX, y: window.scrollY,
    ...(anchor && rect && rect.height > 0 && rect.top >= 0 && rect.top < window.innerHeight
      ? { anchor, anchorTop: rect.top } : {}) };
}

/** Prefer the same visible trigger; if it vanished, preserve the prior offset.
 * A shorter page can only restore up to its new maximum scroll position. */
export function restorePagePosition(position: PagePosition | null | undefined): void {
  if (!position) return;
  const rect = position.anchor?.isConnected ? position.anchor.getBoundingClientRect() : undefined;
  const target = rect && rect.height > 0 && position.anchorTop !== undefined
    ? window.scrollY + rect.top - position.anchorTop : position.y;
  const y = Math.max(0, target);
  if (Math.abs(window.scrollY - y) > 1 || Math.abs(window.scrollX - position.x) > 1)
    window.scrollTo({ top: y, left: position.x, behavior: 'instant' });
}

/** Hold only for one layout transition. A new deliberate user gesture wins. */
export function holdPagePosition(anchor?: HTMLElement | null) {
  const position = capturePagePosition(anchor);
  let active = true;
  let frame = 0;
  function cancel() {
    if (!active) return;
    active = false;
    if (frame) cancelAnimationFrame(frame);
    window.removeEventListener('wheel', cancel, true);
    window.removeEventListener('touchmove', cancel, true);
    window.removeEventListener('pointerdown', cancel, true);
    window.removeEventListener('keydown', key, true);
  }
  function key(event: KeyboardEvent) {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) cancel();
  }
  window.addEventListener('wheel', cancel, { capture: true, passive: true });
  window.addEventListener('touchmove', cancel, { capture: true, passive: true });
  window.addEventListener('pointerdown', cancel, { capture: true, passive: true });
  window.addEventListener('keydown', key, true);
  const restore = () => { if (active) restorePagePosition(position); };
  const finish = (afterLayout = false) => {
    restore();
    if (active && afterLayout && typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(() => { frame = 0; restore(); cancel(); });
    } else cancel();
  };
  return { restore, finish, cancel };
}

/** Native and custom dialogs restore the original page, not the dialog body. */
export function captureDialogReturn(origin?: Element | null): () => void {
  const candidate = origin?.closest<HTMLElement>('button, a, input, [tabindex]') ??
    (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const position = capturePagePosition();
  return () => {
    if (candidate?.isConnected && candidate !== document.body) candidate.focus({ preventScroll: true });
    restorePagePosition(position);
  };
}
