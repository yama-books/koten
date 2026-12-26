import type { Event } from '@koten/shared/domain/event';
import { MASTERY_RULES } from '@koten/shared/domain/mastery/rules.v1';

/**
 * 読み込みと同期で外から入る記録を確かめる。
 * 知らない方式や壊れた日付が1件でも混ざると、習熟度の計算が止まるか、ずれるためである。
 */
export function isKanaEvent(value: unknown): value is Event {
  if (typeof value !== 'object' || value === null) return false;
  const event = value as Partial<Event>;
  return event.product === 'kanazukai'
    && typeof event.eventId === 'string' && event.eventId.length > 0 && event.eventId.length <= 200
    && typeof event.sessionId === 'string' && event.sessionId.length > 0
    && typeof event.itemKey === 'string' && /^k\d{4}$/.test(event.itemKey) && event.poemId === event.itemKey
    && (event.kind === 'answer' || event.kind === 'view')
    && (event.outcome === 'correct' || event.outcome === 'incorrect' || event.outcome === 'viewed')
    && typeof event.effectiveMethod === 'string' && Object.hasOwn(MASTERY_RULES, event.effectiveMethod)
    && typeof event.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.localDate) && !Number.isNaN(Date.parse(event.localDate))
    && typeof event.masteryRulesVersion === 'number' && typeof event.sameSessionRepeat === 'boolean'
    && (event.analysisKeys === undefined || (Array.isArray(event.analysisKeys) && event.analysisKeys.every((key) => typeof key === 'string')));
}
