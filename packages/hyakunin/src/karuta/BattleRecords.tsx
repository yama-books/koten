import { useMemo } from 'preact/hooks';
import type { BattleRecord } from './records.ts';
import { characterById, characters } from './cpu/character.ts';
import { battleOutcome, cpuTakes, summarizeBattles, type BattleOutcome } from './cpu/recommend.ts';

const outcomeLabel: Record<BattleOutcome, string> = { win: '勝ち', lose: '負け', draw: '引き分け' };
const when = (iso: string) => {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
};
// A character from an older list may be gone; the record still shows the game.
const nameOf = (id: string) => characterById.get(id)?.n ?? '（いまはいない CPU）';

/** The CPU games kept on this device: totals, each step played, characters met and the latest games. */
export function BattleRecords({ battles }: { battles: readonly BattleRecord[] }) {
  const summary = useMemo(() => summarizeBattles(battles), [battles]);
  if (!summary.games) return <p class="karuta-level-note karuta-level-note--center karuta-battle-records-empty">CPU と対戦すると、ここに戦績が残ります。</p>;
  return <details class="karuta-battle-records">
    <summary>戦績<span class="karuta-battle-records-total">{summary.games}戦 {summary.win}勝 {summary.lose}敗{summary.draw > 0 && ` ${summary.draw}分`}</span></summary>
    <dl class="karuta-stats karuta-battle-records-stats">
      <div><dt>対戦</dt><dd>{summary.games}回</dd></div>
      <div><dt>勝ち</dt><dd>{summary.win}回</dd></div>
      <div><dt>負け</dt><dd>{summary.lose}回</dd></div>
      <div><dt>引き分け</dt><dd>{summary.draw}回</dd></div>
      <div><dt>出会った CPU</dt><dd>{summary.met}人<small> / {characters.length}人</small></dd></div>
    </dl>
    <table class="karuta-battle-records-levels">
      <caption>Lvごとの成績</caption>
      <thead><tr><th scope="col">Lv</th><th scope="col">対戦</th><th scope="col">勝ち</th><th scope="col">勝率</th></tr></thead>
      <tbody>{summary.byLevel.map((row) => <tr key={row.level}>
        <th scope="row">Lv{row.level}</th><td>{row.games}回</td><td>{row.win}回</td><td>{Math.round(row.win / row.games * 100)}%</td>
      </tr>)}</tbody>
    </table>
    <h3 class="karuta-battle-records-heading">最近の対戦</h3>
    <ol class="karuta-battle-records-list">{summary.recent.map((game) => {
      const outcome = battleOutcome(game);
      const takes = cpuTakes(game);
      const rivals = [{ id: game.cpu.id, intrusion: game.intrusion }, ...(game.others ?? [])];
      return <li key={game.id} data-result={outcome}>
        <span class="karuta-battle-records-result">{outcomeLabel[outcome]}</span>
        <span class="karuta-battle-records-date">{when(game.date)}</span>
        <span class="karuta-level-badge">Lv{game.level}</span>
        <span class="karuta-battle-records-rivals">{rivals.map((rival, seat) => <span key={seat}>
          {seat > 0 && '、'}{nameOf(rival.id)}{rival.intrusion && <span class="karuta-cpu-intrusion">乱入</span>}
        </span>)}</span>
        <span class="karuta-battle-records-score">あなた {game.mine}枚・{rivals.length > 1 ? `CPU ${takes.join('・')}枚` : `CPU ${takes[0]}枚`}</span>
      </li>;
    })}</ol>
  </details>;
}
