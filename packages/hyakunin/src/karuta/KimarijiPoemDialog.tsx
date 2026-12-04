import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import type { Card } from './engine.ts';
import { imageCardsEnabled } from './cards.ts';
import { CardFace } from './CardReview.tsx';
import { PoemDetailContent } from './FriendPoemDialog.tsx';
import { closestFriends } from './friend-poem-details.ts';
import { MiniPoemMastery } from './poem-mastery.tsx';
import { dismissKarutaDialog, onKarutaDialogCancel, showKarutaCardDialog } from './dialog-motion.ts';

/** One popup from the list. Compare at the actual distinguishing position,
 * not simply the first two characters or the end of every other prefix. */
export function KimarijiPoemDialog({ selected, origin, onClose, onPractice }: {
  selected: Card | null; origin?: HTMLElement | null; onClose: () => void; onPractice: (cards: Card[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const practice = useRef<Card[]>();
  useLayoutEffect(() => {
    if (selected && dialog.current) showKarutaCardDialog(dialog.current, origin);
  }, [selected, origin]);
  const friends = selected ? closestFriends(selected) : [];
  const group = selected ? [selected, ...friends] : [];
  const common = selected ? selected.reading.slice(0, selected.length - 1).join('') : '';
  return <dialog ref={dialog} class="karuta-review-dialog friend-album-dialog kimariji-poem-dialog" aria-labelledby={title}
    onCancel={onKarutaDialogCancel} onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }}
    onClose={() => { const chosen = practice.current; practice.current = undefined; onClose(); if (chosen) onPractice(chosen); }}>
    {selected && <div class="karuta-dialog-shell">
      <div class="karuta-review-dialog-header">
        <h3 id={title} class="karuta-study-title">{selected.poem.cardNo}番の歌 <MiniPoemMastery poemId={selected.poem.poemId} /></h3>
        <button type="button" autoFocus onClick={() => dismissKarutaDialog(dialog.current)}>閉じる</button>
      </div>
      <div class="karuta-dialog-body karuta-guide-body">
        {friends.length > 0 && <section class="kimariji-comparison" aria-label="友札との比較">
          <p>「{common}」まで同じ。印のついた字で見分けます。</p>
          <ul class="kimariji-comparison-grid">
            {group.map(card => <li key={card.poem.poemId} data-selected={card === selected || undefined}>
              <div class="kimariji-compare-face" role="img" aria-label={card.poem.reading.modern.ku.slice(3).join('　')}><CardFace card={card} images={imageCardsEnabled} /></div>
              <small>{card.poem.cardNo}番</small>
              <strong class="kimariji-comparison-prefix">{card.reading.slice(0, selected.length - 1).join('')}<mark>{card.reading[selected.length - 1]}</mark>{card.reading.slice(selected.length, card.length).join('')}</strong>
            </li>)}
          </ul>
          <button type="button" class="primary" onClick={() => { practice.current = group; dismissKarutaDialog(dialog.current); }}>この組で札を取る</button>
        </section>}
        <PoemDetailContent key={selected.poem.poemId} selected={selected} comparisonExamples={[]}
          face={<CardFace key={selected.poem.poemId} card={selected} images={imageCardsEnabled} />} />
        {!friends.length && <p class="friend-no-rivals">友札なし</p>}
      </div>
    </div>}
  </dialog>;
}
