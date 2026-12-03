import type { Ref } from 'preact';
import { useId } from 'preact/hooks';
import type { Card } from './engine.ts';
import { PoemDetailContent } from './FriendPoemDialog.tsx';
import { MissionCard } from './TomofudaQuestion.tsx';
import { StudyPreviewListV02 } from './StudyPresentationV02.tsx';
import { MiniPoemMastery } from './poem-mastery.tsx';

/** Read-only lesson introduction. Its owner supplies actual upcoming targets,
 * never a shuffled answer order. No assessment events or clock are started here.
 * Place in karuta/ when integrating; do not mount in a timed question. */
export function MissionStudyPreview({ targets, newNos, boardCount, onNext, onBack, headingRef, sectionRef }: {
  targets: readonly Card[]; newNos: readonly number[]; boardCount: number;
  onNext: () => void; onBack: () => void; headingRef?: Ref<HTMLHeadingElement>; sectionRef?: Ref<HTMLElement>;
}) {
  const heading = useId();
  const cards = [...new Map(targets.map(card => [card.poem.poemId, card])).values()];
  const newSet = new Set(newNos);
  if (!cards.length) return null;
  return <section ref={sectionRef} class="tomofuda friend-study-preview" aria-labelledby={heading}>
    <h2 id={heading} ref={headingRef} tabIndex={-1}>練習する歌</h2>
    <p class="friend-study-preview-count"><strong>{cards.length}首</strong>・取り札{boardCount}枚</p>
        <StudyPreviewListV02 entries={cards.map(card => ({
      id: card.poem.poemId, number: card.poem.cardNo, prefix: card.prefix,
      lower: card.poem.ku.slice(3).join('　'),
      marker: <><MiniPoemMastery poemId={card.poem.poemId} />{newSet.has(card.poem.cardNo) && <small>初めての歌</small>}</>,
      detail: <PoemDetailContent selected={card} face={<MissionCard card={card} />} comparisonExamples={[]} />,
    }))} />
    <div class="friend-actions friend-study-preview-actions">
      <button type="button" class="primary" onClick={onNext}>札を並べる</button>
      <button type="button" onClick={onBack}>戻る</button>
    </div>
  </section>;
}
