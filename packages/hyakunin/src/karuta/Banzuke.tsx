import { useEffect, useState } from 'preact/hooks';
import { MAX_BOUTS, MIN_PEOPLE, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';
import { banzukeToken, joinBanzuke, leaveBanzuke, readBanzuke, weekBouts, type BanzukeView, type Bout } from './banzuke-store.ts';
import { Choices, SettingToggle } from './controls.tsx';
import { playerName } from './player-name.ts';
import { NameText, Phrases } from './Phrases.tsx';
import { ProfileCat } from './ProfileCat.tsx';
import { ResultStamp, type Result } from './ResultStamp.tsx';

const RESULT: Record<Bout, Result> = { W: 'win', L: 'lose', D: 'draw' };

/** One week of random matches as a stamp card, fifteen at most. Only the player sees it. */
export function WeekStars({ bouts, rank }: { bouts: readonly Bout[]; rank?: string | null }) {
  const count = (kind: Bout) => bouts.filter((bout) => bout === kind).length;
  const total = `${count('W')}勝${count('L')}敗${count('D') ? count('D') + '分け' : ''}`;
  return <section class="karuta-week" aria-label="今週の成績">
    <h3>今週の成績<b class="karuta-week__total">{total}</b>{rank && <b class="karuta-level-badge">{rank}</b>}</h3>
    <p class="karuta-week__stars" role="img" aria-label={bouts.length ? total : 'まだ対戦がありません'}>
      {Array.from({ length: MAX_BOUTS }, (_, i) => bouts[i] ? <ResultStamp result={RESULT[bouts[i]!]} key={i} /> : <span class="karuta-stamp" data-empty key={i}>{i + 1}</span>)}</p>
  </section>;
}

/** The offices by standing at court, each with the rank it goes with: 公卿 first, then the 殿上人 below them. */
const COURT = [
  { name: '公卿', offices: [['太政大臣', '一位'], ['左大臣', '二位'], ['右大臣', '二位'], ['内大臣', '二位'], ['大納言', '三位'], ['中納言', '三位'], ['参議', '四位']] },
  { name: '殿上人', offices: [['中将', '四位'], ['少将', '五位'], ['少納言', '五位']] },
] as const;

function Table({ table }: { table: Standing }) {
  if (table.open && !table.rows.length) return <p class="karuta-level-note"><Phrases>同じ星の人が多いため、名前を出していません。</Phrases></p>;
  return <>
    <div class="karuta-banzuke__court" data-waiting={!table.open || undefined}>{COURT.map(({ name, offices }) => {
      const rows = offices.flatMap(([office, grade]) => {
        const held = table.rows.filter(({ rank }) => rank === office);
        return (table.open ? held : [null]).map((row) => ({ office, grade, row }));
      });
      return rows.length > 0 && <section key={name}>
        <h4>{name}</h4>
        <ol class="karuta-banzuke__rows">{rows.map(({ office, grade, row }, index) => <li key={index}>
          <b class="karuta-banzuke__rank">{office}<small>{grade}</small></b>
          {row ? <><ProfileCat cat={row.cat} />
            <span class="karuta-banzuke__name"><NameText>{playerName(row.name)}</NameText></span>
            <span class="karuta-banzuke__stars"><small aria-hidden="true">★</small>{row.stars}<span class="sr-only">星</span></span></> : <i />}
        </li>)}</ol>
      </section>;
    })}</div>
    {!table.open && <p class="karuta-level-note"><Phrases>{`${MIN_PEOPLE}人が集まると始まります。`}</Phrases></p>}
  </>;
}

/** The player's own week, then the week's banzuke, which only those who chose to be on it can enter. */
export function Banzuke({ endpoint, onMatch }: { endpoint: string; /** Opens the search for an opponent, the only matches that count. */ onMatch?: () => void }) {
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
    {(view || joined) && <section class="karuta-banzuke" aria-label="今週のランキング">
      <h3><Phrases>{`${week === 'last' && view?.last.open ? '先週' : '今週'}のランキング`}</Phrases></h3>
      <p class="karuta-level-note"><Phrases>{`勝つと★1つ、引き分けは半分。週に${MAX_BOUTS}戦まで数えます。`}</Phrases></p>
      {view?.last.open && <Choices label="どの週" value={week} values={['now', 'last'] as const} oneLine format={(value) => value === 'now' ? '今週' : '先週'} onChange={setWeek} />}
      {view && <Table table={view[view.last.open ? week : 'now']} />}
      <fieldset class="karuta-banzuke__join" disabled={busy}><SettingToggle checked={joined} onChange={(on) => void choose(on)}><Phrases>ランキングに載る</Phrases></SettingToggle></fieldset>
      <p class="karuta-level-note"><Phrases>{joined ? '外すと、ランキングの記録は消えます。' : '載ると、猫・名前・★がほかの人にも見えます。'}</Phrases></p>
      {onMatch && <button type="button" class="karuta-banzuke__match" onClick={onMatch}><Phrases>相手を探す</Phrases></button>}
      {failed && <p class="karuta-battle-alert" role="alert"><Phrases>切り替えられませんでした。少し待ってから、もう一度押してください。</Phrases></p>}
    </section>}
  </>;
}
