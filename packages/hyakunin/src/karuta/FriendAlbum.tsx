import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Card } from './engine.ts';
import type { MissionEvent } from './tomofuda-model.ts';
import { battleTakes, readRecords } from './records.ts';
import { takeCounts } from './mastery-rings.ts';
import { MissionCard } from './TomofudaQuestion.tsx';
import { RecordAlbum } from '../ui/record-view/RecordAlbum.tsx';

type Source = '決まり字習得' | 'かるたで取った札';
/** かるた練習と対戦の、取った札の並び。 */
type Take = { poemId: string; outcome: string; date: string };
type RecentFilter = 'すべて' | 'かるた' | '決まり字';
const recentLimit = 10;

/**
 * 札一覧（全 100 枚。取れた札は表に返す）。記録画面と同じ共通部品 `RecordAlbum` を使う。
 * 「決まり字習得」と「かるたで取った札」を切り替え、それぞれ取った回数（10回・30回）で枠の色を変える（2026-12-04 利用者指示）。
 * 取れた札・再確認済みの判定は `missionProgress` の値をそのまま受け取り、ここでは計算しない。
 */
export function FriendAlbum({ cards, confirmed, retained, events = [], heading }: { cards: readonly Card[]; confirmed: ReadonlySet<number>; retained: ReadonlySet<number>; events?: readonly MissionEvent[]; heading?: ComponentChildren }) {
  const [only, setOnly] = useState(false);
  const [source, setSource] = useState<Source>('決まり字習得');
  const [practice, setPractice] = useState<readonly Take[] | null>(null);
  const karuta = useMemo(() => practice && takeCounts(practice, []), [practice]);
  useEffect(() => {
    let live = true;
    void readRecords().then(records => { if (live) setPractice([...records.practice, ...battleTakes(records.battle, records.room)]); }, () => { if (live) setPractice([]); });
    return () => { live = false; };
  }, []);
  const missionCounts = useMemo(() => takeCounts([], events), [events]);
  const karutaCounts = karuta ?? new Map<number, number>();
  const data = source === '決まり字習得'
    ? { confirmed, retained, counts: missionCounts, sourceLabel: '決まり字の習得で取れた札の記録' }
    : { confirmed: new Set([...karutaCounts.keys()]), retained: new Set<number>(), counts: karutaCounts, retainedLegend: false, sourceLabel: 'かるた練習と対戦で取った札の記録' };
  return <>
    <div class="rv-source-tabs" role="group" aria-label="札一覧の記録">
      {(['決まり字習得', 'かるたで取った札'] as const).map(item => <button key={item} type="button" class="rv-chip" aria-pressed={source === item} onClick={() => setSource(item)}>{item}</button>)}
    </div>
    <RecordAlbum cards={cards} only={only} onOnlyChange={setOnly} heading={heading}
      state={source === 'かるたで取った札' && karuta === null ? { status: 'loading' } : { status: 'ready', data }} />
    <RecentTaken cards={cards} events={events} practice={practice ?? []} />
  </>;
}

/**
 * 最近取った札（2026-12-04 利用者指示）。決まり字の習得、かるた練習、対戦の記録を、取った日時の新しい順に並べる。
 * 同じ札は一番新しい1回だけ出す。
 */
function RecentTaken({ cards, events, practice }: { cards: readonly Card[]; events: readonly MissionEvent[]; practice: readonly Take[] }) {
  const [filter, setFilter] = useState<RecentFilter>('すべて');
  const byNumber = useMemo(() => new Map(cards.map(card => [card.poem.cardNo, card])), [cards]);
  const byPoem = useMemo(() => new Map(cards.map(card => [card.poem.poemId, card.poem.cardNo])), [cards]);
  const shown = useMemo(() => {
    const rows: { no: number; date: string; source: 'かるた' | '決まり字' }[] = [];
    if (filter !== 'かるた') for (const row of events) if (row.outcome === 'taken' && !row.interrupted) rows.push({ no: row.target, date: row.date, source: '決まり字' });
    if (filter !== '決まり字') for (const row of practice) {
      const no = byPoem.get(row.poemId);
      if (row.outcome === 'taken' && no !== undefined) rows.push({ no, date: row.date, source: 'かるた' });
    }
    const seen = new Set<number>();
    const result: typeof rows = [];
    for (const row of rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))) {
      if (seen.has(row.no) || !byNumber.has(row.no)) continue;
      seen.add(row.no); result.push(row);
      if (result.length >= recentLimit) break;
    }
    return result;
  }, [events, practice, filter, byNumber, byPoem]);
  return <section class="rv-recent" aria-label="最近取った札">
    <h3>最近取った札</h3>
    <div class="rv-filters">{(['すべて', 'かるた', '決まり字'] as const).map(item => <button key={item} type="button" class="rv-chip" aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
    {shown.length === 0 ? <p class="rv-message">まだ取った札がありません。</p>
        : <ul class="rv-recent-list">{shown.map(row => <li key={row.no}>
          <span class="rv-recent-card">
            <span class="rv-card-face rv-confirmed" aria-hidden="true"><MissionCard card={byNumber.get(row.no)!} /></span>
            <span class="rv-recent-date">{new Date(row.date).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' })}</span>
          </span>
          <span class="rv-card-number">{row.no}番</span>
          {filter === 'すべて' && <small class="rv-recent-source">{row.source}</small>}
        </li>)}</ul>}
  </section>;
}
