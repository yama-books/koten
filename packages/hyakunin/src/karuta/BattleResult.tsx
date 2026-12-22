import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { MedalFace, stepTier } from '../achievements/Medal.tsx';
import { titlesFromGame, type BattleTitle } from '../achievements/battle-titles.ts';
import { CatMascot } from '../ui/components/CatMascot.tsx';
import { BATTLE_TAKE_POINTS } from './battle-points.ts';
import { cardImage, imageCardsEnabled } from './cards.ts';
import type { Card } from './engine.ts';
import { ProfileCat } from './ProfileCat.tsx';
import { readRecords } from './records.ts';

export type ResultPlayer = { key: string; name: string; cat: number; score: number; me?: boolean; badge?: string; word?: string; intrusion?: 'up' | 'down' };

const Crown = () => <svg class="karuta-podium__crown" viewBox="0 0 32 22" aria-hidden="true"><path d="M3 6l7 6 6-10 6 10 7-6-3 14H6z" /></svg>;
const Clock = () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 8.5V13l3 2M9.5 2.5h5" /></svg>;
const Slip = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 9l6 6M15 9l-6 6" /></svg>;

/** The end of a battle, for both kinds: cats on columns as tall as their cards, then the cards the player took. */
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
    <ul class="karuta-podium" aria-label="取った札の枚数">{players.map((player) => <li key={player.key} data-me={player.me || undefined} data-top={(player.score === top && top > 0) || undefined}
      style={{ '--share': top ? player.score / top : 0 }}>
      <span class="karuta-podium__stand"><span class="karuta-podium__cat">{player.score === top && top > 0 && <Crown />}<ProfileCat cat={player.cat} /></span>
        <span class="karuta-podium__bar" /></span>
      <b class="karuta-podium__score">{player.score}<small>枚</small></b>
      <span class="karuta-podium__name">{player.name}</span>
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
