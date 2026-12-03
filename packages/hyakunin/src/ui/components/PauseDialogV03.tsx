import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { closeDialogMotionV03 } from '../motion/dialog-v03.ts';
import { captureDialogReturn } from '../motion/page-position.ts';
import './navigation-v03.css';

const pauseCat = new URL('../../../../../assets/mascot/cat-pause-earth-06.png', import.meta.url).href;

/** Always mount beside the board; show only while the engine is paused and
 * no exit confirmation owns the top layer. Closing this view never resumes.
 * The owner alone decides whether resume/recheck is safe. */
export function PauseDialogV03({ open, onResume, onStop, busy = false, catSrc = pauseCat, note, resumeLabel = '練習を再開する' }: {
  open: boolean; onResume: () => void; onStop: () => void; busy?: boolean; catSrc?: string; note?: string; resumeLabel?: string;
}) {
  const [closing, setClosing] = useState(false);
  /** 閉じる動きが終わってから再開を伝える。計測はその後に始まる。 */
  async function resumeAfterClose() {
    if (closing) return;
    setClosing(true);
    try { await closeDialogMotionV03(element.current); } finally { setClosing(false); }
    onResume();
  }
  const element = useRef<HTMLDialogElement>(null);
  const resume = useRef<HTMLButtonElement>(null);
  const title = useId();
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !open) return;
    const restore = captureDialogReturn();
    if (!el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    }
    resume.current?.focus({ preventScroll: true });
    return () => {
      if (el.open) {
        if (typeof el.close === 'function') el.close();
        else el.removeAttribute('open');
      }
      restore();
    };
  }, [open]);
  return <dialog ref={element} class="hy-exit-v03 hy-pause-v03" aria-labelledby={title}
    onCancel={event => event.preventDefault()}>
    <div class="hy-exit-v03-inner">
      <img class="hy-exit-v03-cat" src={catSrc} alt="" aria-hidden="true" width={88} height={88}/>
      <h2 id={title}>一時停止中</h2>
      {note && <p>{note}</p>}
      <div class="hy-exit-v03-actions">
        <button ref={resume} class="primary" type="button" disabled={busy || closing} onClick={() => void resumeAfterClose()}>{resumeLabel}</button>
        <button type="button" disabled={busy || closing} onClick={onStop}>ここで終える</button>
      </div>
    </div>
  </dialog>;
}
