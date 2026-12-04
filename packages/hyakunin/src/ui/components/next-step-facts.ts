import type { Event } from '@koten/shared/domain/event';
import { computeMastery } from '@koten/shared/domain/mastery/compute';
import type { Evidence, PoemSupport } from '../../karuta/support-evidence.ts';
import type { KarutaDayFacts, MemoryStepFacts, NextStepInput } from './next-step.ts';

/**
 * Use the existing replay observer, not stored delta or integrated scores.
 * The memory engine records the first day at 90, not a new daily cap on every
 * subsequent day. The date comes from the memory caller's localDate.
 */
export function memoryNextStepFacts(events: readonly Event[], poemIds: readonly string[], localDate: string): ReadonlyMap<string, MemoryStepFacts> {
  const poems = new Set(poemIds);
  const reached = new Map<string, string>();
  const last = new Map<string, string>();
  const { scores } = computeMastery(events.filter(event => event.product === 'hyakunin' && poems.has(event.poemId)),
    (event, before) => {
      const day = last.get(event.itemKey);
      if (before >= 90 && day !== undefined && !reached.has(event.itemKey)) reached.set(event.itemKey, day);
      last.set(event.itemKey, event.localDate);
    });
  for (const [key, score] of Object.entries(scores)) {
    const day = last.get(key);
    if (score >= 90 && day !== undefined && !reached.has(key)) reached.set(key, day);
  }
  const daily = (key: string) => (scores[key] ?? 0) >= 90 && (scores[key] ?? 0) < 100 && reached.get(key) === localDate;
  return new Map(poemIds.map(id => {
    const text = id + ':text', author = id + ':author';
    return [id, { text: scores[text] ?? 0, author: scores[author] ?? 0, textDaily: daily(text), authorDaily: daily(author) }] as const;
  }));
}

/** A separate JST day; do not use the memory localDate for this. */
export function karutaNextStepDay(evidences: readonly Evidence[], todayJst: number): ReadonlyMap<string, KarutaDayFacts> {
  const days = new Map<string, KarutaDayFacts>();
  for (const evidence of evidences) {
    if (evidence.day !== todayJst) continue;
    const prior = days.get(evidence.poemId);
    days.set(evidence.poemId, {
      globalToday: Boolean(prior?.globalToday || (evidence.cls === 'global' && !evidence.error)),
      errorToday: Boolean(prior?.errorToday || evidence.error),
    });
  }
  return days;
}

/** One batch adapter for each result screen. Only pass successfully loaded records.
 * Both date bases remain explicit. Never fetch, save, or replace the scoring engine here.
 */
export function nextStepInputs(input: Readonly<{
  poemIds: readonly string[];
  events?: readonly Event[];
  evidences?: readonly Evidence[];
  support?: ReadonlyMap<string, PoemSupport>;
  localDate: string;
  todayJst: number;
}>): ReadonlyMap<string, NextStepInput> {
  const memory = input.events === undefined ? undefined : memoryNextStepFacts(input.events, input.poemIds, input.localDate);
  const days = input.evidences === undefined ? undefined : karutaNextStepDay(input.evidences, input.todayJst);
  return new Map(input.poemIds.map(id => {
    const state = input.support?.get(id);
    const mem = memory?.get(id);
    const day = days?.get(id) ?? (days ? { globalToday: false, errorToday: false } : undefined);
    return [id, { ...(mem && { memory: mem }), ...(state && { support: state }), ...(day && { karutaDay: day }) }] as const;
  }));
}
