import { useEffect, useState } from 'preact/hooks';
import { MAX_BOUTS, MIN_PEOPLE, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';
import { banzukeToken, joinBanzuke, leaveBanzuke, readBanzuke, weekBouts, type BanzukeView, type Bout } from './banzuke-store.ts';
import { Choices, SettingToggle } from './controls.tsx';
import { playerName } from './player-name.ts';
import { ProfileCat } from './ProfileCat.tsx';

const MARK: Record<Bout, string> = { W: '○', L: '●', D: '△' };

/** One week of random matches, fifteen at most. Only the player sees it. */
export function WeekStars({ bouts, rank }: { bouts: readonly Bout[]; rank?: string | null }) {
  const count = (kind: Bout) => bouts.filter((bout) => bout === kind).length;
  return <section class="karuta-week" aria-label="今週の星取表">
    <h3>今週の星取表{rank && <b class="karuta-level-badge">{rank}</b>}</h3>
    <p class="karuta-week__stars" role="img" aria-label={bouts.length ? `${count('W')}勝${count('L')}敗${count('D') ? count('D') + '分け' : ''}` : 'まだ対戦がありません'}>
      {Array.from({ length: MAX_BOUTS }, (_, i) => <span key={i} data-empty={!bouts[i] || undefined}>{bouts[i] ? MARK[bouts[i]!] : '・'}</span>)}</p>
  </section>;
}

function Table({ table }: { table: Standing }) {
  if (!table.open) return <p class="karuta-level-note">{MIN_PEOPLE}人が集まると、番付が出ます。</p>;
  if (!table.rows.length) return <p class="karuta-level-note">同じ星の人が多いため、名前を出していません。</p>;
  return <ol class="karuta-banzuke__rows">{table.rows.map((row, index) => <li key={index}>
    <b class="karuta-banzuke__rank" data-same={table.rows[index - 1]?.rank === row.rank || undefined}>{row.rank}</b>
    <ProfileCat cat={row.cat} />
    <span class="karuta-banzuke__name">{playerName(row.name)}</span>
    <span class="karuta-banzuke__stars">{row.stars}<small>星</small></span>
  </li>)}</ol>;
}

/** The player's own week, then the week's banzuke, which only those who chose to be on it can enter. */
export function Banzuke({ endpoint }: { endpoint: string }) {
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
    if (on) { if (joinBanzuke()) setJoined(true); else setFailed(true); return; }
    setBusy(true);
    try { await leaveBanzuke(endpoint); setJoined(false); } catch { setFailed(true); } finally { setBusy(false); }
  }

  const own = joined ? view?.now.me : null;
  return <>
    <WeekStars bouts={own ? Array.from(own.record) as Bout[] : weekBouts()} rank={own?.rank} />
    {(view || joined) && <section class="karuta-banzuke" aria-label="週の番付">
      <h3>週の番付</h3>
      {view?.last.open && <Choices label="どの週" value={week} values={['now', 'last'] as const} oneLine format={(value) => value === 'now' ? '今週' : '先週'} onChange={setWeek} />}
      {view && <Table table={view[view.last.open ? week : 'now']} />}
      <fieldset class="karuta-banzuke__join" disabled={busy}><SettingToggle checked={joined} onChange={(on) => void choose(on)}>番付に載る</SettingToggle></fieldset>
      <p class="karuta-level-note">{joined ? '外すと、番付の記録は消えます。' : '載ると、猫・名前・星がほかの人にも見えます。'}</p>
      {failed && <p class="karuta-battle-alert" role="alert">切り替えられませんでした。少し待ってから、もう一度押してください。</p>}
    </section>}
  </>;
}
