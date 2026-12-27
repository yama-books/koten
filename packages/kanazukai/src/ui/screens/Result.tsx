import { MasteryMeter } from '@koten/shared/mastery-meter';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import type { Word } from '../../data/schema.ts';
import { Cat } from '../components/Cat.tsx';

const hanamaruUrl = new URL('../../../../../assets/feedback/perfect-hanamaru-cutout.webp', import.meta.url).href;
export type ResultRow = Readonly<{ word: Word; score: number; smooth: boolean }>;
type Props = Readonly<{ rows: readonly ResultRow[]; points: number; troubled: number; onAgain: () => void; onReview: () => void; onHome: () => void }>;

export function Result({ rows, points, troubled, onAgain, onReview, onHome }: Props) {
  const perfect = rows.every(({ smooth }) => smooth);
  return <main class="page result">
    <header class="result__head">
      {perfect ? <img class="result__hanamaru" src={hanamaruUrl} alt="" aria-hidden="true" /> : <Cat place="result" />}
      <div><h1>{perfect ? '全問、一度で書けました' : `${rows.length}問を終えました`}</h1><p class="result__points"><b>+{Math.round(points)}</b> ポイント</p></div>
    </header>
    <ul class="word-rows">{rows.map(({ word, score, smooth }) => {
      const display = masteryDisplay(score);
      return <li key={word.id}><span class="word-rows__mark" aria-label={smooth ? '一度で正解' : 'もう一度確かめる語'}>{smooth ? '○' : '△'}</span>
        <span class="word-rows__word"><b>{word.historical}</b><span>{word.modern}</span></span>
        <MasteryMeter percent={display.percent} color={display.color} label={word.historical} text={`${display.percent}%`} /></li>;
    })}</ul>
    <div class="actions">
      <button type="button" class="button button--primary button--large" onClick={onAgain}>続けて練習する</button>
      {troubled > 0 && <button type="button" class="button" onClick={onReview}>まちがい直し<span class="count">{troubled}</span></button>}
      <button type="button" class="button" onClick={onHome}>ホームへ戻る</button>
    </div>
  </main>;
}
