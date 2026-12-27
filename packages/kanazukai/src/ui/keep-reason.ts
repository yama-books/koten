import type { Word } from '../data/schema.ts';
import type { KanazukaiRuleId } from '../domain/rules.v1.ts';

const PLAIN: Readonly<Record<string, string>> = { ぢ: 'ち', づ: 'つ' };

/** 直さずに残す理由を、その語の切れ目で示す。規則の一般的な説明だけでは、どこが当てはまるのか分かりにくい（KZ-18）。 */
export function keepReason(word: Word, ruleId: KanazukaiRuleId): string | undefined {
  const start = ruleId === 'H1-b' ? word.context.h1CompoundInitialPositions?.[0]
    : ruleId === 'D1-a' ? word.context.d1ExceptionRanges?.[0]?.start : undefined;
  if (!start) return undefined;
  const front = word.historical.slice(0, start);
  const kept = word.historical[start]!;
  const plain = PLAIN[kept] ?? kept;
  if (ruleId === 'D1-a' && front.endsWith(plain)) return `「${plain}」のすぐ後に「${kept}」が続く語です。「${kept}」は残します。`;
  const back = plain + word.historical.slice(start + 1);
  return ruleId === 'D1-a' ? `「${front}」と「${back}」が合わさって濁った語です。「${kept}」は残します。`
    : `「${front}」と「${back}」が合わさった語です。後ろの語の頭の「${kept}」は残します。`;
}
