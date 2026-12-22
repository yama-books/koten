import type { Poem } from '../data/schema.ts';
import { readerKana } from './reader-pronunciation.ts';
import { newStudy, extendStudy, inspectStudy, closeStudy, pauseStudy, resumeStudy, finishStudy, reviewModes, standardReview, type ReviewMode, type Study, type StudySummary } from './study-support.ts';

export type Orientation = 'upright' | 'opposite' | 'quarter' | 'free';
export type StartMode = 'manual' | 'countdown' | 'immediate';
export type ReadingMode = 'full' | 'prefix' | 'instant';
export type Highlight = 'none' | 'reached' | 'visible' | 'after';
export type Settings = {
  count: number;
  speed: number;
  start: StartMode;
  memorize: number;
  orientation: Orientation;
  reading: ReadingMode;
  highlight: Highlight;
  lastOnly: boolean;
  cardClue: 'always' | 'memorize' | 'none';
  memorizeReview?: ReviewMode;
  readingClue: boolean;
  deal: boolean;
  limit: number;
};

export const defaults: Settings = {
  count: 10, speed: 400, start: 'manual', memorize: 10, orientation: 'upright',
  reading: 'full', highlight: 'reached', lastOnly: false, cardClue: 'none', readingClue: false, deal: true, limit: 0,
};

export const speedLimits = { fastest: 150, slowest: 800 } as const;

export const options = {
  count: [5, 10, 15, 20],
  memorize: [3, 5, 10, 15, 20, 30, 60], limit: [0, 5, 10, 20],
  start: ['manual', 'countdown', 'immediate'], orientation: ['upright', 'opposite', 'quarter', 'free'],
  reading: ['full', 'prefix', 'instant'], highlight: ['none', 'reached', 'visible', 'after'],
  cardClue: ['none', 'memorize', 'always'],
} as const;

export const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type Level = (typeof levels)[number];
export const characterFadeMs = 360;

const levelPresets = [
  [5, 800, 'upright', 'reached', null],
  [5, 800, 'upright', 'visible', null],
  [8, 800, 'upright', 'visible', null],
  [8, 800, 'upright', 'visible', 10_000],
  [8, 600, 'upright', 'visible', 10_000],
  [8, 600, 'upright', 'none', 5_000],
  [10, 600, 'upright', 'none', 5_000],
  [10, 600, 'opposite', 'none', 2_000],
  [12, 600, 'opposite', 'none', 2_000],
  [12, 400, 'opposite', 'none', 400],
] as const;

export function levelSettings(level: Level): Settings {
  const [count, speed, orientation, highlight] = levelPresets[level - 1];
  const cardClue = level === 1 ? 'always' : level <= 4 ? 'memorize' : 'none';
  const memorize = level <= 2 ? 10 : level <= 6 ? 15 : level === 7 ? 20 : 30;
  return { ...defaults, count, speed, orientation, highlight, cardClue, readingClue: level <= 2, start: 'countdown', memorize, memorizeReview: standardReview(level) };
}

export const lowerDelay = (level: Level): number | null => levelPresets[level - 1][4];
export const isLevel = (value: unknown): value is Level => levels.some(level => level === value);

export function readSettings(value: unknown, standardRecord = false): Settings {
  if (typeof value !== 'object' || value === null) return { ...defaults };
  const fields = value as Record<string, unknown>;
  const result = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Settings)[]) {
    const candidate = fields[key];
    let valid = typeof candidate === 'boolean';
    if (key === 'speed') {
      valid = typeof candidate === 'number' && Number.isInteger(candidate) &&
        candidate >= speedLimits.fastest && candidate <= speedLimits.slowest;
    } else if (key === 'count' && standardRecord) {
      valid = typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 1 && candidate <= 20;
    } else if (key in options) {
      valid = (options[key as keyof typeof options] as readonly unknown[]).includes(candidate);
    }
    if (valid) Object.assign(result, { [key]: candidate });
  }
  // 保存済みの「下の句のみ」「下の句から全文へ」は「あり」として読む（2026-12-04 半分の確認を撤廃）。
  if (reviewModes.some(mode => mode === fields.memorizeReview)) result.memorizeReview = fields.memorizeReview === 'off' ? 'off' : 'full';
  return result;
}

const segmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });

function units(value: string): string[] {
  return [...segmenter.segment(value.normalize('NFC'))].map(({ segment }) => segment);
}

export type Card = {
  poem: Poem;
  lines: string[][];
  lowerLines: string[][];
  lowerLength: number;
  reading: string[];
  prefix: string;
  historicalPrefix: string;
  fudaLines: string[];
  length: number;
};

// Current poem readings already normalize historical kana to their modern
// equivalents. For competitive comparison only, the long /o/ in p044
// shares the first two units of p060 and p095 (Japan Karuta Association,
// reader text, and Japan–Taiwan Exchange Association's kimariji table).
// This replacement is one-to-one, so the displayed boundaries stay aligned.
export function makeCards(poems: readonly Poem[]): Card[] {
  const sources = poems.map(poem => {
    const written = readerKana(poem.reading.modern.ku);
    const lines = written.slice(0, 3).map(units);
    const lowerLines = written.slice(3).map(units);
    const fudaLines = poem.reading.historical.ku.slice(3).flatMap(phrase => {
      const kana = units(phrase);
      if (kana.length <= 5) return [kana.join('')];
      const middle = Math.ceil(kana.length / 2);
      return [kana.slice(0, middle).join(''), kana.slice(middle).join('')];
    });
    // Preserve comparison units and historical event boundaries.
    const reading = poem.reading.modern.ku.slice(0, 3).flatMap(units);
    if (poem.poemId === 'p044') {
      if (reading[0] !== 'お' || reading[1] !== 'う') throw new Error('The p044 comparison rule needs review.');
      reading[1] = 'お';
    }
    return { poem, lines, reading, lowerLines, lowerLength: lowerLines.flat().length, fudaLines };
  });
  return sources.map(card => {
    const length = uniquePrefixLength(card.reading, sources.filter(other => other !== card).map(other => other.reading));
    if (length === null) throw new Error(`Ambiguous reading for ${card.poem.poemId}`);
    const historicalPrefix = units(card.poem.reading.historical.ku.slice(0, 3).join('')).slice(0, length).join('');
    return { ...card, length, prefix: card.lines.flat().slice(0, length).join(''), historicalPrefix };
  });
}

export function uniquePrefixLength(reading: readonly string[], others: readonly (readonly string[])[]): number | null {
  for (let length = 1; length <= reading.length; length++) {
    if (!others.some(other => reading.slice(0, length).every((unit, index) => other[index] === unit))) return length;
  }
  return null;
}

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export type Slot = { card: Card; angle: number };
export type Round = {
  id: string; slots: Slot[]; questions: Card[]; settings: Settings; range: string; level?: Level; rated: boolean;
  mission?: true;
  hintIds?: readonly string[];
};
export type Outcome = 'taken' | 'skipped' | 'timeout' | 'aborted' | 'revealed';
export const acquisitionStages = ['upper', 'waiting', 'lower', 'complete', 'none'] as const;
export type AcquisitionStage = (typeof acquisitionStages)[number];
export type Attempt = {
  id: string;
  roundId: string;
  poemId: string;
  ordinal: number;
  outcome: Outcome;
  mistakes: number;
  firstCorrect: boolean;
  shown: number;
  /**
   * 記録した時点で読めた上の句の文字数（`readableUpper`）。`shown` はフェード中の 1 文字を含みうる。
   * 2026-11-29 より前の記録は持たない（補助習熟度の判定では、そのとき `shown` を使う）。
   */
  readable?: number;
  fixedLength: number;
  fieldLength: number | null;
  remaining: number;
  elapsed: number | null;
  afterPrefix: number | null;
  level?: Level;
  usedHint?: true;
  acquiredAt?: AcquisitionStage;
  lowerStartedBy?: 'manual' | 'automatic';
  roundSize?: number;
  rated?: true;
  clearedWith?: string;
  studySupport?: StudySummary;
  date: string;
};
export type Phase = 'dealing' | 'memorize' | 'question' | 'feedback' | 'paused' | 'results';
type ResumePhase = Exclude<Phase, 'paused' | 'results'>;
type ReadingStage = Exclude<AcquisitionStage, 'none'>;
export type Game = {
  round: Round;
  phase: Phase;
  index: number;
  generation: number;
  attempts: Attempt[];
  shown: number;
  started: number | null;
  prefixAt: number | null;
  lastShown: number | null;
  mistakes: number;
  wrongSlot: string | null;
  readingStage: ReadingStage;
  lowerShown: number;
  lowerStartedBy: Attempt['lowerStartedBy'];
  settled: { upper: number; lower: number } | null;
  fadeMs: number;
  cooldown: number;
  due: number | null;
  timingValid: boolean;
  resume: ResumePhase | null;
  timeLeft: number | null;
  study?: Study;
  studySupport?: StudySummary;
};

