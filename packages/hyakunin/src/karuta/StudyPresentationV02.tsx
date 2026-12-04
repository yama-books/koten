import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RecallRecord } from './records.ts';
import './study-presentation-v02.css';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { MotionDetails } from '../ui/motion/MotionDetails.tsx';
import { ProgressDial } from '../ui/components/PoemToolbar.tsx';

type Rating = RecallRecord['rating'];
type Mark = Rating | 'help' | 'close' | 'back' | 'timer';

/** A consistent, local line-icon vocabulary. Text and accessible names remain mandatory. */
export function StudyMarkV02({ mark }: { mark: Mark }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    {mark === 'again' ? <><path d="M5 10a7 7 0 1 1 1 7M5 5v5h5"/></>
      : mark === 'hard' ? <path d="M7 12h10"/>
      : mark === 'known' ? <path d="m5 12 4 4L19 7"/>
      : mark === 'help' ? <><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.1 1.9c-1 .7-1.6 1.1-1.6 2.6M12 16.5h.01"/></>
      : mark === 'close' ? <path d="m6 6 12 12M18 6 6 18"/>
      : mark === 'back' ? <path d="m14 6-6 6 6 6"/>
      : <><circle cx="12" cy="14" r="8"/><path d="M12 10v4l3 2M9 2h6M12 2v4"/></>}
  </svg>;
}

const noticeSeen = new Set<string>();
const noticeKey = (scope: string) => 'hyakunin:reader-convention:v2:' + scope;

/**
 * UI-only, device-local notice. Scope is 'karuta' or 'mission:chapter:<stable-id>'.
 * Encounter is the actual first reading/round/question ID, not a render count.
 * Pass eligible only while actual reading is visible (not dealing, memorizing or paused).
 * Mission callers must also preserve the existing historical chapter gate.
 */
export function useFirstReadingNoticeV02(scope: string, encounter: string | undefined, eligible: boolean, offer = true) {
  const [owner, setOwner] = useState<string>();
  const [displayed, setDisplayed] = useState<string>();
  const [dismissed, setDismissed] = useState<string>();
  const id = encounter === undefined ? undefined : JSON.stringify([scope, encounter]);
  // Reserve the lane before actual reading starts; do not move the board
  // when the notice becomes visible or disappears during the encounter.
  useLayoutEffect(() => {
    if (owner === id) return;
    if (!offer || id === undefined || noticeSeen.has(scope)) {
      if (owner !== undefined) setOwner(undefined);
      return;
    }
    try {
      if (localStorage.getItem(noticeKey(scope)) === '1') {
        if (owner !== undefined) setOwner(undefined);
        return;
      }
    } catch { /* memory fallback */ }
    setOwner(id);
  }, [scope, id, offer, owner]);
  const reserve = id !== undefined && owner === id;
  useLayoutEffect(() => {
    if (!reserve || id === undefined) return;
    if (!eligible) {
      if (displayed === id && dismissed !== id) setDismissed(id);
      return;
    }
    if (dismissed === id || displayed === id) return;
    setDisplayed(id);
    if (!noticeSeen.has(scope)) {
      noticeSeen.add(scope);
      try { localStorage.setItem(noticeKey(scope), '1'); } catch { /* memory fallback */ }
    }
  }, [scope, id, reserve, eligible, displayed, dismissed]);
  return { visible: reserve && eligible && dismissed !== id, reserve };
}

/** Insert in a preallocated reader status lane. Hidden bubbles reserve space only
 * when the parent explicitly requests it. No absolute overlay over playable cards. */
export function ReadingConventionBubbleV02({ visible, reserve = false }: { visible: boolean; reserve?: boolean }) {
  if (!visible && !reserve) return null;
  return <div class="hy-reading-note-v02-slot" data-invisible={!visible || undefined} aria-hidden={!visible || undefined}>
    <span class="hy-reading-note-v02" role={visible ? 'status' : undefined}>読み札は現代仮名遣いです</span>
  </div>;
}

/** Shared fixed-footprint display for free recall and mission card flow.
 * The caller passes no hidden answer content. No assessments originate here. */
