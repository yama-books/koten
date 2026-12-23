import { useEffect, useState } from 'preact/hooks';
import { COURT, MAX_BOUTS, MIN_PEOPLE, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';
import { banzukeToken, joinBanzuke, leaveBanzuke, readBanzuke, weekBouts, type BanzukeView, type Bout } from './banzuke-store.ts';
import { Choices, SettingToggle } from './controls.tsx';
import { playerName } from './player-name.ts';
import { NameText, Phrases } from './Phrases.tsx';
import { ProfileCat } from './ProfileCat.tsx';
import { ResultStamp, type Result } from './ResultStamp.tsx';

const RESULT: Record<Bout, Result> = { W: 'win', L: 'lose', D: 'draw' };

/** One week of random and CPU matches as a stamp card, fifteen at most. Only the player sees it. */
export function WeekStars({ bouts, rank }: { bouts: readonly Bout[]; rank?: string | null }) {
  const count = (kind: Bout) => bouts.filter((bout) => bout === kind).length;
  const total = `${count('W')}勝${count('L')}敗${count('D') ? count('D') + '分け' : ''}`;
  return <section class="karuta-week" aria-label="今週の成績">
    <h3>今週の成績<b class="karuta-week__total">{total}</b>{rank && <b class="karuta-level-badge">{rank}</b>}</h3>
    <p class="karuta-week__stars" role="img" aria-label={bouts.length ? total : 'まだ対戦がありません'}>
      {Array.from({ length: MAX_BOUTS }, (_, i) => bouts[i] ? <ResultStamp result={RESULT[bouts[i]!]} key={i} /> : <span class="karuta-stamp" data-empty key={i}>{i + 1}</span>)}</p>
  </section>;
}

/** The offices from the highest. Before the week opens each shows its seats; after that, the people in them. */
function Table({ table }: { table: Standing }) {
  if (table.open && !table.rows.length) return <p class="karuta-level-note"><Phrases>同じ星の人が多いため、名前を出していません。</Phrases></p>;
  const title = (office: string, grade: string) => <b class="karuta-banzuke__rank">{office}<small>{grade}</small></b>;
  if (!table.open) return <>
    <div class="karuta-banzuke__court" data-waiting>{COURT.map(({ name, offices }) => <section key={name}>
      <h4>{name}</h4>
      <ul>{offices.map(([office, grade, seats]) => <li key={office}>{title(office, grade)}
        <span class="karuta-banzuke__seats" role="img" aria-label={`${seats}人`}>{Array.from({ length: seats }, (_, seat) => <i key={seat} />)}</span></li>)}</ul>
    </section>)}</div>
    <p class="karuta-level-note"><Phrases>{`${MIN_PEOPLE}人が集まると始まります。`}</Phrases></p>
  </>;
  return <div class="karuta-banzuke__court">{COURT.map(({ name, offices }) => {
    const held = offices.map(([office, grade]) => ({ office, grade, rows: table.rows.filter(({ rank }) => rank === office) })).filter(({ rows }) => rows.length);
    return held.length > 0 && <section key={name}>
      <h4>{name}</h4>
      <ul>{held.map(({ office, grade, rows }) => <li key={office}>{title(office, grade)}
        <ul class="karuta-banzuke__rows">{rows.map((row, index) => <li key={index}>
          <ProfileCat cat={row.cat} />
          <span class="karuta-banzuke__name"><NameText>{playerName(row.name)}</NameText></span>
          <span class="karuta-banzuke__stars"><small aria-hidden="true">★</small>{row.stars}<span class="sr-only">星</span></span>
        </li>)}</ul></li>)}</ul>
    </section>;
  })}</div>;
}

/** The player's own week, then the week's banzuke. Everyone starts on it and can leave by the switch. */
export function Banzuke({ endpoint, onMatch, onJoined }: { endpoint: string; /** Opens the search for an opponent. */ onMatch?: () => void; onJoined?: () => void }) {
  const [joined, setJoined] = useState(() => !!banzukeToken());
  const [view, setView] = useState<BanzukeView | null>(null);
  const [week, setWeek] = useState<'now' | 'last'>('now');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void readBanzuke(endpoint).then((answer) => { if (live) setView(answer); }, () => { if (live) setView(null); });
    return () => { live = false; };
  }, [endpoint, joined]);

  async function choose(on: boolean) {
    setFailed(false);
    if (on) { if (joinBanzuke()) { setJoined(true); onJoined?.(); } else setFailed(true); return; }
    setBusy(true);
    try { await leaveBanzuke(endpoint); setJoined(false); onJoined?.(); } catch { setFailed(true); } finally { setBusy(false); }
  }

  const own = joined ? view?.now.me : null;
  return <>
    <WeekStars bouts={own ? Array.from(own.record) as Bout[] : weekBouts()} rank={own?.rank} />
    {(view || joined) && <section class="karuta-banzuke" aria-label="今週のランキング">
      <h3><Phrases>{`${week === 'last' && view?.last.open ? '先週' : '今週'}のランキング`}</Phrases></h3>
      <p class="karuta-level-note"><Phrases>{`勝つと★1つ、引き分けは半分。週に${MAX_BOUTS}戦まで数えます。`}</Phrases></p>
      {view?.last.open && <Choices label="どの週" value={week} values={['now', 'last'] as const} oneLine format={(value) => value === 'now' ? '今週' : '先週'} onChange={setWeek} />}
      {view && <Table table={view[view.last.open ? week : 'now']} />}
      <fieldset class="karuta-banzuke__join" disabled={busy}><SettingToggle checked={joined} onChange={(on) => void choose(on)}><Phrases>ランキングに載る</Phrases></SettingToggle></fieldset>
      <p class="karuta-level-note"><Phrases>{joined ? '猫・名前・★がほかの人にも見えます。外すと、記録は消えます。' : '載ると、猫・名前・★がほかの人にも見えます。'}</Phrases></p>
      {onMatch && <button type="button" class="karuta-banzuke__match" onClick={onMatch}><Phrases>相手を探す</Phrases></button>}
      {failed && <p class="karuta-battle-alert" role="alert"><Phrases>切り替えられませんでした。少し待ってから、もう一度押してください。</Phrases></p>}
    </section>}
  </>;
}
