import { motionAllowed } from '../list-motion.ts';

/**
 * ボタンを押したときに少しだけ「ぷるぷる」させる（2026-12-03 利用者指示）。
 * 画面ごとに書かず、文書全体で押された瞬間を拾う。見た目だけで、押した結果には触らない。
 * 専用の動きを持つ部品（表記・縦横の切り替え、首数の吹き出し）と、かるたの対局中は除く。
 */
const TARGET = 'button, summary, [role="button"], .hy-theme-option';
const SKIP = '.reading-toggle, .writing-toggle, .hy-range-v02-count, .karuta-game, .karuta-slot, [data-no-puyo]';
/*
 * `transform` ではなく単独の `scale` を動かす。押している間の縮み（:active の transform）や
 * 部品が自前で持つ transform と重なっても、位置が飛ばない。
 */
const WOBBLE: Keyframe[] = [
  { scale: '1' },
  { scale: '1.04 .93', offset: .25 },
  { scale: '.98 1.04', offset: .5 },
  { scale: '1.01 .99', offset: .75 },
  { scale: '1' },
];

export function installPressPuyo(root: Document = document): () => void {
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(TARGET) : null;
    if (!target || target.closest(SKIP) || target.matches(':disabled, [aria-disabled="true"]')) return;
    if (!motionAllowed(target) || document.hidden) return;
    try {
      void target.animate(WOBBLE, { duration: 420, easing: 'ease-out' }).finished.catch(() => {});
    } catch { /* 見た目だけなので、失敗しても操作は止めない */ }
  };
  root.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  return () => root.removeEventListener('pointerdown', onDown, { capture: true });
}
