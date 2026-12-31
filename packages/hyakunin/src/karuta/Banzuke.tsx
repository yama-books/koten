import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { COURT, type ShownTitle, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';
import { MedalFace } from '../achievements/Medal.tsx';
import { parseMaster, type Tier } from '../achievements/model.ts';
import { tierSteps, titleView } from '../achievements/title-view.ts';
import masterJson from '../achievements/master.generated.json' with { type: 'json' };
import { banzukeToken, joinBanzuke, leaveBanzuke, readBanzuke, weekBouts, type BanzukeView, type Bout } from './banzuke-store.ts';
import { Choices, SettingToggle } from './controls.tsx';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { myNameCode, playerName } from './player-name.ts';
import { NameText, Phrases } from './Phrases.tsx';
import { CatButton, CatChoices, ProfileCat } from './ProfileCat.tsx';
import { ResultStamp, type Result } from './ResultStamp.tsx';
import { CatConfirmDialog } from './StageClearDialog.tsx';

const RESULT: Record<Bout, Result> = { W: 'win', L: 'lose', D: 'draw' };

/** Three rows of five on the stamp card, and another row when more matches count, up to six rows of the latest (2026-12-24). */
const CARD = 15;
const ROW = 5;
const SHOWN = 30;

/** One week of random and CPU matches as a stamp card. Only the player sees it. */
export function WeekStars({ bouts, rank }: { bouts: readonly Bout[]; rank?: string | null }) {
  const count = (kind: Bout) => bouts.filter((bout) => bout === kind).length;
  const total = `${count('W')}勝${count('L')}敗${count('D') ? count('D') + '分け' : ''}`;
  return <section class="karuta-week" aria-label="今週の成績">
    <h3>今週の成績<b class="karuta-week__total">{total}</b>{rank && <b class="karuta-level-badge">{rank}</b>}</h3>
    <p class="karuta-week__stars" role="img" aria-label={bouts.length ? total : 'まだ対戦がありません'}>
      {Array.from({ length: Math.max(CARD, Math.ceil(Math.min(bouts.length, SHOWN) / ROW) * ROW) }, (_, i) => {
        const bout = bouts[Math.max(0, bouts.length - SHOWN) + i];
        return bout ? <ResultStamp result={RESULT[bout]} key={i} /> : <span class="karuta-stamp" data-empty key={i}>{i + 1}</span>;
      })}</p>
  </section>;
}

/** What 公卿 and 殿上人 were, shown when the heading is tapped (2026-12-25 利用者指示). */
const COURT_ABOUT: Readonly<Record<string, string>> = {
  公卿: '大臣・大納言・中納言・参議。朝廷の政治を担った最上位の貴族です。',
  殿上人: '天皇の御殿（清涼殿）に上がることを許された貴族です。',
};

/** A group's heading. A tap pops a bubble about it over what is above; another tap, a tap elsewhere or Escape closes it (2026-12-30 利用者指示). */
function CourtHeading({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div class="karuta-banzuke__heading" ref={root}>
    <h4><button type="button" class="karuta-banzuke__group" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{name}</button></h4>
    {open && <p class="karuta-banzuke__about" id={id}><Phrases>{COURT_ABOUT[name]}</Phrases></p>}
  </div>;
}

const TAGS = new Map(parseMaster(masterJson).tags.map((tag) => [tag.tagId, tag]));
const TIER: readonly Tier[] = ['none', 'bronze', 'silver', 'gold', 'goldPlus'];
const total = (record: string) => {
  const count = (kind: Bout) => Array.from(record).filter((bout) => bout === kind).length;
  return `${count('W')}勝${count('L')}敗${count('D') ? count('D') + '分け' : ''}`;
};

/** A person on the banzuke, opened: the week's results and the learning titles they show (2026-12-26 利用者指示). */
function Person({ row }: { row: Standing['rows'][number] }) {
  const titles = row.titles.flatMap(([id, step]: ShownTitle) => { const tag = TAGS.get(id); return tag ? [{ id, view: titleView(tag), tier: TIER[step] ?? 'bronze' }] : []; });
  return <div class="karuta-banzuke__person">
    <p class="karuta-banzuke__record" role="img" aria-label={total(row.record)}>
      {Array.from(row.record).map((bout, i) => <ResultStamp result={RESULT[bout as Bout]} key={i} />)}<b aria-hidden="true">{total(row.record)}</b></p>
    {titles.length > 0 && <ul class="karuta-banzuke__titles" aria-label="称号">{titles.map(({ id, view, tier }) =>
      <li key={id} aria-label={`${view.name}、3段のうち${tierSteps[tier]}段${tier === 'goldPlus' ? '、全文達成' : ''}`}><MedalFace mark={view.mark} tier={tier} /></li>)}</ul>}
  </div>;
}

/** The offices from the highest. Before the week opens each shows its seats; after that, the people in them. */
function Table({ table }: { table: Standing }) {
  const [opened, setOpened] = useState<string | null>(null);
  if (table.open && !table.rows.length) return <p class="karuta-level-note"><Phrases>まだ名前を出せる人がいません。</Phrases></p>;
  const title = (office: string, grade: string) => <b class="karuta-banzuke__rank">{office}<small>{grade}</small></b>;
  if (!table.open) return <>
    <div class="karuta-banzuke__court" data-waiting>{COURT.map(({ name, offices }) => <section key={name}>
      <CourtHeading name={name} />
      <ul>{offices.map(([office, grade, seats]) => <li key={office}>{title(office, grade)}
        <span class="karuta-banzuke__seats" role="img" aria-label={`${seats}人`}>{Array.from({ length: seats }, (_, seat) => <i key={seat} />)}</span></li>)}</ul>
    </section>)}</div>
  </>;
  return <div class="karuta-banzuke__court">{COURT.map(({ name, offices }) => {
    const held = offices.map(([office, grade]) => ({ office, grade, rows: table.rows.filter(({ rank }) => rank === office) })).filter(({ rows }) => rows.length);
    return held.length > 0 && <section key={name}>
      <CourtHeading name={name} />
      <ul>{held.map(({ office, grade, rows }) => <li key={office}>{title(office, grade)}
        <ul class="karuta-banzuke__rows">{rows.map((row, index) => {
          const key = `${office}-${index}`;
          return <li key={index}>
            <button type="button" class="karuta-banzuke__who" aria-expanded={opened === key} onClick={() => setOpened(opened === key ? null : key)}>
              <ProfileCat cat={row.cat} />
              <span class="karuta-banzuke__name"><NameText>{playerName(row.name)}</NameText></span>
            </button>
            {opened === key && <Person row={row} />}
          </li>;
        })}</ul></li>)}</ul>
    </section>;
  })}</div>;
}

/** What others see on the ranking, and the switch to leave it (2026-12-24 利用者指示). */
function RankingSettings({ joined, busy, failed, onChoose }: { joined: boolean; busy: boolean; failed: boolean; onChoose: (on: boolean) => void }) {
  const [cats, setCats] = useState(false);
  const [asking, setAsking] = useState(false);
  return <section class="karuta-ranking-settings" aria-label="ランキングの設定">
    <div class="karuta-ranking-settings__row"><b>アイコン</b><CatButton id="karuta-ranking-cat" open={cats} onToggle={() => setCats(!cats)} /></div>
    <CatChoices id="karuta-ranking-cat" open={cats} onChosen={() => setCats(false)} />
    <div class="karuta-ranking-settings__row"><b><Phrases>表示される名前</Phrases></b><span class="karuta-ranking-settings__name"><NameText>{playerName(myNameCode())}</NameText></span></div>
    <fieldset class="karuta-ranking-settings__row" disabled={busy}><SettingToggle checked={joined} onChange={(on) => { if (on) onChoose(true); else setAsking(true); }}><Phrases>対戦成績をランキングに反映</Phrases></SettingToggle></fieldset>
    {asking && <CatConfirmDialog title={<Phrases>ランキングへの反映をやめますか？</Phrases>} body={<Phrases>ランキング用の記録は消えてしまいます。よろしいですか？</Phrases>}
      confirm="反映をやめる" cancel="キャンセル" onConfirm={() => { setAsking(false); onChoose(false); }} onCancel={() => setAsking(false)} />}
    {failed && <p class="karuta-battle-alert" role="alert"><Phrases>切り替えられませんでした。少し待ってから、もう一度押してください。</Phrases></p>}
  </section>;
}

/** The player's own week, then the week's banzuke. Everyone starts on it and can leave in its settings. */
export function Banzuke({ endpoint, onMatch, onJoined, onRead, loadTitles }: { endpoint: string; /** After the ranking was read. */ onRead?: () => void; /** The learning titles to show on the own row. */ loadTitles?: () => Promise<readonly ShownTitle[] | undefined>; /** Opens the search for an opponent. */ onMatch?: () => void; onJoined?: () => void }) {
  const [joined, setJoined] = useState(() => !!banzukeToken());
  const [view, setView] = useState<BanzukeView | null>(null);
  const [week, setWeek] = useState<'now' | 'last'>('now');
  const [settings, setSettings] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // The parent makes a new function on every render; only the one at the time of reading counts.
  const titlesRef = useRef(loadTitles);
  titlesRef.current = loadTitles;
  const readRef = useRef(onRead);
  readRef.current = onRead;
  useEffect(() => {
    let live = true;
    // Titles that cannot be read are not sent, and what was sent before stays.
    const load = titlesRef.current;
    const titles = joined && load ? load().catch(() => undefined) : Promise.resolve(undefined);
    void titles.then((shown) => readBanzuke(endpoint, shown)).then((answer) => { if (live) { setView(answer); readRef.current?.(); } }, () => { if (live) setView(null); });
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
      <div class="karuta-banzuke__head">
        <h3><Phrases>{`${week === 'last' && view?.last.open ? '先週' : '今週'}のランキング`}</Phrases></h3>
        <button id="karuta-ranking-settings-trigger" type="button" class="karuta-banzuke__gear" aria-label="ランキングの設定"
          aria-expanded={settings} aria-controls="karuta-ranking-settings" onClick={() => setSettings(!settings)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.1" /><path d="M10.2 5.2L10.5 2.8L13.5 2.8L13.8 5.2L15.5 5.9L17.5 4.5L19.5 6.5L18.1 8.5L18.8 10.2L21.2 10.5L21.2 13.5L18.8 13.8L18.1 15.5L19.5 17.5L17.5 19.5L15.5 18.1L13.8 18.8L13.5 21.2L10.5 21.2L10.2 18.8L8.5 18.1L6.5 19.5L4.5 17.5L5.9 15.5L5.2 13.8L2.8 13.5L2.8 10.5L5.2 10.2L5.9 8.5L4.5 6.5L6.5 4.5L8.5 5.9z" /></svg></button>
      </div>
      <MotionDisclosure open={settings} id="karuta-ranking-settings" triggerId="karuta-ranking-settings-trigger" lazy unmountOnClose>
        <RankingSettings joined={joined} busy={busy} failed={failed} onChoose={(on) => void choose(on)} />
      </MotionDisclosure>
      <p class="karuta-level-note"><Phrases>{!own?.record ? '対戦するとランキングに載ります。'
        : '強い相手に勝つほど、上の位に進みます。大臣になれるのは、人間に勝った人だけです。'}</Phrases></p>
      {view?.last.open && <Choices label="どの週" value={week} values={['now', 'last'] as const} oneLine format={(value) => value === 'now' ? '今週' : '先週'} onChange={setWeek} />}
      {view && <Table table={view[view.last.open ? week : 'now']} />}
      {onMatch && <button type="button" class="karuta-banzuke__match" onClick={onMatch}><Phrases>相手を探す</Phrases></button>}
    </section>}
  </>;
}
