import type { Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Card } from './engine.ts';
import { cardImage } from './cards.ts';
import { PoemDetailContent } from './FriendPoemDialog.tsx';
import { MemorizeActionsV02 } from './StudyPresentationV02.tsx';
import { MiniPoemMastery } from './poem-mastery.tsx';
import { dismissKarutaDialog, onKarutaDialogCancel, showKarutaCardDialog } from './dialog-motion.ts';

export function MemorizeControls({ startRef, onStart, onExtend, canExtend, extensions, disabled = false }: {
  startRef?: Ref<HTMLButtonElement>; onStart: () => void; onExtend: () => void;
  canExtend: boolean; extensions: number; disabled?: boolean;
}) {
  return <MemorizeActionsV02 startRef={startRef} onStart={onStart} onExtend={onExtend}
    canExtend={canExtend} extensions={extensions} disabled={disabled} />;
}

/** A tap on an unavailable detail is feedback only, never a game action. */
export function useStudyDetailNotice(active: boolean) {
  const [shown, setShown] = useState(false);
  const timer = useRef<number>();
  useEffect(() => {
    if (!active) setShown(false);
    return () => { window.clearTimeout(timer.current); };
  }, [active]);
  return {
    visible: active && shown,
    show: () => {
      if (!active) return;
      window.clearTimeout(timer.current);
      setShown(true);
      timer.current = window.setTimeout(() => setShown(false), 2800);
    },
  };
}

export function StudyDetailNotice({ visible }: { visible: boolean }) {
  return <div class="karuta-study-notice" role="status" aria-live="polite" aria-atomic="true">
    {visible && <span>この練習では札の詳細は見られません。</span>}
  </div>;
}

export function StudyCardDialog({ card, full, canReveal, images, origin, onReveal, onClose }: {
  card: Card | null; full: boolean; canReveal: boolean; images: boolean;
  origin?: Element | null; onReveal: () => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = dialog.current;
    if (card && el && !el.open) showKarutaCardDialog(el, origin);
    if (!card && el?.open) el.close();
  }, [card, origin]);
  const face = card && (images ? <img class="karuta-card-image" src={cardImage(card)} alt="" draggable={false} />
    : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>);
  return <dialog ref={dialog} class="karuta-review-dialog friend-album-dialog" aria-labelledby={id}
    onCancel={onKarutaDialogCancel} onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }}
    onClose={event => { if (card && !event.currentTarget.open) onClose(); }}>
    {card && <div class="karuta-dialog-shell">
      <div class="karuta-review-dialog-header"><h3 id={id} class="karuta-study-title">{full ? <>{card.poem.cardNo}番の歌 <MiniPoemMastery poemId={card.poem.poemId} /></> : '歌の確認'}</h3><button type="button" autoFocus onClick={() => dismissKarutaDialog(dialog.current)}>札に戻る</button></div>
      <div class="karuta-dialog-body karuta-guide-body">
        {full ? <PoemDetailContent key={card.poem.poemId} selected={card} face={face} images={images} comparisonExamples={[]} />
          : <div class="karuta-study-lower">
              <div class="friend-poem-lower" aria-label="下の句">{card.poem.ku.slice(3).map((line, i) => <span key={i}>{line}</span>)}</div>
              <div class="tomofuda-sample" role="img" aria-label={card.poem.reading.historical.ku.slice(3).join('　')}>{face}</div>
              <p>{card.poem.reading.historical.ku.slice(3).join('　')}</p>
              {canReveal && <button type="button" onClick={onReveal}>上の句を見る（追加ヒント）</button>}
            </div>}
      </div>
    </div>}
  </dialog>;
}
