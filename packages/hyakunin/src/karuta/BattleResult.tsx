import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { MedalFace, stepTier } from '../achievements/Medal.tsx';
import { titlesFromGame, type BattleTitle } from '../achievements/battle-titles.ts';
import { CatMascot } from '../ui/components/CatMascot.tsx';
import { BATTLE_TAKE_POINTS } from './battle-points.ts';
import { cardImage, imageCardsEnabled } from './cards.ts';
import type { Card } from './engine.ts';
import { NameText } from './Phrases.tsx';
import { ProfileCat } from './ProfileCat.tsx';
import { ResultStamp } from './ResultStamp.tsx';
import { readRecords } from './records.ts';

export type ResultPlayer = { key: string; name: string; cat: number; score: number; me?: boolean; badge?: string; word?: string; intrusion?: 'up' | 'down';
  /** How each match in the room went, oldest first; empty until there is more than one. */ stars?: readonly ('win' | 'lose' | 'draw')[] };

const count = (stars: NonNullable<ResultPlayer['stars']>, kind: 'win' | 'lose' | 'draw') => stars.filter((star) => star === kind).length;

const Crown = () => <svg class="karuta-podium__crown" viewBox="0 0 32 22" aria-hidden="true"><path d="M3 6l7 6 6-10 6 10 7-6-3 14H6z" /></svg>;
const Clock = () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 8.5V13l3 2M9.5 2.5h5" /></svg>;
const Slip = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 9l6 6M15 9l-6 6" /></svg>;

/** The cards a player took, stacked on their sides. The picture is exactly that many cards tall, so the heights compare as a bar chart does; the face of the top card, where the cat sits, overflows it. */
const LEAN = [0, 1.6, -1.2, .8, -1.8, 1.2, -.6, 1.8, -1.4, .4];
function CardStack({ count, most }: { count: number; most: number }) {
  if (!count) return null;
  const thick = Math.min(9, 104 / most);
  const height = count * thick + 2;
  const top = 8 + LEAN[(count - 1) % LEAN.length]!;
  return <svg class="karuta-podium__cards" viewBox={`0 0 100 ${height}`} aria-hidden="true">
    {Array.from({ length: count }, (_, i) => <rect key={i} x={8 + LEAN[i % LEAN.length]!} y={height - 2 - (i + 1) * thick} width="84" height={thick}
      rx={Math.min(1.5, thick / 3)} stroke-width={Math.min(1.8, thick / 3)} />)}
    <path d={`M${top} .6L${top + 10} -17H${top + 74}L${top + 84} .6Z`} stroke-width="2.4" />
    <ellipse cx={top + 43} cy="-6" rx="34" ry="4.5" />
  </svg>;
}

/** The end of a battle, for both kinds: cats on the cards they took, then the cards the player took. */
export function BattleResult({ players, badge, taken, stats, savedId, rootRef, children }: {
  players: readonly ResultPlayer[]; badge: string; /** The player's cards, in the order they were taken. */ taken: readonly Card[];
  stats?: { medianMs: number | null; mistakes: number };
  /** The saved record of this game, once it is stored; new titles are looked up then. */ savedId?: string;
  rootRef?: Ref<HTMLElement>; children: ComponentChildren;
}) {
  const [titles, setTitles] = useState<BattleTitle[]>([]);
  useEffect(() => {
    setTitles([]);
    if (!savedId) return;
    let live = true;
    void readRecords().then(({ battle, room }) => { if (live) setTitles(titlesFromGame(savedId, battle ?? [], room ?? [])); }, () => { /* The result needs no titles. */ });
    return () => { live = false; };
  }, [savedId]);
  const top = Math.max(...players.map(({ score }) => score));
  const winners = players.filter(({ score }) => score === top);
  const won = winners.some(({ me }) => me);
  const result = !won ? 'lose' : winners.length > 1 ? 'draw' : 'win';
  const points = taken.length * BATTLE_TAKE_POINTS;
  return <section class="karuta-result karuta-battle-result" ref={rootRef} aria-label="対戦結果と次の操作">
    <div class="karuta-level-heading"><h2>対戦の結果</h2><span class="karuta-level-badge">{badge}</span></div>
    <p class="karuta-battle-verdict" data-result={result}>{result === 'win' ? 'あなたの勝ち' : result === 'draw' ? '引き分け' : `${winners.map(({ name }) => name).join('と')}の勝ち`}</p>
    <ul class="karuta-podium" aria-label="取った札の枚数">{players.map((player) => <li key={player.key} data-me={player.me || undefined} data-top={(player.score === top && top > 0) || undefined}>
      <span class="karuta-podium__stand"><span class="karuta-podium__cat">{player.score === top && top > 0 && <Crown />}<ProfileCat cat={player.cat} /></span>
        <CardStack count={player.score} most={top} /></span>
      <b class="karuta-podium__score">{player.score}<small>枚</small></b>
      <span class="karuta-podium__name"><NameText>{player.name}</NameText>
        {!!player.stars?.length && <span class="karuta-podium__stars" role="img" aria-label={`${count(player.stars, 'win')}勝${count(player.stars, 'lose')}敗${count(player.stars, 'draw') ? count(player.stars, 'draw') + '分け' : ''}`}>{player.stars.map((star, index) => <ResultStamp result={star} key={index} />)}</span>}</span>
      {(player.badge || player.word || player.intrusion) && <span class="karuta-podium__tags">
        {player.badge && <span class="karuta-level-badge">{player.badge}</span>}
        {player.word && <span class="karuta-cpu-word">{player.word}</span>}
        {player.intrusion && <span class="karuta-cpu-intrusion">{player.intrusion === 'up' ? '格上の乱入' : '格下の乱入'}</span>}
      </span>}
    </li>)}</ul>
    <dl class="karuta-battle-facts">
      {stats && <div><dt><Clock />速さ</dt><dd>{stats.medianMs === null ? '—' : <>{(stats.medianMs / 1000).toFixed(1)}<small>秒</small></>}</dd></div>}
      {stats && <div><dt><Slip />お手つき</dt><dd>{stats.mistakes}<small>回</small></dd></div>}
      <div data-points><dt><CatMascot size="sm" />ポイント</dt><dd>+{points}</dd></div>
    </dl>
    {titles.length > 0 && <section class="karuta-battle-titles" role="status" aria-label="新しい称号">
      <h3>称号</h3>
      <ul>{titles.map((title) => <li key={title.id}><span class="sr-only">{`${title.name}、3段のうち${title.step}段`}</span>
        <MedalFace mark={title.mark} tier={stepTier[title.step]} /><small aria-hidden="true">{title.name}</small></li>)}</ul>
    </section>}
    <section class="karuta-battle-gains" aria-label="あなたが取った札">
      <h3>取った札<b>{taken.length}<small>枚</small></b></h3>
      {taken.length > 0 ? <ol>{taken.map((card, index) => <li key={card.poem.poemId} data-poem-id={card.poem.poemId} aria-label={card.fudaLines.join('')} style={{ '--i': Math.min(index, 20) }}>
        {imageCardsEnabled ? <img src={cardImage(card)} alt="" draggable={false} />
          : <span aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
      </li>)}</ol> : <div class="karuta-battle-gains__none" aria-hidden="true"><i /><i /><i /></div>}
    </section>
    <div class="karuta-actions">{children}</div>
  </section>;
}