export function StudyPromptStageV02({ prefix, face, children, announcePrefix = false, ask }: {
  prefix?: string; face?: ComponentChildren; children?: ComponentChildren; announcePrefix?: boolean;
  /** 答えを隠しているとき、空の札の中に出す問い（2026-12-02 利用者：空の札だけでは何を答えるか分からない）。 */
  ask?: string;
}) {
  return <div class="hy-recall-v02-stage">
    <div class="hy-recall-v02-prefix" role={announcePrefix ? 'status' : undefined}>{prefix !== undefined && <>{announcePrefix && <span class="sr-only">決まり字 </span>}<span>{prefix}</span></>}</div>
    <div class="hy-recall-v02-face">{face ?? <span class="hy-recall-v02-placeholder">{ask && <span class="hy-recall-v02-ask"><b aria-hidden="true">?</b>{ask}</span>}</span>}</div>
    {children}
  </div>;
}

type RecallPanelProps = {
  direction: RecallRecord['direction']; prefix: string; face: ComponentChildren;
  revealed: boolean; position: number; count: number; repeating: boolean;
  canRepeat: boolean; state: 'idle' | 'saving' | 'error'; savedCount: number;
  headingRef?: Ref<HTMLHeadingElement>; sharedHeader?: boolean;
  /** 見出し（既定は「暗記練習」）。札流しでは「札流し」。 */
  title?: string;
  /** 帯の代わりに右上へ「〇首目／〇首」の円を出す（札流し・2026-12-04 利用者指示）。 */
  dial?: boolean;
  onReveal: () => void; onRate: (rating: Rating) => void; onRetry: () => void; onExit: () => void;
};

/** Controlled presentation: the caller owns record IDs, writeRecord, queue,
 * repeat limits and actual mastery/points. No learning events originate here. */
export function RecallStudyPanelV02({ direction, prefix, face, revealed, position, count,
  repeating, canRepeat, state, savedCount, headingRef, sharedHeader = false, title = '暗記練習', dial = false, onReveal, onRate, onRetry, onExit }: RecallPanelProps) {
  const previousSaved = useRef(savedCount);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    if (savedCount <= previousSaved.current) {
      previousSaved.current = savedCount;
      setPulse(false);
      return;
    }
    previousSaved.current = savedCount;
    setPulse(true);
    const timer = window.setTimeout(() => setPulse(false), 650);
    return () => window.clearTimeout(timer);
  }, [savedCount]);
  const prefixVisible = direction === 'prefix' || revealed;
  const faceVisible = direction === 'shimo' || revealed;
  const ratings: { value: Rating; label: string; accessible: string }[] = [
    { value: 'again', label: canRepeat ? 'もう一度' : 'まだ覚えていない', accessible: canRepeat ? 'もう一度練習する' : 'まだ覚えていない' },
    { value: 'hard', label: 'あいまい', accessible: 'あいまい（少し迷った）' },
    { value: 'known', label: '覚えた', accessible: '覚えた（すぐ思い出せた）' },
  ];
  return <section class="hy-recall-v02" data-dial={dial || undefined} data-shared-header={sharedHeader || undefined}>
    <header class="hy-recall-v02-header">
      {!sharedHeader && <button type="button" class="hy-recall-v02-back" aria-label="暗記練習の設定に戻る" disabled={state === 'saving'} onClick={onExit}><StudyMarkV02 mark="back"/></button>}
      <h2 ref={headingRef} tabIndex={-1} class={sharedHeader ? 'sr-only' : undefined}>{title}</h2>
      {dial ? <ProgressDial ordinal={position} total={count} percent={count ? Math.min(100, Math.max(0, (position - 1) / count * 100)) : 0} label={repeating ? '復習の進み具合' : '札流しの進み具合'} />
        : <span class="hy-recall-v02-count">{repeating && <small>復習 </small>}{position} / {count}<small>首</small></span>}
    </header>
    {!dial && <div class="hy-recall-v02-progress" role="progressbar" aria-label={repeating ? '復習の進み具合' : '暗記の進み具合'} aria-valuemin={0} aria-valuemax={Math.max(1, count)} aria-valuenow={Math.max(0, Math.min(count, position - 1))}><span style={{ width: (count ? Math.min(100, Math.max(0, (position - 1) / count * 100)) : 0) + '%' }}/></div>}
    <StudyPromptStageV02 prefix={prefixVisible ? prefix : undefined} face={faceVisible ? face : undefined}
      ask={!revealed && direction === 'prefix' ? 'この決まり字の取り札を思い出してください' : undefined}>
      <div class="hy-recall-v02-pulse" role="status" aria-live="polite">
        {pulse && state === 'idle' && !revealed && <span><StudyMarkV02 mark="known"/><span class="sr-only">自己評価を記録しました</span></span>}
      </div>
    </StudyPromptStageV02>
    <div class="hy-recall-v02-action">
      {!revealed && state === 'idle' && <button type="button" class="primary" onClick={onReveal}>答えを見る</button>}
      {revealed && state === 'idle' && <div class="hy-recall-v02-ratings" role="group" aria-label="自己評価">
        {ratings.map(item => <button key={item.value} type="button" aria-label={item.accessible} onClick={() => onRate(item.value)}><StudyMarkV02 mark={item.value}/><span>{item.label}</span></button>)}
      </div>}
      {state === 'saving' && <p role="status">記録を保存しています。</p>}
      {state === 'error' && <div class="hy-recall-v02-error"><p role="alert">記録を保存できませんでした。</p><button type="button" onClick={onRetry}>もう一度保存する</button></div>}
    </div>
    <MotionDetails class="hy-recall-v02-help" summary={<><StudyMarkV02 mark="help"/>自己評価について</>}>
      <p>自己評価は歌の習熟度（かるたの補助）と学習ポイントに反映されます。</p>
      {canRepeat && <p>「もう一度」を選ぶと、この歌が組の最後に出ます。</p>}
    </MotionDetails>
  </section>;
}

