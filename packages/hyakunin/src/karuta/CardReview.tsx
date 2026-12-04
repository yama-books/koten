import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardImage } from './cards.ts';
import type { Attempt, Card } from './engine.ts';
import { PoemDetailContent } from './FriendPoemDialog.tsx';
import { dismissKarutaDialog, onKarutaDialogCancel, showKarutaCardDialog, showKarutaDialog } from './dialog-motion.ts';

export function StudyFuda({ card, images }: { card: Card; images: boolean }) {
  return <span class="tomofuda-sample karuta-study-fuda" role="img" aria-label={card.poem.reading.modern.ku.slice(3).join('　')}>
    <CardFace card={card} images={images} />
  </span>;
}

export function CardFace({ card, images }: { card: Card; images: boolean }) {
  return <CardFaceImage key={card.poem.poemId + ':' + images} card={card} images={images} />;
}

function CardFaceImage({ card, images }: { card: Card; images: boolean }) {
  const [failed, setFailed] = useState(false);
  return <span class="karuta-review-face" aria-hidden="true">
    {images && !failed
      ? <img src={cardImage(card)} width={195} height={265} alt="" loading="lazy" onError={() => setFailed(true)} />
      : <span class="karuta-card-lines">{card.fudaLines.map((line, index) => <span key={index}>{line}</span>)}</span>}
  </span>;
}

const outcomes = {
  skipped: '見送り', timeout: '時間切れ', revealed: '答えを確認', aborted: '途中終了',
};
const moments = { upper: '上の句の途中', waiting: '上の句のあと', lower: '下の句の途中', complete: '下の句のあと', none: '' };

function resultFor(attempt: Attempt): { text: string; kind: string } {
  if (attempt.outcome !== 'taken') return { text: outcomes[attempt.outcome], kind: 'missed' };
  if (attempt.usedHint) return { text: '下の句で取った', kind: 'assisted' };
  return { text: attempt.acquiredAt ? '上の句で取った' : '取った', kind: 'taken' };
}

export function CardReview({ attempts, cards, images, cardClue }: {
  attempts: Attempt[]; cards: Card[]; images: boolean; cardClue: boolean;
}) {
  const [selected, setSelected] = useState<{ attempt: Attempt; card: Card } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const resolved = attempts.filter(attempt => attempt.outcome !== 'aborted');
  useLayoutEffect(() => {
    if (selected && dialog.current) showKarutaCardDialog(dialog.current, trigger.current?.querySelector('.karuta-review-face'));
  }, [selected]);
  if (!resolved.length) return null;

  return <section class="karuta-card-review">
    <h3>札ごとの振り返り</h3>
    <ul class="karuta-review-grid">
      {resolved.map(attempt => {
        const card = cards[attempt.ordinal];
        const result = resultFor(attempt);
        return <li key={attempt.id}>
          <button class="karuta-review-tile" type="button" aria-haspopup="dialog" onClick={event => {
            trigger.current = event.currentTarget;
            setSelected({ card, attempt });
          }}>
            <CardFace card={card} images={images} />
            <span class="karuta-review-number">{card.poem.cardNo}番</span>
            <span class="karuta-review-badge" data-kind={result.kind}>{result.text}</span>
          </button>
        </li>;
      })}
    </ul>
    <dialog class="karuta-review-dialog" ref={dialog} aria-labelledby={titleId}
      onCancel={onKarutaDialogCancel}
      onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }} onClose={() => {
      setSelected(null);
      trigger.current?.focus({ preventScroll: true });
    }}>
      {selected && <div class="karuta-dialog-shell">
        <div class="karuta-review-dialog-header">
          <h3 id={titleId}>{selected.card.poem.cardNo}番の歌</h3>
          <button type="button" autoFocus onClick={() => dismissKarutaDialog(dialog.current)}>閉じる</button>
        </div>
        <div class="karuta-dialog-body">
        <div class="karuta-review-poem">
          <CardFace key={selected.card.poem.poemId} card={selected.card} images={images} />
          <div>
            <p class="karuta-review-author">{selected.card.poem.author.canonical}</p>
            <p>{selected.card.poem.ku.slice(0, 3).join('　')}<br />{selected.card.poem.ku.slice(3).join('　')}</p>
          </div>
        </div>
        <dl class="karuta-review-details">
          <div>
            <dt>決まり字</dt>
            <dd><strong>{selected.card.prefix}</strong></dd>
          </div>
          <div>
            <dt>この問題の結果</dt>
            <dd>{resultFor(selected.attempt).text}
              {selected.attempt.acquiredAt && selected.attempt.acquiredAt !== 'none' && `（${moments[selected.attempt.acquiredAt]}）`}
              {selected.attempt.mistakes > 0 && `・お手つき ${selected.attempt.mistakes}回`}
            </dd>
          </div>
          {cardClue && <div><dt>決まり字の補助</dt><dd>取り札にも表示</dd></div>}
        </dl>
        </div>
      </div>}
    </dialog>
  </section>;
}

