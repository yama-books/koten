import { useMemo } from 'preact/hooks';
import { battleTakes, type BattleRecord, type RoomRecord } from './records.ts';
import { cpuCats, myCat } from './player-cat.ts';
import { NameText, Phrases } from './Phrases.tsx';
import { ProfileCat } from './ProfileCat.tsx';
import { ResultStamp } from './ResultStamp.tsx';
import { characterById, characters } from './cpu/character.ts';
import { battleOutcome, cpuTakes, recentCharacters, summarizeBattles, type BattleOutcome } from './cpu/recommend.ts';

const outcomeLabel: Record<BattleOutcome, string> = { win: '勝ち', lose: '負け', draw: '引き分け' };
const when = (iso: string) => {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
};
// A character from an older list may be gone; the record still shows the game.
const nameOf = (id: string) => characterById.get(id)?.n ?? '（いまはいない CPU）';

/** Results shown in the row of stamps, and games listed below it. */
const STARS = 15;
const LISTED = 10;

/**
 * Every game on this device, against the CPU and with people, and every card taken in them (2026-12-24 利用者指示「総合戦績」).
 * Games with people before 0.18.0 kept no result: they count as games and for their cards, not as wins or losses.
 */
export function overallRecord(battles: readonly BattleRecord[], rooms: readonly RoomRecord[] = [], recent = STARS) {
  const people = rooms.filter((room) => room.people > 1);
  const results = [...battles.map((game) => ({ id: game.id, date: game.date, outcome: battleOutcome(game) })),
    ...people.flatMap((room) => room.result ? [{ id: room.id, date: room.date, outcome: room.result }] : [])]
    .sort((a, b) => b.date.localeCompare(a.date));
  const count = (outcome: BattleOutcome) => results.filter((game) => game.outcome === outcome).length;
  return { games: battles.length + people.length, cpu: battles.length, people: people.length,
    win: count('win'), lose: count('lose'), draw: count('draw'), cards: battleTakes(battles, rooms).length, recent: results.slice(0, recent) };
}

/** One line for the button that opens the records. */
export function recordLine(battles: readonly BattleRecord[], rooms: readonly RoomRecord[] = []): string {
  const { games, win } = overallRecord(battles, rooms);
  return games ? `${games}戦 ${win}勝` : 'まだなし';
}

/** The games kept on this device: all of them together, then the CPUs met, each step played and the latest CPU games. */
export function BattleRecords({ battles, rooms = [] }: { battles: readonly BattleRecord[]; rooms?: readonly RoomRecord[] }) {
  const summary = useMemo(() => summarizeBattles(battles, STARS), [battles]);
  const overall = useMemo(() => overallRecord(battles, rooms), [battles, rooms]);
  const mine = myCat();
  if (!overall.games) return <p class="karuta-level-note karuta-level-note--center"><Phrases>対戦すると、ここに戦績が残ります。</Phrases></p>;
  const total = <div class="karuta-records__total">
    <h3>これまで</h3>
    <ProfileCat cat={mine} />
    <p class="karuta-records__tally"><span><b>{overall.win}</b>勝</span><span><b>{overall.lose}</b>敗</span>{overall.draw > 0 && <span><b>{overall.draw}</b>分け</span>}</p>
    <p class="karuta-records__split">{overall.people ? `CPU ${overall.cpu}戦・人間 ${overall.people}戦` : `${overall.cpu}戦`}</p>
    {overall.recent.length > 0 && <p class="karuta-records__stars"><span class="sr-only">{`新しい順に、${overall.recent.map((game) => outcomeLabel[game.outcome]).join('、')}`}</span>
      {[...overall.recent].reverse().map((game) => <ResultStamp key={game.id} result={game.outcome} />)}</p>}
    <p class="karuta-records__cards">取った札<b>{overall.cards}</b>枚</p>
  </div>;
  if (!summary.games) return <div class="karuta-records">{total}</div>;
  const faces = recentCharacters(battles, battles.length * 3).filter((id, index, all) => all.indexOf(id) === index).slice(0, 6);
  return <div class="karuta-records">
    {total}
    <section class="karuta-records__met">
      <h3>出会った CPU<span><b>{summary.met}</b> / {characters.length}人</span></h3>
      <div class="karuta-records__faces" aria-hidden="true">{cpuCats(faces, mine).map((cat, index) => <ProfileCat cat={cat} key={faces[index]} />)}</div>
      <span class="karuta-records__bar" aria-hidden="true"><i style={{ inlineSize: `max(.5rem, ${summary.met / characters.length * 100}%)` }} /></span>
    </section>
    <ul class="karuta-records__levels" aria-label="強さごとの成績">{summary.byLevel.map((row) => <li key={row.level}>
      <span class="karuta-level-badge">Lv{row.level}</span>
      <span class="karuta-records__bar" aria-hidden="true"><i style={{ inlineSize: `${row.win / row.games * 100}%` }} /></span>
      <span>{row.games}戦 <b>{row.win}</b>勝</span>
    </li>)}</ul>
    <ol class="karuta-records__games" aria-label="最近の対戦">{summary.recent.slice(0, LISTED).map((game) => {
      const outcome = battleOutcome(game);
      const takes = cpuTakes(game);
      const rivals = [{ id: game.cpu.id, intrusion: game.intrusion }, ...(game.others ?? [])];
      const cats = cpuCats(rivals.map(({ id }) => id), mine);
      const best = Math.max(game.mine, ...takes);
      return <li key={game.id} data-result={outcome}>
        <p class="karuta-records__result"><b>{outcomeLabel[outcome]}</b><span class="karuta-level-badge">Lv{game.level}</span><time dateTime={game.date}>{when(game.date)}</time></p>
        <ul style={{ '--players': rivals.length + 1 }}>
          <li data-top={game.mine === best || undefined}><ProfileCat cat={mine} /><b>{game.mine}<small>枚</small></b><span>あなた</span></li>
          {rivals.map((rival, seat) => <li key={rival.id} data-top={takes[seat] === best || undefined}><ProfileCat cat={cats[seat]} /><b>{takes[seat]}<small>枚</small></b>
            <span><NameText>{nameOf(rival.id)}</NameText>{rival.intrusion && <em class="karuta-cpu-intrusion">乱入</em>}</span></li>)}
        </ul>
      </li>;
    })}</ol>
  </div>;
}
