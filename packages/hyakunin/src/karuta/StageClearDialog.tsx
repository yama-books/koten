import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { captureDialogReturn } from '../ui/motion/page-position.ts';
import '../ui/components/navigation-v03.css';

const cat = new URL('../../../../assets/mascot/cat-mascot.webp', import.meta.url).href;

/**
 * 段階を1つ終えたときの確認（2026-12-02 利用者裁定）。記録と採点には触れない。
 * 「ここでおわる」は持ち主の共通の中断確認へつなぐ。
 */
function useModal(element: { current: HTMLDialogElement | null }, focus: { current: HTMLButtonElement | null }) {
  useLayoutEffect(() => {
    const el = element.current;
    if (!el) return;
    const restore = captureDialogReturn();
    if (!el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    }
    focus.current?.focus({ preventScroll: true });
    return () => {
      if (el.open) {
        if (typeof el.close === 'function') el.close();
        else el.removeAttribute('open');
      }
      restore();
    };
  }, []);
}

/** ネコチャンつきの確認。Esc や「やっぱり…」は取り消し側（2026-12-04 難易度の自動設定の確認で使う）。 */
export function CatConfirmDialog({ title, body, confirm, cancel, onConfirm, onCancel }: {
  title: ComponentChildren; body?: ComponentChildren; confirm: string; cancel: string; onConfirm: () => void; onCancel: () => void;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const heading = useId();
  useModal(element, keep);
  return <dialog ref={element} class="hy-exit-v03 hy-pause-v03 stage-clear-dialog" aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); onCancel(); }}>
    <div class="hy-exit-v03-inner">
      <img class="hy-exit-v03-cat" src={cat} alt="" aria-hidden="true" width={88} height={88} />
      <h2 id={heading}>{title}</h2>
      {body && <p>{body}</p>}
      <div class="hy-exit-v03-actions">
        <button class="primary" type="button" onClick={onConfirm}>{confirm}</button>
        <button ref={keep} type="button" onClick={onCancel}>{cancel}</button>
      </div>
    </div>
  </dialog>;
}

export function StageClearDialog({ cleared, next, onContinue, onStop }: {
  cleared: string; next?: string; onContinue: () => void; onStop: () => void;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const title = useId();
  useModal(element, go);
  return <dialog ref={element} class="hy-exit-v03 hy-pause-v03 stage-clear-dialog" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onContinue(); }}>
    <div class="hy-exit-v03-inner">
      <img class="hy-exit-v03-cat" src={cat} alt="" aria-hidden="true" width={88} height={88} />
      <h2 id={title}>{cleared}が終わりました。</h2>
      {next && <p>次は{next}です。</p>}
      <div class="hy-exit-v03-actions">
        <button ref={go} class="primary" type="button" onClick={onContinue}>次へ進む</button>
        <button type="button" onClick={onStop}>ここで終える</button>
      </div>
    </div>
  </dialog>;
}