export const dealDuration = (count: number) => 220 + 50 * (count - 1);
export const promptLength = (card: Card, mode: ReadingMode) => mode === 'full' ? card.reading.length : card.length;

export function angleFor(orientation: Orientation, random: () => number): number {
  if (orientation === 'upright') return 0;
  if (orientation === 'opposite') return Math.floor(random() * 2) * 180;
  if (orientation === 'quarter') return Math.floor(random() * 4) * 90;
  return Math.floor(random() * 360);
}

export function createGame(cards: readonly Card[], settings: Settings, range: string, id: string,
  random: () => number, now: number, reduceMotion: boolean, level?: Level,
  promotion?: { previousPoems: ReadonlySet<string> }): Game {
  const unique = [...new Map(cards.map(card => [card.poem.poemId, card])).values()];
  const candidates = shuffled(unique, random);
  const rated = level !== undefined && promotion !== undefined && candidates.length >= Math.max(settings.count, 6);
  const previous = rated ? promotion.previousPoems : new Set<string>();
  const freshNeeded = previous.size === 0 ? 0 : Math.max(0, 6 - previous.size);
  const fresh = candidates.filter(card => !previous.has(card.poem.poemId)).slice(0, freshNeeded);
  const selection = fresh.length === 0 ? candidates.slice(0, settings.count)
    : shuffled([...fresh, ...candidates.filter(card => !fresh.includes(card))].slice(0, settings.count), random);
  if (selection.length === 0) throw new Error('A round requires a card.');
  const questions = shuffled(selection, random);
  const last = questions.at(-1)!;
  if (fresh.includes(last)) {
    const priorIndex = questions.findIndex(card => !fresh.includes(card));
    if (priorIndex >= 0) [questions[priorIndex], questions[questions.length - 1]] = [last, questions[priorIndex]];
  }
  const round = {
    id, range, level, rated, settings: { ...settings }, questions,
    slots: selection.map(card => ({ card, angle: angleFor(settings.orientation, random) })),
    ...(level === 4 && { hintIds: shuffled(selection, random).slice(0, Math.floor(selection.length / 2)).map(card => card.poem.poemId) }),
  };
  return startDealing(initialGame(round), now, reduceMotion);
}

function initialGame(round: Round): Game {
  return {
    round, phase: 'dealing', index: 0, generation: 0, attempts: [], shown: 0, started: null, prefixAt: null,
    lastShown: null, mistakes: 0, wrongSlot: null, readingStage: 'upper', lowerShown: 0, lowerStartedBy: undefined, settled: null,
    fadeMs: 0, cooldown: 0, due: null,
    timingValid: true, resume: null, timeLeft: null,
  };
}

export function createMissionQuestion(board: Card[], target: Card, id: string, now: number, memorize = false, preparation?: { seconds: number; policy: ReviewMode }, reduceMotion = true, deal = false): Game {
  if (!board.includes(target)) throw new Error('The target must be on the board.');
  return startDealing(initialGame({
    id, range: 'selection', questions: [target], slots: board.map(card => ({ card, angle: 0 })),
    settings: { ...defaults, speed: 560, start: memorize ? 'manual' : preparation ? 'countdown' : 'immediate',
      ...(preparation && { memorize: preparation.seconds, memorizeReview: preparation.policy }),
      cardClue: memorize ? 'memorize' : 'none', deal },
    mission: true, rated: false,
  }), now, reduceMotion);
}

export function showsCardClue(game: Game): boolean {
  const { cardClue, start } = game.round.settings;
  return cardClue === 'always' || (cardClue === 'memorize' && start !== 'immediate' && game.generation === 0);
}

function usesLayeredReading(round: Round): boolean {
  return round.level !== undefined || round.mission === true;
}

