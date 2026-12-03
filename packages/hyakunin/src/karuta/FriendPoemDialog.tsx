import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MiniPoemMastery } from './poem-mastery.tsx';
import type { Card } from './engine.ts';
import { cardImage, imageCardsEnabled } from './cards.ts';
import { closestFriends, groupedKimariji } from './friend-poem-details.ts';
import { dismissKarutaDialog, onKarutaDialogCancel, showKarutaCardDialog } from './dialog-motion.ts';

type PoemDetailProps = {
  selected: Card;
  face: ComponentChildren;
  retained?: boolean;
  images?: boolean;
  /** When provided, show only the related examples from the current guide.
   * An empty array deliberately suppresses the friend-free caption. */
  comparisonExamples?: readonly Card[];
};

function RelatedCards({ friends, images }: { friends: readonly Card[]; images: boolean }) {
  return <ul class="friend-rivals-list">{friends.map(card => <li key={card.poem.poemId}>
      <div class="tomofuda-sample" role="img" aria-label={card.poem.reading.modern.ku.slice(3).join('　')}>
        {images ? <img class="karuta-card-image" src={cardImage(card)} width={195} height={265} alt="" draggable={false} />
          : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
      </div>
      <small>{card.poem.cardNo}番</small><strong>{card.prefix}</strong>
    </li>)}</ul>;
}

/** One canonical read-only poem body for the guide, album and comparisons.
 * The caller owns the modal and navigation. The written text is never replaced
 * by the modern reading: groupedKimariji supplies only the prefix annotation. */
export function PoemDetailContent({ selected, face, retained = false, images = imageCardsEnabled,
  comparisonExamples }: PoemDetailProps) {
  const friendsId = useId();
  const [expanded, setExpanded] = useState(false);
  const allFriends = closestFriends(selected);
  const guide = comparisonExamples !== undefined;
  const friends = comparisonExamples === undefined ? allFriends
    : allFriends.filter(card => comparisonExamples.some(example => example.poem.poemId === card.poem.poemId));
  const written = groupedKimariji(selected);
  return <>
    <div class="friend-poem-layout friend-poem-edition">
      <figure class="friend-poem-portrait">
        <div class="friend-poem-verse">
          <div class="friend-poem-upper" aria-label="上の句">{written.map((line, index) =>
            <span key={index} data-ruby={line.ruby ? true : undefined}>
              {line.ruby
                ? <ruby class="friend-kimariji-ruby">{line.marked && <mark class="friend-kimariji-base">{line.marked}</mark>}{line.partial?.glyph}<rt><mark class="friend-kimariji-mark">{line.ruby.highlighted}</mark>{line.ruby.tail}</rt></ruby>
                : line.marked && <mark class="friend-kimariji-mark">{line.marked}</mark>}
              {line.rest}
            </span>)}</div>
          <div class="friend-poem-lower" aria-label="下の句">{selected.poem.ku.slice(3).map((line, index) => <span key={index}>{line}</span>)}</div>
        </div>
        <div class="tomofuda-sample friend-poem-card" role="img" aria-label={selected.poem.reading.modern.ku.slice(3).join('　')}>{face}</div>
        <div class="friend-kimariji-bubble">
          <dl class="friend-kimariji-note"><dt>決まり字</dt><dd>{selected.prefix}</dd></dl>
        </div>
        <figcaption class="karuta-review-author friend-poem-author">{selected.poem.author.canonical}</figcaption>
      </figure>
    </div>
    {guide ? (friends.length > 0 && <section class="friend-guide-comparison" aria-label="比較例">
      <p class="friend-guide-comparison-label">比較例</p>
      <RelatedCards friends={friends} images={images} />
    </section>) : friends.length ? <div class="friend-rivals">
      <button class="friend-rivals-toggle" type="button" aria-expanded={expanded} aria-controls={friendsId}
        onClick={() => setExpanded(value => !value)}>
        <span>{expanded ? '友札を閉じる' : '友札を見る'}（{friends.length}枚）</span>
        <span class="friend-rivals-arrow" aria-hidden="true" />
      </button>
      <section id={friendsId} class="friend-rivals-section" aria-label="友札" data-expanded={expanded} inert={!expanded}>
        <RelatedCards friends={friends} images={images} />
      </section>
    </div> : <p class="friend-no-rivals">友札なし</p>}
    {retained && <p>日を空けて確認済み</p>}
  </>;
}

export function FriendPoemDialog({ selected, face, origin, retained = false, onClose }: {
  selected: Card | null; face: ComponentChildren; origin?: Element | null; retained?: boolean; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    if (selected && dialog.current) showKarutaCardDialog(dialog.current, origin);
  }, [selected, origin]);
  return <dialog ref={dialog} class="karuta-review-dialog friend-album-dialog" aria-labelledby={titleId}
      onCancel={onKarutaDialogCancel}
      onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }}
      onClose={onClose}>
      {selected && <div class="karuta-dialog-shell">
        <div class="karuta-review-dialog-header">
          <h3 id={titleId} class="karuta-study-title">{selected.poem.cardNo}番の歌 <MiniPoemMastery poemId={selected.poem.poemId} /></h3>
          <button type="button" autoFocus onClick={() => dismissKarutaDialog(dialog.current)}>閉じる</button>
        </div>
        <div class="karuta-dialog-body karuta-guide-body">
          <PoemDetailContent key={selected.poem.poemId} selected={selected} face={face} retained={retained} />
        </div>
      </div>}
    </dialog>;
}