/** Display-only controls. The caller decides whether extensions are allowed. */
export function MemorizeActionsV02({ canExtend, disabled, onStart, onExtend, startRef, extensions = 0 }: {
  canExtend: boolean; disabled?: boolean; onStart: () => void; onExtend: () => void;
  startRef?: Ref<HTMLButtonElement>; extensions?: number;
}) {
  return <div class="hy-memorize-v02-actions" data-extend={canExtend || undefined}>
    {canExtend && <button type="button" disabled={disabled} aria-label="暗記時間を10秒延長する" onClick={onExtend}>＋10秒</button>}
    <button ref={startRef} type="button" class="primary" disabled={disabled} onClick={onStart}>始める</button>
    {extensions > 0 && <p class="karuta-level-note">延長 {extensions}回（＋{extensions * 10}秒）</p>}
  </div>;
}

/** Read-only preview rows. One detail at a time, with all target numbers
 * visible. The caller supplies canonical poem details and any mastery status. */
export type StudyPreviewEntryV02 = {
  id: string; number: number; prefix: string; lower: string;
  marker?: ComponentChildren; detail: ComponentChildren;
};

export function StudyPreviewListV02({ entries }: { entries: readonly StudyPreviewEntryV02[] }) {
  const listId = useId();
  const [expanded, setExpanded] = useState<string>();
  return <ol class="hy-preview-v02-list">
    {entries.map((entry, index) => {
      const open = expanded === entry.id;
      const id = listId + '-' + index;
      return <li key={entry.id} class="hy-preview-v02-entry" data-open={open || undefined}>
        <div class="hy-preview-v02-row">
          <button type="button" class="hy-preview-v02-toggle" data-no-puyo id={id + '-trigger'} aria-expanded={open} aria-controls={id}
            aria-label={entry.number + '番 ' + entry.prefix + ' ' + entry.lower + ' 詳細'} onClick={() => setExpanded(open ? undefined : entry.id)}>
            <span class="hy-preview-v02-number">{entry.number}<small>番</small></span>
            <span class="hy-preview-v02-text"><strong>{entry.prefix}</strong><small>{entry.lower}</small></span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}/></svg>
          </button>
          {entry.marker && <span class="hy-preview-v02-marker">{entry.marker}</span>}
        </div>
        <MotionDisclosure id={id} triggerId={id + '-trigger'} open={open} lazy unmountOnClose><div class="hy-preview-v02-detail">{entry.detail}</div></MotionDisclosure>
      </li>;
    })}
  </ol>;
}
