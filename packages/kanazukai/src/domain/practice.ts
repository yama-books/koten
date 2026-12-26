import type { Event, EventMethod } from '@koten/shared/domain/event';
import { INCORRECT_DECREMENT, MASTERY_RULES, MASTERY_RULES_VERSION } from '@koten/shared/domain/mastery/rules.v1';
import type { Word } from '../data/schema.ts';
import type { Diagnosis } from './diagnose.ts';

export const KANA_APP_VERSION = '0.1.0';
/** 1回の問題数。百人一首練習帳と同じ10問にそろえる（設計書 §7.3 の20問から再裁定）。 */
export const QUESTIONS_PER_SESSION = 10;

export type HintStep = 'gloss' | 'kanji' | 'rule';

/** 漢字の無い語（をかし、らむ など）では、漢字の段を飛ばす。 */
export function hintStepsFor(word: Word): readonly HintStep[] {
  return word.kanji === null ? ['gloss', 'rule'] : ['gloss', 'kanji', 'rule'];
}

/** 使ったヒントの数を、共有の習熟度計算が知っている方式へ読み替える（設計書 §7.2）。 */
export function methodForHints(hintsUsed: number, ruleShown: boolean): EventMethod {
  if (hintsUsed === 0) return 'free-input';
  return hintsUsed === 1 && !ruleShown ? 'kanji-to-kana' : 'choice';
}

export type EventInput = Readonly<{
  word: Word; sessionId: string; eventId: string; localDate: string; dataVersion: number; hintsUsed: number; repeat: boolean;
}> & (Readonly<{ result: 'correct' }> | Readonly<{ result: 'viewed' }> | Readonly<{ result: 'incorrect'; diagnosis: Diagnosis }>);

export function buildEvent(input: EventInput): Event {
  const { word, hintsUsed } = input;
  const ruleShown = hintsUsed >= hintStepsFor(word).length;
  // ヒントを使った後の誤答は、段数によらず一律 −3 とする（設計書 §6）。
  const method: EventMethod = input.result === 'viewed' ? 'view'
    : input.result === 'incorrect' && hintsUsed > 0 ? 'choice' : methodForHints(hintsUsed, ruleShown);
  const delta = input.result === 'incorrect' ? -INCORRECT_DECREMENT[method] : MASTERY_RULES[method].increment;
  return {
    eventId: input.eventId, product: 'kanazukai', poemId: word.id, questionId: word.id, sessionId: input.sessionId, itemKey: word.id,
    kind: input.result === 'viewed' ? 'view' : 'answer', method: input.result === 'viewed' ? 'view' : 'free-input', outcome: input.result,
    hintUsed: hintsUsed > 0, effectiveMethod: method, delta,
    ...(input.result === 'incorrect' ? { analysisKeys: [`type:${input.diagnosis.kind}`, ...input.diagnosis.rules.map((ruleId) => `rule:${ruleId}`)] } : {}),
    localDate: input.localDate, sameSessionRepeat: input.repeat,
    appVersion: KANA_APP_VERSION, dataVersion: input.dataVersion, masteryRulesVersion: MASTERY_RULES_VERSION,
  };
}

/** 記録の並びは日付と番号で決める。解いた時刻は残さない（憲章 第8条）。 */
export function eventIdFor(localDate: string, events: readonly Event[], random: string): string {
  const used = events.filter((event) => event.localDate === localDate).length;
  return `${localDate}-${String(used + 1).padStart(5, '0')}-${random}`;
}

export function localDateOf(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
