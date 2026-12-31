import { MasteryMeter } from '@koten/shared/mastery-meter';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import type { WordCategory } from '../../data/schema.ts';
import type { RuleState, Selection } from '../../domain/recommend.ts';
import { Header } from '../components/Header.tsx';
import { RULE_COPY, RULE_GROUPS } from '../rule-copy.ts';

export const CATEGORIES: readonly WordCategory[] = ['日常語', '入試重要古語', '百人一首由来'];
const CATEGORY_NAMES: Readonly<Record<WordCategory, string>> = { 日常語: '日常の語', 入試重要古語: '古文の語', 百人一首由来: '百人一首の語' };
type Props = Readonly<{ rules: readonly RuleState[]; onStart: (selection: Selection) => void; onBack: () => void }>;

export function Choose({ rules, onStart, onBack }: Props) {
  return <main class="page">
    <Header title="規則を選ぶ" onBack={onBack} />
    {RULE_GROUPS.map(({ title, rules: ruleIds }) => <section key={title} class="rule-group"><h2>{title}</h2><ul class="rule-list">{ruleIds.map((ruleId) => {
      const state = rules.find((item) => item.ruleId === ruleId);
      const copy = RULE_COPY[ruleId];
      if (!state || !copy) return null;
      const display = masteryDisplay(state.reach);
      return <li key={ruleId}><button type="button" onClick={() => onStart({ rule: ruleId })}>
        <span class="rule-list__label"><span>{copy.label.split(/(?=→)/).map((part) => <span key={part} class="rule-list__part">{part}</span>)}</span>{state.weak && <span class="badge">まちがい多め</span>}</span>
        <span class="rule-list__example">{copy.example[0]}<span aria-hidden="true"> → </span><span class="visually-hidden">は</span>{copy.example[1]}</span>
        <MasteryMeter percent={display.percent} color={display.color} label={copy.label} text={`${display.percent}%`} />
      </button></li>;
    })}</ul></section>)}
    <h2>語の種類で選ぶ</h2>
    <div class="grid-3">{CATEGORIES.map((category) => <button key={category} type="button" class="button" onClick={() => onStart({ category })}>{CATEGORY_NAMES[category]}</button>)}</div>
  </main>;
}
