import { useLayoutEffect, useRef } from 'preact/hooks';
import { motionAllowed } from '../list-motion.ts';

const EASE = 'cubic-bezier(.2, .8, .2, 1)';

/**
 * 次の問題へ進んだとき、歌を右からそっと滑り込ませ、回答欄は少し遅れて浮かび上がらせる（2026-12-29 利用者指示）。
 * 動かすのは外枠ではなく中の歌だけにする。外枠を動かすと、下の回答欄との中心が動きの間ずれる。
 * 前の問題が消えるのは待たない。続けて答える人の操作を遅らせないため、入力もボタンも動きの途中から使える。
 */
export function useQuestionArrival(root: { readonly current: HTMLElement | null }, index: number) {
  const last = useRef(index);
  useLayoutEffect(() => {
    if (last.current === index) return;
    last.current = index;
    const el = root.current;
    if (!motionAllowed(el) || document.hidden) return;
    const poem = el.querySelector<HTMLElement>(':scope > .question-text > .question-poem');
    const answer = el.querySelector<HTMLElement>(':scope > .answer-controls');
    const running = [
      poem?.animate([{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE }),
      // 縦書きの外枠は横に送れる箱なので、滑る間だけスクロールバーを出さない。
      poem?.parentElement?.animate([{ overflowX: 'hidden' }, { overflowX: 'hidden' }], { duration: 420 }),
      answer?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 80, easing: 'ease-out', fill: 'backwards' }),
    ];
    return () => running.forEach((item) => item?.cancel());
  }, [index]);
}
