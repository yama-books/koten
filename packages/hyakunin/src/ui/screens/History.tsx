import { RouteViewportV03 } from '../motion/RouteViewportV03.tsx';
import { overallMastery, type HistoryGroup, type HistorySummary } from '../../domain/history.ts';
import { PoemRowHead, PoemRow, PoemOverlay, type PoemRowData } from '../components/PoemRows.tsx';
import { RingMeter } from '../components/RingMeter.tsx';
import { RecordTransfer, canTransferRecords } from '../components/RecordTransfer.tsx';
import { RecordBackupV03 } from '../components/RecordBackupV03.tsx';
import { learningBackupV03 } from '../adapters/learning-backup-v03.ts';
import type { BackupAdaptersV03 } from '../../domain/record-backup-v03.ts';
import { CatMascot } from '../components/CatMascot.tsx';
import { GroupPoints } from '../components/GroupPoints.tsx';
import type { ApplicationPort } from '../adapters/indexeddb-port.ts';
import { playHistoryMotion } from '../history-motion.ts';
import { measurePlaces, slideToNewPlaces } from '../list-motion.ts';
import { MotionDisclosure } from '../motion/MotionDisclosure.tsx';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { lazy, Suspense } from 'preact/compat';
import type { Poem } from '../../data/schema.ts';
import { RecordTabs, LearningPanel, Metrics } from '../record-view/RecordParts.tsx';
import { RecordMetricsPanel } from '../record-view/RecordMetricsPanel.tsx';
import { recitationMetrics } from '../record-view/record-readers.ts';
import { useRecordSource } from '../record-view/useRecordSource.ts';
import type { LoadState, Metric } from '../record-view/record-view-model.ts';
import { AchievementEntry } from '../../achievements/AchievementPanel.tsx';
import { ReviewTab } from '../record-view/ReviewTab.tsx';
import type { PublishedQuestion } from '../../data/question-schema.ts';
import type { PagePosition } from '../motion/page-position.ts';
import { useRouteArrival, type RouteDirection } from '../motion/route-arrival.ts';
import { NavigationHeaderV03 } from '../components/NavigationV03.tsx';

