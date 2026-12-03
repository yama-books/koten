import type { Poem } from '../data/schema.ts';
import type { DraftV03 } from '../domain/resume-v03.ts';
import { makeCards, type Game } from './engine.ts';
import { imageCardsEnabled, prepareCardSet, prepareCards } from './cards.ts';
import { readRecords } from './records.ts';
import { readMissionEvents } from './tomofuda-records.ts';
import { restoreRecallV03, restorePracticeV03, restoreMissionV03 } from './resume-adapters-v03.ts';
export type PreparedKarutaResumeV03 =
  | { kind: 'recall'; recall: ReturnType<typeof restoreRecallV03> }
  | { kind: 'practice'; game: Game; images: boolean }
  | { kind: 'mission'; run: ReturnType<typeof restoreMissionV03>; events: Awaited<ReturnType<typeof readMissionEvents>> };
export async function prepareKarutaResumeV03(draft: Exclude<DraftV03, { kind: 'learning' }>, poems: readonly Poem[], missionEnabled: boolean, loadImages: boolean): Promise<PreparedKarutaResumeV03> {
  const cards = makeCards(poems);
  if (draft.kind === 'recall') return { kind: 'recall', recall: restoreRecallV03(draft, cards) };
  if (draft.kind === 'practice') {
    const game = restorePracticeV03(draft, cards, (await readRecords()).practice);
    if (loadImages) await prepareCards(game.round, draft.images);
    return { kind: 'practice', game, images: draft.images };
  }
  if (!missionEnabled) throw new Error('Mission is unavailable in this edition.');
  const events = await readMissionEvents();
  const run = restoreMissionV03(draft, events);
  if (loadImages) {
    const byNo = new Map(cards.map(card => [card.poem.cardNo, card]));
    await prepareCardSet(run.mission.boardNos.flatMap(no => byNo.get(no) ?? []), imageCardsEnabled);
  }
  return { kind: 'mission', run, events };
}
