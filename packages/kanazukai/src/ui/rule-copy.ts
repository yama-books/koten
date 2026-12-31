import type { KanazukaiRuleId } from '../domain/rules.v1.ts';
import { groupOf, RULE_STAGES } from '../domain/stages.ts';

/**
 * 画面に出す規則の札と説明。
 * 長音の3規則は、正本のチップ（au→ō など）ではなく仮名で示す。ローマ字を読み替えずに、出題語と見比べられるためである。
 */
export type RuleCopy = Readonly<{ label: string; text: string; example: readonly [string, string] }>;

const WA_LABEL = 'ゐ・ゑ・を（ワ行）→い・え・お';

export const RULE_COPY: Readonly<Partial<Record<KanazukaiRuleId, RuleCopy>>> = {
  H1: { label: 'ハ行→ワ行', text: '語の途中や終わりの「は・ひ・ふ・へ・ほ」は、「わ・い・う・え・お」に直します。', example: ['にほひ', 'におい'] },
  'H1-a': { label: '語の頭はそのまま', text: '語の頭にある「は・ひ・ふ・へ・ほ」は、直さずに残します。', example: ['はな', 'はな'] },
  'H1-b': { label: '合わさった語', text: '2つの語が合わさった語では、後ろの語の頭の「は・ひ・ふ・へ・ほ」も残します。', example: ['あさひ', 'あさひ'] },
  W1: { label: WA_LABEL, text: '「ゐ」は「い」に、「ゑ」は「え」に直します。', example: ['こゑ', 'こえ'] },
  W2: { label: WA_LABEL, text: '助詞ではない「を」は「お」に直します。', example: ['をとこ', 'おとこ'] },
  D1: { label: 'ぢ・づ→じ・ず', text: '「ぢ」は「じ」に、「づ」は「ず」に直します。', example: ['みづ', 'みず'] },
  'D1-a': { label: 'ぢ・づのまま', text: '同じ音が続くときや、2つの語が合わさって濁ったときの「ぢ・づ」は残します。', example: ['つづく', 'つづく'] },
  K1: { label: 'くわ→か', text: '「くわ」は「か」に、「ぐわ」は「が」に直します。', example: ['くわじ', 'かじ'] },
  N1: { label: 'む→ん', text: '「らむ」「けむ」など、言葉の終わりに付く「む」は「ん」に直します。', example: ['らむ', 'らん'] },
  L1: { label: 'あう→おう', text: 'ア段の字に「う」が続くときは、オ段の字に「う」を続けて書きます。', example: ['やうす', 'ようす'] },
  L2: { label: 'いう→ゆう', text: 'イ段の字に「う」が続くときは、「ゆう」「きゅう」のように書きます。', example: ['きうり', 'きゅうり'] },
  L3: { label: 'えう→よう', text: 'エ段の字に「う」が続くときは、「よう」「りょう」のように書きます。', example: ['れうり', 'りょうり'] },
  S1: { label: '小さく書く', text: '「しや」「きつ」のように大きく書かれた字を、「しゃ」「きっ」と小さく書きます。', example: ['しやしん', 'しゃしん'] },
};

/** 練習で選べる規則。やさしい順に並べ、出題の段階と同じ区切りで見せる。 */
export const RULE_GROUPS = (['まず覚える規則', 'つぎに覚える規則', 'のばす音', 'さいごに覚える規則'] as const).map((title, stage) => ({ title, rules: RULE_STAGES[stage]!.filter((ruleId) => groupOf(ruleId) === ruleId) }));
export const RULE_ORDER = RULE_STAGES.flat();

export const ruleLabel = (ruleId: KanazukaiRuleId): string => RULE_COPY[ruleId]?.label ?? '';
/** まとめて見せる規則の札は、1枚だけ出す。 */
export const ruleLabels = (rules: readonly KanazukaiRuleId[]): string[] => [...new Set(rules.map(ruleLabel))];

/** 直さずに残す規則。答えの字の下では、どの規則かではなく「そのまま」とだけ示す。 */
export const KEEP_RULES: readonly KanazukaiRuleId[] = ['H1-a', 'H1-b', 'D1-a'];
export const tileLabel = (ruleId: KanazukaiRuleId): string => KEEP_RULES.includes(ruleId) ? 'そのまま' : ruleLabel(ruleId);
