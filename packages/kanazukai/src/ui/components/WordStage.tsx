import { useMemo } from 'preact/hooks';
import type { Word } from '../../data/schema.ts';
import { convertHistoricalKana } from '../../domain/converter.ts';
import type { KanazukaiRuleId } from '../../domain/rules.v1.ts';
import { tileLabel } from '../rule-copy.ts';

type Props = Readonly<{ word: Word; revealed: boolean; /** 誤答のあと、まだ直っていない規則の字に色を付ける。 */ pointed?: readonly KanazukaiRuleId[] }>;

/** L2・L3 に伴う小書きは長音の札にまとめる。正本の適用規則にある札だけを出す。 */
const labelsOf = (word: Word, rules: readonly KanazukaiRuleId[]) => word.rules.filter((ruleId) => rules.includes(ruleId)).map(tileLabel);

export function WordStage({ word, revealed, pointed = [] }: Props) {
  const segments = useMemo(() => convertHistoricalKana(word.historical, word.context).segments, [word]);
  if (!revealed) {
    return <p class="stage__word" lang="ja" aria-label={word.historical}>{segments.map((segment) =>
      <span key={segment.start} class={segment.rules.some((ruleId) => pointed.includes(ruleId)) ? 'is-pointed' : undefined}>{segment.historical}</span>)}</p>;
  }
  // 札が1枚だけの語では、札の幅で字の間が空かないようにする。
  const single = segments.filter((segment) => labelsOf(word, segment.rules).length > 0).length === 1;
  const spoken = `${word.historical} は、${word.modern}`;
  return <div class="stage__answer">
    <p class="visually-hidden">{spoken}</p>
    <ol class={single ? 'tiles tiles--single' : 'tiles'} aria-hidden="true">{segments.map((segment) => {
      const labels = labelsOf(word, segment.rules);
      const changed = segment.historical !== segment.modern;
      return <li key={segment.start} class={changed ? 'tile is-changed' : 'tile'}>
        <span class="tile__old">{segment.historical}</span>
        <span class="tile__new">{segment.modern}</span>
        {labels.map((label) => <span key={label} class="rule-chip">{label}</span>)}
      </li>;
    })}</ol>
  </div>;
}
