import type { Word } from '../data/schema.ts';
import { convertHistoricalKana } from './converter.ts';
import { normalizeForGrading } from './normalization.ts';
import type { KanazukaiRuleId } from './rules.v1.ts';

/**
 * 誤答の理由（設計書 §5.2）。決定的な規則処理だけで求める。
 * 当てはまる型が無ければ `unknown` とし、憶測の説明は付けない。
 */
export type Diagnosis =
  | Readonly<{ kind: 'untouched'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'remaining'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'small-kana'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'long-mark'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'long-o'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'over-du'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'over-ha'; rules: readonly KanazukaiRuleId[] }>
  | Readonly<{ kind: 'unknown'; rules: readonly KanazukaiRuleId[] }>;

/** 語形を変えずに保つ規則。部分適用の組合せには入れない。 */
const KEEPING_RULES: readonly KanazukaiRuleId[] = ['H1-a', 'H1-b', 'H1-c', 'W2-a', 'D1-a', 'L4'];

export function isCorrect(word: Word, answer: string): boolean {
  return [word.modern, ...word.accepted].includes(normalizeForGrading(answer));
}

export function diagnose(word: Word, answer: string): Diagnosis {
  const input = normalizeForGrading(answer);
  const { historical, modern, context } = word;

  if (input.includes('ー')) {
    const spelled = fillLongMarks(input);
    return spelled.some((candidate) => isCorrect(word, candidate)) ? { kind: 'long-mark', rules: [] } : { kind: 'unknown', rules: [] };
  }

  const applied = convertHistoricalKana(historical, context).appliedRules.filter((ruleId) => !KEEPING_RULES.includes(ruleId));
  const partial = subsets(applied).filter((disabled) => disabled.length > 0)
    .find((disabledRules) => convertHistoricalKana(historical, context, { disabledRules }).output === input);
  if (partial && input !== modern) {
    if (input === historical) return { kind: 'untouched', rules: applied };
    if (partial.length === 1 && partial[0] === 'S1') return { kind: 'small-kana', rules: ['S1'] };
    return { kind: 'remaining', rules: partial.filter((ruleId) => ruleId !== 'S1' || partial.length === 1) };
  }

  if (context.d1ExceptionRanges && convertHistoricalKana(historical, { ...context, d1ExceptionRanges: undefined }).output === input) return { kind: 'over-du', rules: ['D1-a'] };
  if (context.h1CompoundInitialPositions && convertHistoricalKana(historical, { ...context, h1CompoundInitialPositions: undefined }).output === input) return { kind: 'over-ha', rules: ['H1-b'] };
  const initial = ({ は: 'わ', ひ: 'い', ふ: 'う', へ: 'え', ほ: 'お' } as Record<string, string>)[modern[0]!];
  if (initial && initial + modern.slice(1) === input) return { kind: 'over-ha', rules: ['H1-a'] };
  if (modern.replace(/([おこそとのほもよろごぞどぼぽょ])お/g, '$1う') === input && input !== modern) return { kind: 'long-o', rules: ['H1'] };
  return { kind: 'unknown', rules: [] };
}

/** 小さい組から順に並べる。同じ結果になる組が複数あれば、残っている規則が少ないほうを選ぶ。 */
function subsets<T>(items: readonly T[]): T[][] {
  return Array.from({ length: 2 ** items.length }, (_, bits) => items.filter((_item, index) => (bits >> index) & 1))
    .sort((left, right) => left.length - right.length);
}

function fillLongMarks(input: string): string[] {
  return ['う', 'お', 'い', 'え', 'あ'].reduce<string[]>((results, vowel) => [...results, input.replaceAll('ー', vowel)], []);
}
