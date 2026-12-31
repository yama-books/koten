import type { Word } from '../data/schema.ts';
import type { KanazukaiRuleId } from './rules.v1.ts';

/**
 * はじめての語を出す順。1字を置き換えるだけの規則から始め、のばす音、直さずに残す例外の順に進む（KZ-17）。
 * 例外は、もとの規則（H1・D1）に慣れてからでないと、何の例外なのかが分からない。
 */
export const RULE_STAGES = [
  ['H1', 'H1-a', 'W1', 'W2', 'D1'],
  ['K1', 'N1', 'S1'],
  ['L1', 'L2', 'L3'],
  ['H1-b', 'D1-a'],
] as const satisfies readonly (readonly KanazukaiRuleId[])[];

/**
 * 画面で1つにまとめて見せる規則。「を」は「ゐ・ゑ」と同じワ行の字なので、W2 を W1 と一緒に扱う（KZ-24）。
 * 正本・変換・記録の規則IDは分けたままにし、選ぶところと集計だけでまとめる。
 */
export const groupOf = (ruleId: KanazukaiRuleId): KanazukaiRuleId => (ruleId === 'W2' ? 'W1' : ruleId);

/** 語の段階は、その語で使う規則のうち、いちばん後の段階とする。 */
export function stageOf(word: Word): number {
  return Math.max(...word.rules.map((ruleId) => {
    const stage = RULE_STAGES.findIndex((rules) => (rules as readonly KanazukaiRuleId[]).includes(ruleId));
    return stage < 0 ? RULE_STAGES.length : stage;
  }));
}
