import type { RuleContext } from '../domain/rule-context.ts';
import type { KanazukaiRuleId } from '../domain/rules.v1.ts';

export type WordCategory = '日常語' | '入試重要古語' | '百人一首由来';
/** 「照合済み」は人だけが付ける。「要再確認」の語は生成物に入れない。 */
export type WordStatus = '未確認' | '照合済み';

export type Word = Readonly<{
  id: string;
  historical: string;
  modern: string;
  accepted: readonly string[];
  kanji: string | null;
  gloss: string;
  /** 直しそうに見えるのに直さない字がある語の、理由の注記。該当する語には必ずある（生成処理が確かめる）。 */
  keepNote: string | null;
  /** 大きい「つ」を小さい「っ」に直す語の、その理由。 */
  sokuonNote: string | null;
  rules: readonly KanazukaiRuleId[];
  category: WordCategory;
  status: WordStatus;
  /** 文字だけでは決まらない位置。変換器と誤答診断へそのまま渡す。 */
  context: RuleContext;
}>;

export type RuleRecord = Readonly<{
  ruleId: KanazukaiRuleId;
  scope: 'word' | 'phrase' | 'record';
  reviewStatus: 'pending' | 'human-confirmed';
}>;

export type KanazukaiManifest = Readonly<{
  dataVersion: number;
  sourceHashes: Readonly<Record<string, string>>;
  counts: Readonly<{ words: number; confirmed: number; unchanged: number; rules: number }>;
}>;