/** 統合バックアップの口をそろえる。限定版の口は build-gated な動的 import で読み、全部そろうまで書き出しを出さない。 */
function DataBackupV03({ port, karutaEnabled, missionEnabled, onChanged }: { port: ApplicationPort; karutaEnabled: boolean; missionEnabled: boolean; onChanged?: () => void }) {
  const [adapters, setAdapters] = useState<BackupAdaptersV03 | null | undefined>();
  useEffect(() => {
    let live = true;
    const learning = learningBackupV03(port);
    const limited = (import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') && karutaEnabled
      ? import('../../karuta/backup-sections-v03.ts').then(m => m.limitedBackupV03(missionEnabled)) : Promise.resolve({});
    limited.then(rest => { if (live) setAdapters({ learning, ...rest }); }, () => { if (live) setAdapters(null); });
    return () => { live = false; };
  }, [port, karutaEnabled, missionEnabled]);
  if (adapters === undefined) return <p class="rv-message" role="status">記録の書き出しを準備しています。</p>;
  if (adapters === null) return <p role="alert">記録の書き出しを準備できませんでした。</p>;
  return <RecordBackupV03 adapters={adapters} onChanged={onChanged} />;
}

/** タブの並び（記録UI v0.3）。**習熟度が既定である。** */
const TABS = ['習熟度', '要確認', '学習記録', 'データ管理'] as const;
export type HistoryTab = typeof TABS[number];
type Tab = HistoryTab;
/** かるたの記録（通常かるた・ミッション・取れた札）。公開版でかるたが無いときは読み込まない。 */
const KarutaRecords = (import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') ? lazy(() => import('../record-view/KarutaRecords.tsx')) : null;
type Props = { routeMotion?: RouteDirection | null; returnPosition?: PagePosition | null; summary: HistorySummary; onHome: () => void; onOpenAlbum?: () => void; port?: ApplicationPort; onChanged?: () => void; initialTab?: Tab; onOpenSync?: () => void; syncEnabled?: boolean; syncCode?: string; onDeleteRemote?: () => Promise<boolean>; onStopSync?: () => Promise<boolean>; onPauseSync?: () => void; onResumeSync?: () => void; poems?: readonly Poem[]; questions?: readonly PublishedQuestion[]; karutaEnabled?: boolean; missionEnabled?: boolean };

/**
 * 出すタブ。**持ち出しの口が無いポートでは、そのタブごと出さない**
 * ——押しても何も無い面へ連れて行くことになる。判定は `canTransferRecords` 1 か所から引く。
 */
function tabsFor(port?: ApplicationPort, onOpenSync?: () => void): readonly Tab[] {
  return canTransferRecords(port) || onOpenSync ? TABS : TABS.filter((name) => name !== 'データ管理');
}

/** 要確認の基準（要確認の統合判定 2026-11-29。文言監査の対象）。**空のときも出す。** */
const REVIEW_CRITERION = 'まちがえた歌・わからなかった歌と、日を空けて確かめる時期の歌です。';

/**
 * 10 首ごとのまとまり。**閉じた状態で 10 個並ぶ。**
 *
 * 100 行をいちどに出すと、どこを練習したのかが読み取れない。
 * **開くのはひとつずつでなくてよい**——複数を開いたまま見比べる使い方を妨げない。
 */
function Group({ group, onOpen }: { group: HistoryGroup; onOpen?: (row: PoemRowData) => void }) {
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const label = `${group.from}〜${group.to}番`;
  const triggerId = 'history-trigger-' + group.from;
  const panelId = 'history-panel-' + group.from;
  const item = useRef<HTMLLIElement>(null);
  const places = useRef<ReturnType<typeof measurePlaces>>(null);
  useLayoutEffect(() => {
    if (places.current) slideToNewPlaces(places.current);
    places.current = null;
  }, [wide]);
  const toggle = () => {
    if (!open && !wide) places.current = measurePlaces(item.current?.parentElement);
    if (!open) setWide(true);
    setOpen(!open);
  };
  const closeWidth = () => {
    places.current = measurePlaces(item.current?.parentElement);
    setWide(false);
  };
  // 開いた時の動き（`playHistoryMotion`）で、箱が滑り込み、輪が時計回りに伸びる。
  return (
    <li class="history-group-item" data-history-glide data-wide={String(wide)} ref={item}>
      <button class="history-group" id={triggerId} type="button" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <span class="history-group__label">{label}</span>
        <RingMeter percent={group.percent} color={group.color} label={label} untouched={group.entries.every((entry) => entry.untouched)} support={group.supportPercent} />
      </button>
      <MotionDisclosure open={open} id={panelId} triggerId={triggerId} onClosed={closeWidth} lazy>{(wide || open) && <ul class="history-list"><PoemRowHead />{group.entries.map((entry) => <PoemRow key={entry.poemId} row={entry} onOpen={onOpen} />)}</ul>}</MotionDisclosure>
    </li>
  );
}

export function History({ summary, onHome, onOpenAlbum, port, onChanged, initialTab = '習熟度', onOpenSync, syncEnabled = false, syncCode, onDeleteRemote, onStopSync, onPauseSync, onResumeSync, routeMotion = null, returnPosition, poems = [], questions = [], karutaEnabled = false, missionEnabled = false }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // 押した歌を暗転の上に出す（依頼者・2026-09-22）。null なら閉じている。
  const [openPoem, setOpenPoem] = useState<PoemRowData | null>(null);
  // **開いた時だけ動かす**（依頼者・2026-10-01）。タブを戻した時・まとまりを開いた時は動かさない。
  const screen = useRef<HTMLElement>(null);
  useRouteArrival(screen, 'history', routeMotion, ':scope > .rv-tabs', undefined, returnPosition);
  useEffect(() => screen.current ? playHistoryMotion(screen.current) : undefined, []);
  const overall = overallMastery(summary.entries);
  return (
    <main class="history-screen" ref={screen}>
      <NavigationHeaderV03 title="これまでの記録" onBack={onHome} backLabel="ホームへ戻る" />
      {/* **ポイントとネコはタブの外に置く。** どの面に居ても、ためたものは見えていてよい。 */}
      {!summary.isEmpty && <>
        <p class="history-points"><span class="history-points__label">これまでに ためたポイント</span><strong class="history-points__value" data-history-count>{formatPoints(summary.points)}</strong><CatMascot size="md" /></p>
        {/*
          **全体の習熟度は 1 本のバーと％だけ。言葉の評価は付けない**（依頼者・2026-10-01）。
          帯（1 首）・輪（10 首）と取り違えないよう、全幅・太め・4 分の 1 の目盛りつきにする。
        */}
        <section class={`history-overall history-overall--${overall.color}${overall.supportPercent ? ' history-overall--layered' : ''}`} role="meter" aria-label="全体の習熟度" aria-valuenow={overall.percent} aria-valuemin={0} aria-valuemax={100}
          aria-valuetext={overall.supportPercent ? `${overall.percent}%、うちかるたの分 ${overall.supportPercent}%` : undefined} data-history-draw>
          <span class="history-overall__head" aria-hidden="true"><span class="history-overall__label">全体の習熟度</span><strong class="history-overall__value"><span data-history-count>{overall.percent}</span><small>%</small></strong></span>
          <span class="history-overall__track" aria-hidden="true"><span class="history-overall__fill" style={{ '--p': overall.percent - (overall.supportPercent ?? 0) }} />
            {!!overall.supportPercent && <span class="history-overall__fill history-overall__fill--support" style={{ '--p': overall.supportPercent }} />}</span>
        </section>
        {/* 凡例は全体の帯に連動する（v0.3a 裁定 B）。帯に達成部分があるときだけ出し、色は全体の習熟度の色相の濃淡。 */}
        {overall.percent > 0 && <p class={`history-legend history-legend--${overall.color}`}><i aria-hidden="true" />暗唱<i class="history-legend__light" aria-hidden="true" />かるた</p>}
        <p class="history-touched">着手した歌: <span data-history-count>{summary.touchedCount}</span>首</p>
      </>}
      <GroupPoints port={port} code={syncEnabled ? syncCode : undefined} />
      <RecordTabs value={tab} onChange={setTab} tabs={tabsFor(port, onOpenSync)} />
      {/*
        **取り返しのつかない操作を一覧と同じ面に出さない**（依頼者・2026-09-16）。
        100 行の一覧の下に「記録を消す」が並んでいた。
      */}
      <RouteViewportV03 routeKey={tab} direction="peer">
      <section class="history-panel" aria-label={tab}>
        {tab === '習熟度' && (summary.isEmpty
          ? <div class="history-empty"><p>まだ記録がありません</p><button type="button" onClick={onHome}>始める</button></div>
          : <>
              <ul class="history-groups">{summary.groups.map((group) => <Group key={group.from} group={group} onOpen={setOpenPoem} />)}</ul>
            </>)}
        {tab === '要確認' && <>
          <h1 class="history-review-heading">要確認の歌</h1>
          <p>{REVIEW_CRITERION}</p>
          <ReviewTab port={port} poems={poems} questions={questions} karutaEnabled={karutaEnabled && poems.length === 100} missionEnabled={missionEnabled}
            onOpen={(poemId) => { const entry = summary.entries.find((row) => row.poemId === poemId); if (entry?.poem) setOpenPoem(entry); }} />
        </>}
        {tab === '学習記録' && <><LearningPanel showKaruta={karutaEnabled && poems.length === 100}
          recitation={<RecitationRecords port={port} summary={summary} />}
          karuta={KarutaRecords && karutaEnabled && poems.length === 100 && <Suspense fallback={<p class="rv-message" role="status">記録を読み込んでいます。</p>}>
            <KarutaRecords poems={poems} missionEnabled={missionEnabled} part="karuta" />
          </Suspense>}
          mission={KarutaRecords && karutaEnabled && missionEnabled && poems.length === 100 ? <Suspense fallback={<p class="rv-message" role="status">記録を読み込んでいます。</p>}>
            <KarutaRecords poems={poems} missionEnabled={missionEnabled} part="mission" onOpenAlbum={onOpenAlbum} />
          </Suspense> : undefined} />
          {port && <AchievementEntry port={port} questions={questions} karutaEnabled={karutaEnabled && poems.length === 100} />}</>}
        {tab === 'データ管理' && <div class="data-management">
          {karutaEnabled && <p class="rv-muted">かるたと決まり字の習得の記録は同期の対象外です。ファイルの書き出しで移せます。</p>}
          {onOpenSync && <section class="sync-management-card" aria-labelledby="sync-management-heading">
            <span class="sync-management-card__icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M3.5 12h17m-4.5-4.5 4.5 4.5-4.5 4.5M8 7.5 3.5 12 8 16.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <div><h1 id="sync-management-heading">端末間同期</h1><p>{syncEnabled ? '端末間同期が有効です' : '自分のスマホとタブレットをつなぐ'}</p></div>
            <button type="button" onClick={onOpenSync}>{syncEnabled ? '同期の設定を見る' : '同期を設定する'}</button>
          </section>}
          {port && canTransferRecords(port) && <DataBackupV03 port={port} karutaEnabled={karutaEnabled && poems.length === 100} missionEnabled={missionEnabled} onChanged={onChanged} />}
          {port && canTransferRecords(port) && <RecordTransfer fileTransfer={false} port={port} onChanged={onChanged} syncEnabled={syncEnabled} onDeleteRemote={onDeleteRemote} onStopSync={onStopSync} onPauseSync={onPauseSync} onResumeSync={onResumeSync} />}
        </div>}
      </section>
      </RouteViewportV03>
      {openPoem && <PoemOverlay row={openPoem} onClose={() => setOpenPoem(null)} />}
    </main>
  );
}

/** 暗唱の記録の件数。実際の記録から数え、かるたの分を含む着手数とは混同しない。 */
function RecitationRecords({ port, summary }: { port?: ApplicationPort; summary: HistorySummary }) {
  const load = useCallback(async (): Promise<readonly Metric[]> => recitationMetrics(await port!.listEvents(), summary.entries), [port, summary]);
  const { state, retry } = useRecordSource(port ? load : undefined, 'koten:record-saved');
  if (!port) return <Metrics items={[]} />;
  return <RecordMetricsPanel state={state as LoadState<readonly Metric[]>} onRetry={retry} />;
}

/**
 * 3桁ごとに区切る。`toLocaleString` を使わないのは、**実行環境のロケール設定で
 * 区切り文字が変わる**ため。試験機と利用者の端末で表示がずれるのは避ける。
 */
function formatPoints(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
