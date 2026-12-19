import type { Card } from './engine.ts';
import { cardImage, imageCardsEnabled } from './cards.ts';

export type TakenRow = { key: string; label: string; cards: Card[]; mine?: boolean };

/** 対戦で取った札を、取った順に正位置で並べ、枚数を添える（利用者指示・2026-12-20）。 */
export function TakenPile({ rows }: { rows: TakenRow[] }) {
  return <section class="karuta-taken" aria-label="取った札">
    {rows.map(({ key, label, cards, mine }) => <div class="karuta-taken-row" key={key} data-mine={mine || undefined}>
      <p class="karuta-taken-heading">{label}<strong>{cards.length}</strong>枚</p>
      {cards.length === 0 ? <p class="karuta-taken-empty">まだありません</p>
        : <ol class="karuta-taken-cards">{cards.map((card) => <li key={card.poem.poemId} data-poem-id={card.poem.poemId}
          aria-label={card.fudaLines.join('')}>
          {imageCardsEnabled ? <img src={cardImage(card)} alt="" draggable={false} />
            : <span aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
        </li>)}</ol>}
    </div>)}
  </section>;
}

/** 取られた順を覚える。盤面の札の並びが変わったら（再戦など）最初から数え直す。 */
export function takenOrder(previous: string[], taken: string[]): string[] {
  const now = new Set(taken);
  const kept = previous.filter((id) => now.has(id));
  return [...kept, ...taken.filter((id) => !kept.includes(id))];
}
