import { validDraftV03, type RecallDraftV03, type PracticeDraftV03, type MissionDraftV03 } from '../domain/resume-v03.ts';
import { isLevel, readSettings, type Card, type Game, type Settings } from './engine.ts';
import type { PracticeRecord } from './records.ts';
import { curriculumVersion, readingVersion, missionById, type Mission, type MissionEvent } from './tomofuda-model.ts';

const cardId = (card: Card) => card.poem.poemId;
function requireCards(cards: readonly Card[], ids: readonly string[]) {
  const byId = new Map(cards.map(card => [cardId(card), card]));
  return ids.map(id => {
    const card = byId.get(id);
    if (!card) throw new Error('A suspended card is missing.');
    return card;
  });
}
export function captureRecallV03(input: {
  pool: readonly Card[]; deck: readonly Card[]; end: number; originalCount: number;
  position: number; batchSize: number; direction: RecallDraftV03['direction'];
  previewFirst: boolean; previewing: boolean; writing: boolean; hasUnsavedRating: boolean;
}): RecallDraftV03 {
  if (input.writing || input.hasUnsavedRating) throw new Error('Save the current rating first.');
  const draft: RecallDraftV03 = { kind: 'recall', pool: input.pool.map(cardId), deck: input.deck.map(cardId),
    end: input.end, originalCount: input.originalCount, position: input.position, batchSize: input.batchSize,
    direction: input.direction, previewFirst: input.previewFirst, previewing: input.previewing };
  if (!validDraftV03(draft)) throw new Error('Invalid recall state.');
  return draft;
}
export function restoreRecallV03(draft: RecallDraftV03, cards: readonly Card[]) {
  if (!validDraftV03(draft)) throw new Error('Invalid recall draft.');
  return {
    batch: { cards: requireCards(cards, draft.pool), end: draft.end },
    deck: requireCards(cards, draft.deck), originalCount: draft.originalCount, position: draft.position,
    batchSize: draft.batchSize, direction: draft.direction, previewFirst: draft.previewFirst,
    previewing: draft.previewing, saved: draft.position, revealed: false, finished: false,
  };
}

// Long suspension of a ranked/timed game is only offered at an unexposed
// question boundary. A partly read question can be paused in memory or ended.
// Do not erase inspection history or create a new qualifying attempt from
// an answer the learner has already seen.
export function canSuspendPracticeV03(game: Game | null, busy: boolean): boolean {
  if (!game || busy || game.round.mission || game.attempts.length >= game.round.questions.length) return false;
  const phase = game.phase === 'paused' ? game.resume : game.phase;
  return phase === 'dealing' || phase === 'feedback' ||
    (phase === 'memorize' && game.generation === 0 && !game.study?.inspected &&
      (game.study?.extensions ?? 0) === 0 && !game.studySupport &&
      (!game.study || game.study.views.length === 0));
}
function committedAttempts(draft: PracticeDraftV03, records: readonly PracticeRecord[]): PracticeRecord[] {
  const same = records.filter(row => row.roundId === draft.roundId);
  if (same.length !== draft.committedIds.length) throw new Error('Practice records changed; do not replay an attempt.');
  return draft.committedIds.map((id, ordinal) => {
    const row = same.find(record => record.id === id);
    if (!row || row.ordinal !== ordinal || row.poemId !== draft.questions[ordinal] || row.outcome === 'aborted')
      throw new Error('Practice record missing or inconsistent.');
    return row;
  });
}
export function capturePracticeV03(game: Game, images: boolean, records: readonly PracticeRecord[], busy: boolean): PracticeDraftV03 {
  if (!canSuspendPracticeV03(game, busy)) throw new Error('Suspend at a safe question boundary.');
  const draft: PracticeDraftV03 = { kind: 'practice', roundId: game.round.id, range: game.round.range,
    settings: { ...game.round.settings }, level: game.round.level,
    slots: game.round.slots.map(slot => ({ poemId: cardId(slot.card), angle: slot.angle })),
    questions: game.round.questions.map(cardId), committedIds: game.attempts.map(attempt => attempt.id),
    ...(game.round.hintIds && { hintIds: [...game.round.hintIds] }), images };
  if (!validDraftV03(draft)) throw new Error('Invalid practice state.');
  committedAttempts(draft, records);
  return draft;
}
function exactSettings(draft: PracticeDraftV03): Settings {
  const validated = readSettings(draft.settings, draft.level !== undefined);
  const original = draft.settings as Record<string, unknown>;
  const normalized = validated as Record<string, unknown>;
  if (Object.keys(original).length !== Object.keys(normalized).length ||
    Object.keys(normalized).some(key => original[key] !== normalized[key])) throw new Error('Practice settings changed.');
  return validated;
}
/** Pass the returned inactive game into the existing prepare(game, images)
 * path. It starts dealing and clocks only after assets load. Never re-emit
 * attempts: the existing apply() only writes newly appended attempts. */