/** Rounds with the player's own settings read the lower verse as well, a breath after the whole upper one (2026-12-23). */
export const LOWER_PAUSE_MS = 1000;
export const readsLower = (round: Round) => !usesLayeredReading(round) && round.settings.reading === 'full';
/** The answer time starts once everything has been read. */
const afterReading = (round: Round, now: number) =>
  !usesLayeredReading(round) && round.settings.limit > 0 ? now + round.settings.limit * 1000 : null;

export function readableUpper(game: Game, now: number): number {
  const fading = game.readingStage === 'upper' && game.lastShown !== null && now < game.lastShown + game.fadeMs;
  return Math.max(0, game.shown - Number(fading));
}

export function startDealing(game: Game, now: number, reduceMotion: boolean): Game {
  const initial: Game = { ...game, phase: 'dealing', due: null, study: undefined, studySupport: undefined, fadeMs: reduceMotion ? 0 : characterFadeMs };
  return game.round.settings.deal && !reduceMotion
    ? { ...initial, due: now + dealDuration(game.round.slots.length) }
    : afterDeal(initial, now);
}

function beginQuestion(game: Game, now: number, studyFinishedAt = now): Game {
  const support = game.study ? finishStudy(game.study, studyFinishedAt) : game.studySupport;
  const round = game.study && support && !support.eligible ? { ...game.round, rated: false } : game.round;
  return { ...game, round, study: undefined, studySupport: support, phase: 'question', generation: game.generation + 1, shown: 0, started: null, prefixAt: null,
    lastShown: null, cooldown: 0, wrongSlot: null, readingStage: 'upper', lowerShown: 0, lowerStartedBy: undefined, settled: null,
    due: usesLayeredReading(game.round) ? now : null };
}

function afterDeal(game: Game, now: number): Game {
  const { start, memorize } = game.round.settings;
  if (start === 'immediate') return beginQuestion(game, now);
  const study = game.round.mission && !game.round.settings.memorizeReview ? undefined : newStudy(now, start === 'countdown' ? memorize * 1000 : null);
  return { ...game, study, phase: 'memorize', due: start === 'countdown' ? now + memorize * 1000 : null };
}

export function currentCard(state: Game): Card {
  return state.round.questions[state.index];
}

export function reveal(game: Game, now: number): Game {
  if (game.phase !== 'question') return game;
  const { reading, speed } = game.round.settings;
  const card = currentCard(game);
  const total = promptLength(card, reading);
  if (game.shown >= total) return game;
  const shown = reading === 'instant' ? total : game.shown + 1;
  const timingValid = game.timingValid && (game.lastShown === null || now - game.lastShown <= speed + 100);
  return {
    ...game, shown, started: game.started ?? now, prefixAt: shown >= card.length ? game.prefixAt ?? now : null,
    lastShown: now, timingValid, ...(shown === total && readsLower(game.round) && { readingStage: 'waiting' as const }),
    due: usesLayeredReading(game.round) ? now + (shown < total ? speed : game.fadeMs)
      : shown < total ? null : readsLower(game.round) ? now + LOWER_PAUSE_MS : afterReading(game.round, now),
  };
}

function startLower(game: Game, now: number, method: NonNullable<Attempt['lowerStartedBy']>): Game {
  return { ...game, readingStage: 'lower', lowerShown: 1, lowerStartedBy: method, due: now + game.round.settings.speed };
}

function readNext(game: Game, now: number, level: Level | undefined): Game {
  if (game.readingStage === 'upper') {
    if (game.shown < promptLength(currentCard(game), game.round.settings.reading)) {
      const next = reveal(game, now);
      return next.due === now ? readNext(next, now, level) : next;
    }
    const delay = level === undefined ? null : lowerDelay(level);
    return { ...game, readingStage: 'waiting', due: delay === null ? null : (game.due ?? now) + delay };
  }
  if (game.readingStage === 'waiting') return startLower(game, now, 'automatic');
  if (game.lowerShown >= currentCard(game).lowerLength) return { ...game, readingStage: 'complete', due: afterReading(game.round, now) };
  const lowerShown = game.lowerShown + 1;
  const delay = lowerShown === currentCard(game).lowerLength ? game.fadeMs : game.round.settings.speed;
  return { ...game, lowerShown, readingStage: delay === 0 ? 'complete' : 'lower', due: delay === 0 ? afterReading(game.round, now) : now + delay };
}

