import { appConfig } from '@koten/shared/app-config';
import { MasteryMeter } from '@koten/shared/mastery-meter';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import { Cat } from '../components/Cat.tsx';

type Props = Readonly<{
  average: number; points: number; seen: number; total: number; troubled: number; confirmed: number; persistent: boolean;
  onStart: () => void; onReview: () => void; onGo: (screen: 'choose' | 'words' | 'records') => void;
}>;

export function Home({ average, points, seen, total, troubled, confirmed, persistent, onStart, onReview, onGo }: Props) {
  const display = masteryDisplay(average);
  return <main class="page home">
    <header class="home__title"><h1>{appConfig.products.kanazukai.displayName}</h1><span class="badge">試験版</span></header>
    <section class="hero" aria-label="練習">
      <Cat place="home" />
      <p class="hero__example" aria-hidden="true"><span>てふてふ</span><span class="hero__arrow">→</span><span>ちょうちょう</span></p>
      <button type="button" class="button button--primary button--large" onClick={onStart}>とりあえず始める</button>
    </section>
    <div class="grid-2">
      <button type="button" class="button" onClick={() => onGo('choose')}>規則を選ぶ</button>
      <button type="button" class="button" onClick={onReview} disabled={troubled === 0} aria-disabled={troubled === 0}>まちがい直し<span class="count">{troubled}</span></button>
    </div>
    <section class="summary" aria-label="これまでの記録">
      <MasteryMeter percent={display.percent} color={display.color} label="全体" />
      <p><b>{seen}</b> / {total}語</p>
      <p><b>{Math.round(points)}</b> ポイント</p>
    </section>
    <nav class="links" aria-label="そのほか">
      <button type="button" class="link" onClick={() => onGo('words')}>語の一覧</button>
      <button type="button" class="link" onClick={() => onGo('records')}>記録</button>
    </nav>
    {!persistent && <p class="notice" role="status">この端末には記録を保存できません。画面を閉じると、今回の記録は消えます。</p>}
    {confirmed < total && <p class="notice">語と答えの照合がまだ終わっていないため、迷ったら教科書や辞書でも確かめてください。</p>}
  </main>;
}
