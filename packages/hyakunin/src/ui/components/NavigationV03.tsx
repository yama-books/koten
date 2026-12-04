import { closeDialogMotionV03 } from '../motion/dialog-v03.ts';
import { designCompareV03 } from '../design-compare-v03.ts';
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { captureDialogReturn } from '../motion/page-position.ts';
import './navigation-v03.css';

// Existing delivered frame, unchanged (CC BY 4.0; assets/mascot/README.md).
const dialogCat = new URL('../../../../../assets/mascot/cat-dialog-earth-18.png', import.meta.url).href;

export function NavigationHeaderV03({ title, onBack, onInterrupt, right, backLabel = '戻る', busy = false }: {
  title: ComponentChildren; onBack?: () => void; onInterrupt?: () => void;
  right?: ComponentChildren; backLabel?: string; busy?: boolean;
}) {
  return <header class="hy-nav-v03">
    <div class="hy-nav-v03-left">{onBack && <button type="button" disabled={busy} aria-label={backLabel} onClick={onBack}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>戻る
    </button>}</div>
    <h1>{title}</h1>
    <div class="hy-nav-v03-right">{onInterrupt ? <button type="button" disabled={busy} onClick={onInterrupt}>中断</button> : right}</div>
  </header>;
}

export type ExitActionV03 = 'suspend' | 'end' | 'replace' | 'resume';
export type ExitKindV03 = 'interrupt' | 'replace';
export type ExitDialogRequestV03 = {
  kind: ExitKindV03;
  canResume: boolean;
  lossNote?: string;
  /** かるたでは「練習を終了する」を押したらそのまま終える（2026-12-03 利用者指示）。 */
  quickEnd?: boolean;
  /** 「新しく始めますか？」で、続きが何かを示す（2026-12-03 利用者指示）。ホームの再開の札と同じ中身。 */
  resumeLabel?: { mode: string; detail: string };
};

/** No storage mutation here. The owner resolves only after the requested
 * operation succeeds. Rejection keeps the dialog open and preserves progress.
 * Render only while a request exists; key it by request identity, not stage. */
export function ExitDialogV03({ request, catSrc = dialogCat, onAction, onDismiss }: {
  request: ExitDialogRequestV03;
  catSrc?: string;
  onAction: (action: ExitActionV03) => void | Promise<void>;
  onDismiss: (reason: 'cancel' | 'done') => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const active = useRef(true);
  const locked = useRef(false);
  const canceled = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [ending, setEnding] = useState(false);
  const titleId = useId();
  const bodyId = useId();
  useLayoutEffect(() => {
    active.current = true;
    const el = dialog.current;
    const restore = captureDialogReturn();
    if (el && !el.open) {
      if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '');
    }
    close.current?.focus({ preventScroll: true });
    return () => {
      active.current = false;
      if (el?.open && typeof el.close === 'function') el.close();
      if (canceled.current) restore();
    };
  }, []);
  useLayoutEffect(() => {
    if (ending) confirm.current?.focus({ preventScroll: true });
  }, [ending]);
  /** 取り消しは閉じる動きを待ってから所有者へ伝える。計測の再開がダイアログの裏で先に始まらないようにする。 */
  async function dismiss() {
    if (locked.current) return;
    locked.current = true;
    canceled.current = true;
    try { await closeDialogMotionV03(dialog.current); }
    finally { locked.current = false; }
    if (active.current) onDismiss('cancel');
  }
  async function perform(action: ExitActionV03) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(false);
    try { await onAction(action); if (active.current) onDismiss('done'); }
    catch { if (active.current) setError(true); }
    finally { locked.current = false; if (active.current) setBusy(false); }
  }
  const replacing = request.kind === 'replace';
  const explanation = ending ? (request.canResume ? 'この練習は続きから再開できなくなります。' : null)
    : replacing ? '前の練習は続きから再開できなくなります。'
    : request.canResume ? 'あとで続きから再開できます。' : 'この練習は途中から再開できません。';
  return <dialog ref={dialog} class="hy-exit-v03" aria-labelledby={titleId} aria-describedby={explanation ? bodyId : undefined}
    onCancel={event => { event.preventDefault(); void dismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) void dismiss();
    } }}>
    <div class="hy-exit-v03-inner">
      <button ref={close} class="hy-exit-v03-close" type="button" aria-label="閉じる" disabled={busy} onClick={() => void dismiss()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
      {catSrc && <img class="hy-exit-v03-cat" src={catSrc} alt="" aria-hidden="true" width={88} height={88}/>}
      <h2 id={titleId}>{ending || request.quickEnd && !request.canResume ? '本当に終了しますか？' : replacing ? '新しく始めますか？' : '中断しますか？'}</h2>
      {explanation && <p id={bodyId}>{explanation}</p>}
      {!ending && request.lossNote && <p class="hy-exit-v03-note">{request.lossNote}</p>}
      {error && <p role="alert">保存または操作に失敗しました。もう一度お試しください。</p>}
      <div class="hy-exit-v03-actions">
        {ending ? <>
          <button type="button" class="hy-exit-v03-danger" disabled={busy} onClick={() => void perform('end')}>練習を終了する</button>
          <button type="button" ref={confirm} disabled={busy} onClick={() => { setEnding(false); setError(false); close.current?.focus({ preventScroll: true }); }}>戻る</button>
        </> : replacing ? <>
          <button type="button" class="primary" disabled={busy} onClick={() => void perform('replace')}>新しく始める</button>
          {request.canResume && <button type="button" disabled={busy} onClick={() => void perform('resume')}>{request.resumeLabel ? <span class="hy-resume-choice"><span>続きから始める</span><small>（{request.resumeLabel.mode}）{request.resumeLabel.detail}</small></span> : '続きから始める'}</button>}
        </> : <>
          {request.canResume && <button type="button" class="primary" disabled={busy} onClick={() => void perform('suspend')}>中断して後で続ける</button>}
          <button type="button" class="hy-exit-v03-danger" disabled={busy} onClick={() => { if (request.quickEnd) { void perform('end'); return; } setEnding(true); setError(false); }}>練習を終了する</button>
        </>}
      </div>
      {busy && <p role="status">処理しています。</p>}
    </div>
  </dialog>;
}

export type ResumeOfferStyleV03 = 'current' | 'outline' | 'line';
export function ResumeOfferV03({ mode, detail, onResume, busy = false, variant = designCompareV03().resume }: {
  mode: string; detail: string; onResume: () => void; busy?: boolean; variant?: ResumeOfferStyleV03;
}) {
  // 1 行で収める：見出しは読み上げ用にだけ置き、目に見えるのは「どの練習か・どこまでか・続きから」。
  return <section class="hy-resume-v03" data-variant={variant} aria-label="中断した練習">
    <h2 class="sr-only">中断した練習があります</h2>
    <div class="hy-resume-v03-row">
      <p><strong>{mode}</strong><small>{detail}</small></p>
      <button type="button" disabled={busy} onClick={onResume}>続きから再開</button>
    </div>
  </section>;
}