/** Whether the timer moves the reading on; otherwise it ends the answer time. */
const readingOn = (game: Game) => usesLayeredReading(game.round) || game.readingStage === 'waiting' || game.readingStage === 'lower';

function resolve(game: Game, outcome: Outcome, now: number, date: string): Game {
  const card = currentCard(game);
  const available = remainingCards(game);
  const { level, rated, slots } = game.round;
  const timingValid = outcome === 'taken' && game.timingValid && !game.lowerStartedBy;
  const attempt: Attempt = {
    id: `${game.round.id}:${game.index}`, roundId: game.round.id, poemId: card.poem.poemId,
    ordinal: game.index, outcome, mistakes: game.mistakes, firstCorrect: outcome === 'taken' && game.mistakes === 0,
    shown: game.shown, readable: readableUpper(game, now), fixedLength: card.length,
    fieldLength: uniquePrefixLength(card.reading, available.filter(other => other !== card).map(other => other.reading)),
    remaining: available.length,
    elapsed: timingValid && game.started !== null ? now - game.started : null,
    afterPrefix: timingValid && game.prefixAt !== null ? now - game.prefixAt : null, date,
    ...(level !== undefined && { level }),
    ...(game.studySupport && { studySupport: game.studySupport }),
    ...(game.lowerStartedBy && { usedHint: true as const }),
    ...(level !== undefined && {
      acquiredAt: outcome === 'taken' ? game.readingStage : 'none',
      ...(game.lowerStartedBy && { lowerStartedBy: game.lowerStartedBy }),
      roundSize: slots.length,
      ...(rated && { rated: true as const }),
    }),
  };
  return { ...game, phase: outcome === 'aborted' ? 'results' : 'feedback',
    attempts: [...game.attempts, attempt], due: outcome === 'aborted' ? null : now + 800 };
}

export function remainingCards(game: Game): Card[] {
  const resolved = new Set(game.attempts.map(attempt => attempt.poemId));
  return game.round.slots.map(slot => slot.card).filter(card => !resolved.has(card.poem.poemId));
}

export type Action =
  | { type: 'timer' | 'start' | 'pause' | 'resume' | 'recheck' | 'hint' | 'skip' | 'answer' | 'abort'; now: number; date: string }
  | { type: 'tap'; now: number; date: string; poemId: string }
  | { type: 'extend' | 'close-study'; now: number; date: string }
  | { type: 'inspect-study'; now: number; date: string; poemId: string; reveal?: boolean };