export function KimarijiGuide({ cards, images }: { cards: Card[]; images: boolean }) {
  const hero = cards.find(card => card.poem.cardNo === 18);
  const examples = [22, 3, 52].flatMap(number => cards.filter(card => card.poem.cardNo === number));
  const paired = examples.filter(card => card.length === 2);
  const [selected, setSelected] = useState<Card | null>(null);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const exampleButton = useRef<HTMLButtonElement>(null);
  const savedScroll = useRef(0);

  function openPoem(card: Card, button: HTMLButtonElement) {
    savedScroll.current = body.current?.scrollTop ?? 0;
    exampleButton.current = button;
    setSelected(card);
  }

  useLayoutEffect(() => {
    if (!dialog.current?.open || !body.current) return;
    if (selected) {
      body.current.scrollTop = 0;
      back.current?.focus({ preventScroll: true });
    } else {
      body.current.scrollTop = savedScroll.current;
      exampleButton.current?.focus({ preventScroll: true });
    }
  }, [selected]);

  return <>
    <button ref={trigger} class="karuta-guide-button" aria-haspopup="dialog" type="button"
      onClick={event => { if (dialog.current) showKarutaDialog(dialog.current, event.currentTarget); }}>
      <span class="karuta-guide-icon" aria-hidden="true">?</span><span>決まり字とは？</span>
    </button>
    <dialog class={selected ? "karuta-review-dialog friend-album-dialog" : "karuta-review-dialog"} ref={dialog} aria-labelledby={titleId}
      onCancel={onKarutaDialogCancel}
      onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }}
      onClose={() => {
        setSelected(null);
        savedScroll.current = 0;
        exampleButton.current = null;
        if (body.current) body.current.scrollTop = 0;
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div class="karuta-dialog-shell">
      <div class="karuta-review-dialog-header">
        <h3 id={titleId}>{selected ? `${selected.poem.cardNo}番の歌` : '決まり字とは？'}</h3>
        <button ref={back} type="button" autoFocus
          onClick={() => selected ? setSelected(null) : dismissKarutaDialog(dialog.current)}>{selected ? '戻る' : '閉じる'}</button>
      </div>
      <div ref={body} class="karuta-dialog-body karuta-guide-body kimariji-guide-body">
        <div hidden={selected !== null} class="karuta-guide-content">
        {hero && <>
          <p><strong>決まり字</strong>とは、歌を特定できる、上の句の最短の文字列です。</p>
          <button class="karuta-guide-hero" type="button" onClick={event => openPoem(hero, event.currentTarget)}>
            <span class="karuta-guide-hero-card"><CardFace card={hero} images={images} />
              <span class="karuta-guide-hero-number">{hero.poem.cardNo}番</span></span>
            <span class="karuta-guide-arrow" aria-hidden="true">←</span>
            <span class="karuta-guide-reading"><strong>{hero.prefix}</strong>{hero.poem.ku[0].slice(hero.prefix.length)}</span>
          </button>
          <p>「<strong>{hero.prefix}</strong>」だけで取れる札（一字決まり）。</p>
        </>}
        {paired.length === 2 && <p>「{paired[0].lines[0][0]}」で始まる歌は、「<strong>{paired[0].prefix}</strong>」「<strong>{paired[1].prefix}</strong>」まで聞くと見分けられます（二字決まり）。</p>}
        <ul class="karuta-guide-examples">
          {examples.map(card => <li key={card.poem.poemId}>
            <button class="karuta-guide-example" type="button" onClick={event => openPoem(card, event.currentTarget)}>
              <CardFace card={card} images={images} />
              <span><strong>{card.prefix}</strong> <small>{card.length}字</small></span>
              <span>{card.poem.cardNo}番</span>
              <span class="karuta-guide-example-opening">{card.poem.ku[0]}</span>
            </button>
          </li>)}
        </ul>
        </div>
        {selected && <div class="friend-guide-detail">
          <PoemDetailContent key={selected.poem.poemId} selected={selected}
            face={<CardFace key={selected.poem.poemId} card={selected} images={images} />}
            images={images} comparisonExamples={selected.length === 2 ? paired : []} />
        </div>}
      </div>
      </div>
    </dialog>
  </>;
}

export function TomofudaGuide({ cards, images }: { cards: Card[]; images: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const examples = [1, 79].flatMap(no => cards.filter(card => card.poem.cardNo === no));
  return <>
    <button ref={trigger} class="karuta-guide-button" aria-haspopup="dialog" type="button" onClick={event => { if (dialog.current) showKarutaDialog(dialog.current, event.currentTarget); }}>
      <span class="karuta-guide-icon" aria-hidden="true">?</span><span>友札とは？</span>
    </button>
    <dialog class="karuta-review-dialog" ref={dialog} aria-labelledby={titleId}
      onCancel={onKarutaDialogCancel}
      onClick={event => { if (event.target === event.currentTarget) dismissKarutaDialog(event.currentTarget); }}
      onClose={() => trigger.current?.focus({ preventScroll: true })}>
      <div class="karuta-dialog-shell">
        <div class="karuta-review-dialog-header">
          <h3 id={titleId}>友札とは？</h3>
          <button type="button" autoFocus onClick={() => dismissKarutaDialog(dialog.current)}>閉じる</button>
        </div>
        <div class="karuta-dialog-body karuta-guide-body">
          <p>出だしが似ている歌の札を、友札といいます。</p>
          {examples.length === 2 && <>
            <p>この二首は「あき」まで同じです。三文字目の「<strong>の</strong>」と「<strong>か</strong>」で札を見分けます。</p>
            <ul class="karuta-guide-examples karuta-guide-examples--pair">
              {examples.map(card => <li key={card.poem.poemId}>
                <CardFace card={card} images={images} />
                <span>{card.prefix.slice(0, -1)}<strong>{card.prefix.at(-1)}</strong>・{card.poem.cardNo}番</span>
              </li>)}
            </ul>
          </>}
        </div>
      </div>
    </dialog>
  </>;
}