export function restorePracticeV03(draft: PracticeDraftV03, cards: readonly Card[], records: readonly PracticeRecord[]): Game {
  if (!validDraftV03(draft)) throw new Error('Invalid practice draft.');
  const attempts = committedAttempts(draft, records);
  const questions = requireCards(cards, draft.questions);
  const slotCards = requireCards(cards, draft.slots.map(slot => slot.poemId));
  const settings = exactSettings(draft);
  return {
    round: { id: draft.roundId, range: draft.range, settings, rated: false,
      ...(isLevel(draft.level) && { level: draft.level }),
      slots: slotCards.map((card, i) => ({ card, angle: draft.slots[i].angle })), questions,
      ...(draft.hintIds && { hintIds: [...draft.hintIds] }) },
    phase: 'dealing', index: attempts.length, generation: attempts.length,
    attempts, shown: 0, started: null, prefixAt: null, lastShown: null,
    mistakes: 0, wrongSlot: null, readingStage: 'upper', lowerShown: 0, lowerStartedBy: undefined,
    settled: null, fadeMs: 0, cooldown: 0, due: null, timingValid: false, resume: null, timeLeft: null,
  };
}
type MissionRun = { id: string; mission: Mission; mode: 'lesson' | 'shortcut' | 'review';
  exam?: boolean; variant?: string; recent: MissionEvent[]; recoveredAt: number; recoveries: number };
/** Lesson continuation is replanned from the authoritative event ledger.
 * Preserve runId to preserve the existing after-introduction evidence rule.
 * Review, shortcut and active exams have no durable-resume promise yet. */
export function canSuspendMissionV03(run: MissionRun | undefined, safeBoundary: boolean, busy: boolean): boolean {
  return Boolean(run && safeBoundary && !busy && run.mode === 'lesson' && run.exam !== true && !run.variant);
}
export function captureMissionV03(run: MissionRun, events: readonly MissionEvent[], safeBoundary: boolean, busy: boolean): MissionDraftV03 {
  if (!canSuspendMissionV03(run, safeBoundary, busy)) throw new Error('This mission cannot be resumed safely.');
  const draft: MissionDraftV03 = { kind: 'mission', missionId: run.mission.id, runId: run.id,
    curriculum: curriculumVersion, reading: readingVersion, recentIds: run.recent.map(row => row.id),
    recoveredAt: run.recoveredAt, recoveries: run.recoveries, ...(run.exam === false && { exam: false as const }) };
  restoreMissionV03(draft, events);
  return draft;
}
export function restoreMissionV03(draft: MissionDraftV03, events: readonly MissionEvent[]) {
  if (!validDraftV03(draft) || draft.curriculum !== curriculumVersion || draft.reading !== readingVersion)
    throw new Error('The suspended mission is from a different curriculum.');
  const mission = missionById.get(draft.missionId);
  if (!mission) throw new Error('Mission not found.');
  const same = events.filter(row => row.runId === draft.runId);
  if (same.length !== draft.recentIds.length) throw new Error('Mission records changed.');
  const recent = draft.recentIds.map(id => {
    const row = same.find(event => event.id === id);
    if (!row || row.missionId !== mission.id || row.role === 'exam') throw new Error('Mission record missing or incompatible.');
    return row;
  });
  return { id: draft.runId, mission, mode: 'lesson' as const,
    ...(draft.exam === false && { exam: false as const }), queue: [] as { mission: Mission; no: number }[],
    recent, recoveredAt: draft.recoveredAt, recoveries: draft.recoveries };
}