export function advance(game: Game, action: Action): Game {
  const { now, date, type } = action;
  const { level } = game.round;
  if (game.phase === 'results') return game;
  if (type === 'extend' || type === 'inspect-study' || type === 'close-study') {
    if (game.phase !== 'memorize' || !game.study) return game;
    if (type === 'inspect-study' && !game.round.slots.some(slot => slot.card.poem.poemId === action.poemId)) return game;
    const study = type === 'inspect-study' ? inspectStudy(game.study, now, action.poemId, game.round.settings.memorizeReview ?? 'full', action.reveal)
      : type === 'extend' ? extendStudy(game.study, now) : closeStudy(game.study, now);
    return study === game.study ? game : { ...game, study, due: study.due };
  }
  if (game.study?.inspected && (type === 'start' || type === 'timer')) return game;
  if (game.study && game.phase === 'memorize' && type === 'start' && game.due !== null && now >= game.due) return beginQuestion(game, now, game.due);

  if (type === 'abort') {
    const inQuestion = game.phase === 'question' || game.resume === 'question' ||
      (!game.timingValid && game.generation > 0 && (game.phase === 'memorize' || game.resume === 'memorize'));
    return inQuestion ? resolve(game, 'aborted', now, date) : { ...game, phase: 'results', due: null };
  }

  if (type === 'pause' && game.phase !== 'paused') {
    const study = game.study ? pauseStudy(game.study, now) : undefined;
    return { ...game, study, phase: 'paused', resume: game.phase,
      timeLeft: study ? study.left : game.due === null ? null : Math.max(0, game.due - now), due: null };
  }

  if (game.phase === 'paused') {
    if (type === 'recheck' && game.resume === 'memorize' && game.study) {
      const study = resumeStudy(game.study, now);
      return { ...game, study, phase: 'memorize', resume: null, due: study.due };
    }
    if (type === 'recheck' && (game.resume === 'question' || game.resume === 'memorize')) {
      if (level !== undefined && game.resume === 'question') return { ...game, phase: 'memorize', timingValid: false };
      return { ...game, phase: 'memorize', resume: null, shown: 0, timingValid: false };
    }
    if (type !== 'resume') return game;
    if (game.resume === 'dealing') return afterDeal(game, now);
    if (game.resume === 'question') {
      if (level === undefined) return beginQuestion({ ...game, resume: null, timingValid: false }, now);
      return resumeReading(game, now);
    }
    const study = game.study ? resumeStudy(game.study, now) : undefined;
    return { ...game, study, phase: game.resume ?? 'memorize', resume: null, due: study ? study.due : game.timeLeft === null ? null : now + game.timeLeft };
  }

  if (type === 'timer' && game.due !== null && now >= game.due) {
    if (game.phase === 'dealing') return afterDeal(game, now);
    if (game.phase === 'memorize') return beginQuestion(game, now, game.due);
    if (game.phase === 'question') return readingOn(game) ? readNext(game, now, level) : resolve(game, 'timeout', now, date);
    if (game.phase === 'feedback') {
      if (game.index + 1 === game.round.questions.length) return { ...game, phase: 'results', due: null };
      return beginQuestion({ ...game, index: game.index + 1, mistakes: 0, timingValid: true }, now);
    }
  }

  if (game.phase === 'memorize' && type === 'start') {
    return game.resume === 'question' ? resumeReading(game, now) : beginQuestion(game, now);
  }
  if (game.phase !== 'question' || game.shown === 0) return game;
  if (type === 'hint' && usesLayeredReading(game.round) && (level === undefined || lowerDelay(level) === null) && game.readingStage === 'waiting') {
    return startLower(game, now, 'manual');
  }
  if (type === 'skip' || type === 'tap' || type === 'answer') {
    if (game.due !== null && now >= game.due) {
      if (!readingOn(game)) return resolve(game, 'timeout', now, date);
      const finishingUpper = game.readingStage === 'upper' && game.shown === promptLength(currentCard(game), game.round.settings.reading);
      const finishingLower = game.readingStage === 'lower' && game.lowerShown === currentCard(game).lowerLength;
      if (finishingUpper || finishingLower || game.readingStage === 'waiting') {
        game = readNext(game, finishingUpper ? game.due : now, level);
        if (finishingUpper && game.due !== null && now >= game.due) game = readNext(game, now, level);
      }
    }
    if (type === 'answer') return usesLayeredReading(game.round) && game.readingStage === 'complete' ? resolve(game, 'revealed', now, date) : game;
    if (action.type === 'skip') return resolve(game, 'skipped', now, date);
    if (action.type !== 'tap') return game;
    if (now < game.cooldown || !remainingCards(game).some(card => card.poem.poemId === action.poemId)) return game;
    if (action.poemId === currentCard(game).poem.poemId) return resolve(game, 'taken', now, date);
    return { ...game, mistakes: game.mistakes + 1, wrongSlot: action.poemId, cooldown: now + 250 };
  }
  return game;
}

function resumeReading(game: Game, now: number): Game {
  return { ...game, phase: 'question', resume: null, timeLeft: null, timingValid: false, cooldown: 0,
    settled: { upper: game.shown, lower: game.lowerShown },
    due: game.timeLeft === null ? null : now + game.timeLeft };
}

export function score(attempts: readonly Attempt[]) {
  const answered = attempts.filter(attempt => attempt.outcome !== 'aborted');
  const acquired = answered.filter(attempt => attempt.outcome === 'taken');
  const first = acquired.filter(attempt => attempt.firstCorrect);
  const times = first.flatMap(attempt => attempt.elapsed === null ? [] : [attempt.elapsed]).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const median = times.length === 0 ? null : (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2;
  return { taken: acquired.length, total: answered.length, first: first.length, median,
    mistakes: attempts.reduce((sum, attempt) => sum + attempt.mistakes, 0) };
}
