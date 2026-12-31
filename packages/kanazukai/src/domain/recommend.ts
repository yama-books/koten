import type { Event } from '@koten/shared/domain/event';
import { computeMastery } from '@koten/shared/domain/mastery/compute';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import { HIGH_ERROR_MIN_ATTEMPTS, HIGH_ERROR_RATE, RECENT_TROUBLE_DAYS, REVIEW_INTERVAL_DAYS } from '@koten/shared/domain/recommend/rules.v1';
import type { Word } from '../data/schema.ts';
import type { KanazukaiRuleId } from './rules.v1.ts';
import { groupOf, stageOf } from './stages.ts';

/** 選んだ理由。番号の小さいものから先に出す（設計書 §6.1）。 */
export type Reason = 'due' | 'weak-rule' | 'recent-trouble' | 'new' | 'not-recalled' | 'refresh';
const PRIORITY: Readonly<Record<Reason, number>> = { due: 0, 'weak-rule': 1, 'recent-trouble': 2, new: 3, 'not-recalled': 4, refresh: 5 };

export const REASON_TEXT: Readonly<Record<Reason, string>> = {
  due: 'そろそろ思い出すころです', 'weak-rule': 'まちがいが多い規則の語です', 'recent-trouble': '最近まちがえた語です',
  new: 'はじめての語です', 'not-recalled': '別の日にもう一度確かめます', refresh: '忘れていないか確かめます',
};

export type WordState = Readonly<{ word: Word; score: number; seen: boolean; troubled: boolean; reason: Reason }>;
export type RuleState = Readonly<{ ruleId: KanazukaiRuleId; words: readonly Word[]; reach: number; attempts: number; errors: number; weak: boolean }>;

const dayNumber = (localDate: string): number => Math.floor(Date.parse(`${localDate}T00:00:00Z`) / 86_400_000);
export const inOrder = (events: readonly Event[]): Event[] => [...events].sort((left, right) => left.localDate.localeCompare(right.localDate) || left.eventId.localeCompare(right.eventId));
const isTrouble = (event: Event | undefined): boolean => event?.outcome === 'incorrect' || event?.outcome === 'viewed';
const isRecall = (event: Event): boolean => event.outcome === 'correct' && event.effectiveMethod === 'free-input';

const usesRule = (word: Word, ruleId: KanazukaiRuleId): boolean => word.rules.some((rule) => groupOf(rule) === groupOf(ruleId));

/** 規則到達度＝その規則を使う語の習熟度の平均。まとめて見せる規則は1つに数える。保存せず、毎回記録から求める。 */
export function ruleStates(words: readonly Word[], events: readonly Event[]): RuleState[] {
  const { scores } = computeMastery(events);
  const ruleIds = [...new Set(words.flatMap(({ rules }) => rules.map(groupOf)))];
  return ruleIds.map((ruleId) => {
    const members = words.filter((word) => usesRule(word, ruleId));
    const ids = new Set(members.map(({ id }) => id));
    const answers = events.filter((event) => ids.has(event.itemKey) && event.kind === 'answer');
    // 診断で名指しされた規則だけを誤りに数える。複合語の誤答を、関係のない規則へ広げない。
    const errors = answers.filter((event) => event.outcome === 'incorrect' && event.analysisKeys?.some((key) => key.startsWith('rule:') && groupOf(key.slice(5) as KanazukaiRuleId) === ruleId)).length;
    const reach = members.reduce((sum, { id }) => sum + (scores[id] ?? 0), 0) / members.length;
    return { ruleId, words: members, reach, attempts: answers.length, errors, weak: answers.length >= HIGH_ERROR_MIN_ATTEMPTS && errors / answers.length >= HIGH_ERROR_RATE };
  });
}

export function wordStates(words: readonly Word[], events: readonly Event[], today: string): WordState[] {
  const { scores } = computeMastery(events);
  const weakRules = new Set(ruleStates(words, events).filter(({ weak }) => weak).map(({ ruleId }) => ruleId));
  const byWord = new Map<string, Event[]>();
  for (const event of inOrder(events)) byWord.set(event.itemKey, [...(byWord.get(event.itemKey) ?? []), event]);
  return words.map((word) => {
    const history = byWord.get(word.id) ?? [];
    const last = history.at(-1);
    const score = scores[word.id] ?? 0;
    const elapsed = last ? dayNumber(today) - dayNumber(last.localDate) : 0;
    const { color } = masteryDisplay(score);
    const interval = REVIEW_INTERVAL_DAYS[color === 'gray' ? 'red' : color];
    const recallDays = new Set(history.filter(isRecall).map(({ localDate }) => localDate)).size;
    const reason: Reason = !last ? 'new'
      : elapsed >= interval && recallDays < 2 ? 'due'
        : word.rules.some((ruleId) => weakRules.has(groupOf(ruleId))) ? 'weak-rule'
          : isTrouble(last) && elapsed <= RECENT_TROUBLE_DAYS ? 'recent-trouble'
            : recallDays < 2 ? 'not-recalled' : 'refresh';
    return { word, score, seen: last !== undefined, troubled: isTrouble(last), reason };
  });
}

export type Selection = Readonly<{ rule?: KanazukaiRuleId; category?: string; troubledOnly?: boolean }>;

/** 2回目からは、はじめての語をこの数までにし、残りを一度解いた語にする（KZ-17）。 */
export const NEW_WORDS_PER_SESSION = 5;

/**
 * 1回分の語を選ぶ。優先順に取ったあと、同じ規則が続かないように並べ替える（設計書 §9.5 の交互練習）。
 * はじめての語は、やさしい段階から、同じ段階では規則の少ない語から出す。
 */
export function chooseWords(states: readonly WordState[], selection: Selection, count: number, random: () => number): WordState[] {
  const pool = states.filter(({ word, troubled }) => (!selection.rule || usesRule(word, selection.rule))
    && (!selection.category || word.category === selection.category) && (!selection.troubledOnly || troubled));
  const sorted = pool.map((state) => ({ state, tie: random() }))
    .sort((left, right) => PRIORITY[left.state.reason] - PRIORITY[right.state.reason]
      || (left.state.reason === 'new' ? stageOf(left.state.word) - stageOf(right.state.word) || left.state.word.rules.length - right.state.word.rules.length : left.state.score - right.state.score)
      || left.tie - right.tie)
    .map(({ state }) => state);
  const limit = pool.some(({ seen }) => seen) ? NEW_WORDS_PER_SESSION : count;
  const fresh = sorted.filter(({ seen }) => !seen);
  const held = new Set(fresh.slice(limit));
  // 一度解いた語だけで埋まらないときは、控えたはじめての語で補う。
  const chosen = [...sorted.filter((state) => !held.has(state)), ...held].slice(0, count);
  return interleave(shuffle(chosen, random));
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

function interleave(items: readonly WordState[]): WordState[] {
  const rest = [...items];
  const result: WordState[] = [];
  while (rest.length > 0) {
    const previous = result.at(-1)?.word.rules.map(groupOf) ?? [];
    const next = rest.findIndex(({ word }) => !word.rules.some((ruleId) => previous.includes(groupOf(ruleId))));
    result.push(...rest.splice(Math.max(next, 0), 1));
  }
  return result;
}
