import type { PreparedKarutaResumeV03 } from './karuta/prepare-resume-v03.ts';
import type { ResumeInterruptV03 } from './ui/components/resume-start-gate-v03.ts';
import { useResumeFlowV03 } from './ui/components/useResumeFlowV03.ts';
import { ExitDialogV03 } from './ui/components/NavigationV03.tsx';
import { describeResumeV03, offerResumeV03, resolveLearningDraftV03, type DraftV03 } from './domain/resume-v03.ts';
import { capturePagePosition, type PagePosition } from './ui/motion/page-position.ts';
import { createLocalId } from './domain/local-id.ts';
import { render } from 'preact';
import { ErrorBoundary } from '@koten/shared/error-boundary';
import { useEffect, useRef, useState } from 'preact/hooks';
import '../../shared/src/styles/tokens.css';
import { applyTheme, savedTheme } from './ui/theme.ts';
import { Home, type HomeData } from './ui/screens/Home.tsx';
import { RangePicker } from './ui/screens/RangePicker.tsx';
import { Session } from './ui/screens/Session.tsx';
import { Result } from './ui/screens/Result.tsx';
import { History } from './ui/screens/History.tsx';
import { SyncSettings } from './ui/screens/SyncSettings.tsx';
import { startSync, type SyncStatus } from './sync/runtime.ts';
import { keepStorage } from './domain/keep-storage.ts';
import { writeInstallHandoff } from './sync/install-handoff.ts';
import { loadJson } from '@koten/shared/data/load';
import { parsePoems } from './data/schema.ts';
import { parseQuestions } from './data/question-schema.ts';
import { createIndexedDbPort } from './ui/adapters/indexeddb-port.ts';
import type { ApplicationPort } from './ui/adapters/indexeddb-port.ts';
import { completeSession, createSession } from './domain/session.ts';
import { planResume } from './domain/resume.ts';
import { summarizeSession, type SessionResult } from './domain/result.ts';
import { summarizeHistory, type HistorySummary, type HistorySupport } from './domain/history.ts';
import { computeMastery } from '@koten/shared/domain/mastery/compute';
import { canSendDay, canSendStats, statsDay, finishedDay, STATS_COLLECTION_ENABLED, summarizeDailyStats } from './domain/stats.ts';
import { buildStatsPayload, expiresAtFrom } from '@koten/shared/telemetry/aggregate';
import { selectOutbox } from '@koten/shared/telemetry/queue';
import { createClientNumber, isClientNumber } from '@koten/shared/telemetry/client-number';
import { sendStats, createHttpSend } from './telemetry/stats-sender.ts';
import { appConfig } from '@koten/shared/app-config';
import type { Session as LearningSession } from '@koten/shared/domain/event';
import { createSeed } from './domain/order.ts';
import { answeredFrom, rangeAutoRung, planQuestions, progressFrom, type EntryId, type RungAdjust, type RungProgress } from './domain/entry.ts';
import { planReviewQuestions } from './domain/review.ts';
import type { PublishedQuestion } from './data/question-schema.ts';
import type { Poem } from './data/schema.ts';
import type { UserSettings } from '@koten/shared/domain/event';
import type { AnswerMode } from './ui/screens/RangePicker.tsx';
import './styles.css';
import type { RouteDirection } from './ui/motion/route-arrival.ts';
import './ui/motion/motion-system.css';
import { lazy, Suspense } from 'preact/compat';
import { RouteViewportV03 } from './ui/motion/RouteViewportV03.tsx';
import { installPressPuyo } from './ui/motion/press-puyo.ts';
import { CatMascot } from './ui/components/CatMascot.tsx';
import { localBattleEndpoint, privateBattleEndpoint, takeBattleInvite } from './karuta/multiplayer-local.ts';
import type { KarutaMode } from './karuta/Karuta.tsx';

const karutaPreview = import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1';
const karutaEnabled = karutaPreview || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1';
const privateBattle = karutaEnabled ? privateBattleEndpoint(import.meta.env.VITE_HYAKUNIN_MULTIPLAYER_ENABLED, new URL(location.href),
  import.meta.env.VITE_HYAKUNIN_MULTIPLAYER_ENDPOINT) : null;
const battleEndpoint = karutaEnabled
  ? privateBattle ?? localBattleEndpoint(import.meta.env.VITE_HYAKUNIN_MULTIPLAYER_ENABLED,
    import.meta.env.VITE_HYAKUNIN_MULTIPLAYER_ENDPOINT, new URL(location.href))
  : null;
/** The private service plays the full deck; its room size is fixed by the build (1対1 first). */
const battleCapacity: 2 | 4 = import.meta.env.VITE_HYAKUNIN_MULTIPLAYER_CAPACITY === '2' ? 2 : 4;
const incomingBattle = battleEndpoint ? takeBattleInvite() : '';
const Multiplayer = battleEndpoint ? lazy(() => import('./karuta/Multiplayer.tsx').then(
  (module) => ({ default: module.Multiplayer }),
)) : null;
/** 決まり字の習得（課題・札一覧）。公開版でもかるたと同じく動かす（2026-12-04 利用者指示）。 */
const missionEnabled = karutaEnabled;

/**
 * かるた系の補助（APP-007・2026-11-29）。かるたが使える版だけで、かるたの部品を遅れて読み込む。
 * 読めなければ undefined を返し、記録一覧と結果画面は暗記だけの値で従来どおり出る。
 */
async function loadKarutaSupport(): Promise<HistorySupport | undefined> {
  try {
    const { loadSupport } = await import('./karuta/support-load.ts');
    const support = await loadSupport();
    return { byPoem: support.byPoem, points: support.points };
  } catch { return undefined; }
}
const Karuta = karutaEnabled ? lazy(() => import('./karuta/Karuta.tsx').then(
  module => ({ default: module.Karuta }),
  () => ({ default: ({ onBack }: { onBack: () => void }) => <main class="error-screen">
    <h1>かるた</h1>
    <p role="alert">かるたの画面を読み込めませんでした。</p>
    <div class="entry-actions">
      <button type="button" onClick={() => window.location.reload()}>ページを再読み込みする</button>
      <button type="button" onClick={onBack}>もどる</button>
    </div>
  </main> }),
)) : null;

const defaultPort = createIndexedDbPort();

type Selection = {
  entry: EntryId;
  range: { from: number; to: number };
  questions: PublishedQuestion[];
  poems: Poem[];
  answerMode: AnswerMode;
  planned?: PublishedQuestion[];
  session?: LearningSession;
  /**
   * 歌ごとの段の進み具合（発注086）。**出題画面へも渡す**——記録に残す段と
   * 「手で上げた」印をここから作る。読み直すと記録を二度読むことになる。
   */
  progress?: RungProgress;
  /** 段の天井の判定に使う項目別得点（2026-09-15）。**進み具合と同じものを出題画面へも渡す。** */
  masteryScores?: Readonly<Record<string, number>>;
  /** 再確認へ入る前の入口。「同じ範囲をもう一度」を再確認の全問題出題へ戻さないために持つ。 */
  origin?: Readonly<{ entry: EntryId; answerMode: AnswerMode }>;
};

export function App({ port = defaultPort }: { port?: ApplicationPort } = {}) {
  const [pairingNotice, setPairingNotice] = useState(false);
  useEffect(() => {
    const notify = () => setPairingNotice(true);
    window.addEventListener('koten:pairing-complete', notify);
    return () => window.removeEventListener('koten:pairing-complete', notify);
  }, []);
  return <>{pairingNotice && <aside class="sync-notice" role="status"><p>新しい端末で同期が完了しました。これからの記録も自動で同期します。</p><button type="button" onClick={() => setPairingNotice(false)}>閉じる</button></aside>}<AppScreens port={port} /></>;
}

function AppScreens({ port }: { port: ApplicationPort }) {
  const lanPreview = karutaPreview && window.isSecureContext === false;
  const [battle, setBattle] = useState<{ poems: Poem[]; invite: string } | null>(null);
  const [battleInvite, setBattleInvite] = useState(incomingBattle);
  useEffect(() => {
    if (!battleEndpoint) return;
    function acceptInvite() {
      const token = takeBattleInvite();
      if (token) setBattleInvite(token);
    }
    window.addEventListener('hashchange', acceptInvite);
    return () => window.removeEventListener('hashchange', acceptInvite);
  }, []);
  const [karuta, setKaruta] = useState<{ practiceIds?: string[]; mode: KarutaMode; poems: Poem[]; range?: { from: number; to: number }; restored?: PreparedKarutaResumeV03; resumeKey?: string; startMission?: boolean; view?: 'free' | 'list' | 'flow' | 'album' } | null>(null);
  const [screen, setScreen] = useState<'home' | 'sync' | 'picker' | 'session' | 'review-error' | 'result-loading' | 'result' | 'history-loading' | 'history'>(new URL(window.location.href).searchParams.has('join') ? 'sync' : 'home');
  const [routeMotion, setRouteMotion] = useState<RouteDirection | null>(null);
  const starting = useRef(false);
  const [startError, setStartError] = useState(false);
  const [startBusy, setStartBusy] = useState(false);
  const resumeFlow = useResumeFlowV03();
  const resumeEnabled = Boolean(port.readResumeLedgerV03);
  const [resumeDisplay, setResumeDisplay] = useState<{ draft: DraftV03; mode: string; detail: string; revision: number } | null>(null);
  /** 続きの案内を一度でも調べ終えたか。ホームはこれを待ってから出す（後からカードが差し込まれて画面がずれないように）。 */
  const [resumeChecked, setResumeChecked] = useState(false);
  const homePosition = useRef<PagePosition>();
  const homeData = useRef<HomeData>({});
  const historyPosition = useRef<PagePosition>();
  function navigateScreen(next: typeof screen, direction: RouteDirection = 'forward') {
    if (direction === 'forward' && screen === 'home' && next !== 'home') homePosition.current = capturePagePosition();
    if (direction === 'forward' && screen === 'history' && next !== 'history') historyPosition.current = capturePagePosition();
    setRouteMotion(direction);
    setScreen(next);
  }
  const [selected, setSelected] = useState<Selection | null>(null);
  // **設定の出所は保存領域ひとつである。** ここで既定値を持つと、`Home` が読み込んだ設定を
  // 知らないまま `Session` へ配り、出題中の設定変更が古い値ごと保存領域へ書き戻される
  // （発注074 工程1：学年と「確認済み」の印が消える）。読み込みは `Home` から受け取る。
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | 'off'>('off');
  const syncStopRef = useRef<(() => void) | null>(null);
  // 購読を張り直す合図。**記録を消すあいだだけ止める**のに使う。
  const [syncEpoch, setSyncEpoch] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [history, setHistory] = useState<HistorySummary | null>(null);
  const [historyInitialTab, setHistoryInitialTab] = useState<'習熟度' | 'データ管理'>('習熟度');
  const [syncReturn, setSyncReturn] = useState<'home' | 'history'>('home');
  const [saveFailure, setSaveFailure] = useState(false);
  useEffect(() => {
    if (settings?.syncJoinRequest) navigateScreen('sync');
  }, [settings?.syncJoinRequest]);
  useEffect(() => {
    if (syncStatus === 'connected' && !settings?.syncJoinRequest) writeInstallHandoff(settings);
    else if (settings && !settings.syncEnabled) writeInstallHandoff(null);
  }, [syncStatus, settings?.syncEnabled, settings?.syncCode, settings?.syncJoinRequest]);

  // 統計は「終わった日」だけを送る。起動時に1度だけ試み、失敗は送信待ちへ回す。
  // **画面には何も出さない**——通信の失敗で学習を妨げない（APP_SPEC §11）。
  // 順序が要る。**先に古い日を読んで送り、そのあと今日の分を数え始める**——
  // 逆にすると、まだ送っていない前日の数を今日として数え直してしまう。
  useEffect(() => {
    void flushStats(port).then(() => port.countUi?.('pageViews', new Date().toISOString().slice(0, 10)));
  }, [port]);

  useEffect(() => {
    if (lanPreview) return;
    if (!appConfig.features.sync || !settings?.syncEnabled || !settings.syncCode) {
      setSyncStatus('off');
      // 同期していない端末では送信待ちを溜めない。保存の口は同期の有無を知らないまま 1 件積むためである。
      // `settings` が null の間は「同期しているか」がまだ分からないので捨てない。
      if (settings) void port.clearSyncQueue?.();
      return;
    }
    const stop = startSync(settings, port, setSettings, setSyncStatus, { karuta: karutaEnabled });
    // **止める手を外から呼べるように持っておく。** 記録を消す前に購読を解く必要があり、
    // 画面の描き直しを待つと、その隙の snapshot で消した記録が戻ってくる。
    syncStopRef.current = stop;
    return () => { syncStopRef.current = null; stop(); };
    // `settings === null` も依存に要る。`syncEnabled` を持たない設定では
    // 読み込み前後でどちらも undefined になり、読み終えたことを依存の変化として拾えない。
  }, [port, settings === null, settings?.syncEnabled, settings?.syncCode, settings?.syncProtocol, syncEpoch, lanPreview]);

  /**
   * 購読だけ止める。設定は変えない。**記録を消すあいだの書き戻しを防ぐ。**
   * 消したあとに届いた古い snapshot が、消した記録をそのまま書き戻す
   * （2026-09-23 に公開版で実測：クラウドは空になったのに端末へ 12 件戻った）。
   */
  function pauseSync(): void {
    syncStopRef.current?.();
    syncStopRef.current = null;
  }

  /** 止めた購読を張り直す。設定はそのままなので、同じ同期グループへ戻る。 */
  function resumeSync(): void {
    setSyncEpoch((value) => value + 1);
  }

  /** 同期先の記録を消す。合言葉が無ければ何もしない。 */
  async function deleteRemoteRecords(): Promise<boolean> {
    if (!settings?.syncCode) return false;
    const [{ deleteAllRecords }, { houseIdFor }] = await Promise.all([
      import('@koten/shared/sync/client'),
      import('@koten/shared/sync/crypto'),
    ]);
    return await deleteAllRecords(await houseIdFor(settings.syncCode)) === 'ok';
  }

  /**
   * 同期を止める。**消す前に止めるのに使う**——止めないと消した記録が戻ってくる。
   * 設定を書くだけでは足りない。購読が解けるのは画面の描き直しのあとで、
   * その隙に届いた snapshot が消した記録を書き戻す。**先に購読を解いてから設定を書く。**
   */
  async function stopSync(): Promise<boolean> {
    if (!settings) return false;
    syncStopRef.current?.();
    syncStopRef.current = null;
    return saveSyncSettings({ ...settings, syncEnabled: false, syncCode: undefined, syncSeededFor: undefined, syncJoinRequest: undefined });
  }

  async function saveSyncSettings(next: UserSettings): Promise<boolean> {
    const saved = await port.saveSettings(next);
    if ('reason' in saved) return false;
    setSettings(next);
    return true;
  }

  // 記録は取り込みと削除で変わる。集計を 1 か所に置き、開くときと読み直すときで同じ形を使う。
  const historyPoemIds = Array.from({ length: 100 }, (_, index) => `p${String(index + 1).padStart(3, '0')}`);
  // **目録も渡す。** 完全制覇は段8 の制覇で決まり、段はイベントではなく問題が持つ。
  // 記録を開いたときに受け取った目録を覚えておく——読み直しでも同じものを使う。
  const [catalogue, setCatalogue] = useState<PublishedQuestion[]>([]);
  // **歌も覚えておく。** 一覧に初句を出すのに要る。目録と同じ理由で、
  // 開いたときに受け取ったものを読み直しでも使う。
  const [historyPoems, setHistoryPoems] = useState<Poem[]>([]);
  useEffect(() => {
    if (screen !== 'history') return;
    const update = () => readHistory((events, support) => setHistory(summarize(events, catalogue, historyPoems, support)));
    window.addEventListener('koten:remote-records', update);
    return () => window.removeEventListener('koten:remote-records', update);
  }, [screen, port, catalogue, historyPoems]);
  const summarize = (events: Awaited<ReturnType<typeof port.listEvents>>, questions: PublishedQuestion[] = catalogue, poems: Poem[] = historyPoems, support?: HistorySupport) => summarizeHistory({ events, poemIds: historyPoemIds, questions, poems, ...(support && { support }) });
  /**
   * 暗記のイベントと、かるたが使える版ではかるた系の補助を読む。
   * **かるたが使えない版は従来と同じ 1 回の読み込みにする**（待ちの拍を増やさない）。
   */
  function readHistory(then: (events: Awaited<ReturnType<typeof port.listEvents>>, support?: HistorySupport) => void) {
    if (!karutaEnabled) { void port.listEvents().then((events) => then(events)); return; }
    void Promise.all([port.listEvents(), loadKarutaSupport()]).then(([events, support]) => then(events, support));
  }
  /** 記録が変わったあとの読み直し。画面は切り替えない。 */
  function reloadHistory() {
    readHistory((events, support) => setHistory(summarize(events, catalogue, historyPoems, support)));
  }

  /**
   * 出題方式は習熟度で決まる（発注081）。**得点は呼び出し側が渡す。**
   * ここで読み直すと、開始のたびに記録を二度読み、画面の切り替えが 1 拍遅れる。
   * どちらの入口も既にイベントを読んでいるので、その場で計算した値をそのまま渡す。
   */
  function startPlanned(input: { session: LearningSession; cardNumbers: readonly number[]; questions: PublishedQuestion[]; poems: Poem[]; answerMode?: AnswerMode; includeAuthors?: boolean; masteryScores: Readonly<Record<string, number>>; progress?: RungProgress; rungAdjust?: RungAdjust; answered?: ReadonlySet<string> }) {
    const planned = planQuestions(input.session.entry, input.questions, input.cardNumbers, input.session.seed ?? '', input.session.order, input.includeAuthors, input.masteryScores, input.progress, input.rungAdjust, input.answered);
    if (!planned.length) throw new Error('No questions available.');
    setSelected((current) => current ? { ...current, entry: input.session.entry, range: { from: input.session.from, to: input.session.to }, questions: input.questions, poems: input.poems, answerMode: input.answerMode ?? current.answerMode, planned, session: input.session, progress: input.progress, masteryScores: input.masteryScores } : { entry: input.session.entry, range: { from: input.session.from, to: input.session.to }, questions: input.questions, poems: input.poems, answerMode: input.answerMode ?? 'screen', planned, session: input.session, progress: input.progress, masteryScores: input.masteryScores });
    navigateScreen('session');
  }

  function newSession(input: { entry: EntryId; range: { from: number; to: number }; order: UserSettings['order']; seed: string; cardNumbers: readonly number[]; questions: PublishedQuestion[]; includeAuthors?: boolean; masteryScores: Readonly<Record<string, number>>; progress?: RungProgress; rungAdjust?: RungAdjust; answered?: ReadonlySet<string> }) {
    const questionCount = planQuestions(input.entry, input.questions, input.cardNumbers, input.seed, input.order, input.includeAuthors, input.masteryScores, input.progress, input.rungAdjust, input.answered).length;
    return createSession({ sessionId: createLocalId(), range: input.range, entry: input.entry, order: input.order, seed: input.seed, startedOn: new Date().toISOString().slice(0, 10), questionCount });
  }

  /**
   * **その回かぎりの手動調整（`rungAdjust`）は引数で受ける**（発注086・§4.2）。
   * 設定へ書き込まない——書き込むと次に始めたときも下がったままになり、
   * すでに天井へ達した段を延々と練習することになる（加算が 0 のまま）。
   */
  async function prepareLearningStartV03(entry: EntryId, range: { from: number; to: number }, order: UserSettings['order'], questions: PublishedQuestion[], poems: Poem[], answerMode: AnswerMode, includeAuthors = true, rungAdjust: RungAdjust = 0) {
    const events = port.readResumeLedgerV03 ? (await port.readResumeLedgerV03()).events : await port.listEvents();
    const plan = planResume(range, events);
    const seed = createSeed(Math.random);
    // **同じ得点を問題数の計算と計画の両方へ渡す。** 別々に取ると内訳と「全何問」が食い違う。
    const masteryScores = computeMastery(events).scores;
    // **同じ進み具合を問題数の計算と計画の両方へ渡す。** 別々に取ると内訳と「全何問」が食い違う。
    const progress = progressFrom(events, questions);
    /*
     * **同じ段の中をまんべんなく回す**（依頼者・2026-09-15）。制覇＝その段を全部一度は正解する、
     * なので同じ句ばかり出ると段が上がらない。**問題数の計算と計画へ同じものを渡す。**
     *
     * **復元（`onResume`）へは渡さない。** 復元は保存した種から同じ並びを作り直す経路であり、
     * 解いた数で選び方が変わると、中断前と違う問題が出る。
     */
    const answered = answeredFrom(events);
    const session = newSession({ entry, range, order, seed, cardNumbers: plan.cardNumbers, questions, includeAuthors, masteryScores, progress, rungAdjust, answered });
    if (!session.questionCount) throw new Error('No questions available.');
    const saved = await port.saveSession(session);
    if ('reason' in saved) throw new Error('Could not save practice.');
    // Prepare/apply boundary for useResumeFlowV03.activate. Never navigate before the receipt.
    return { learningId: session.sessionId, apply: () => startPlanned({ session, cardNumbers: plan.cardNumbers, questions, poems, answerMode, includeAuthors, masteryScores, progress, rungAdjust, answered }) };
  }

  async function readResumeContext() {
    if (!port.readResumeLedgerV03) throw new Error('Resume ledger unavailable.');
    const journal = await resumeFlow.load();
    const ledger = await port.readResumeLedgerV03();
    const last = journal.revision > 0 ? ledger.sessions.find(row => row.sessionId === journal.activeLearningId && !row.completed) ?? null : ledger.sessions.filter(row => !row.completed).at(-1) ?? null;
    return { journal, ledger, last };
  }
  async function prepareLearningResumeV03(draft: DraftV03) {
    if (draft.kind !== 'learning' || !port.readResumeLedgerV03) throw new Error('This mode cannot yet resume here.');
    const ledger = await port.readResumeLedgerV03();
    const session = resolveLearningDraftV03(draft, ledger.sessions);
    if (!session) throw new Error('Practice is no longer available.');
    const questions = homeData.current.questions ?? selected?.questions ?? [];
    const poems = homeData.current.poems ?? selected?.poems ?? [];
    const plan = planResume(session, ledger.events);
    if (!plan.remainingInRange || !poems.length || !questions.length) throw new Error('Practice is no longer available.');
    const masteryScores = computeMastery(ledger.events).scores;
    const progress = progressFrom(ledger.events, questions);
    const input = { session, cardNumbers: plan.cardNumbers, questions, poems, answerMode: 'screen' as const, masteryScores, progress };
    if (!planQuestions(session.entry, questions, plan.cardNumbers, session.seed ?? '', session.order, undefined, masteryScores, progress).length) throw new Error('No questions available.');
    return { learningId: session.sessionId, apply: () => { setKaruta(null); startPlanned(input); } };
  }
  async function prepareKarutaDraft(draft: Exclude<DraftV03, { kind: 'learning' }>, loadImages: boolean) {
    if (!karutaEnabled || (draft.kind === 'mission' && !missionEnabled)) throw new Error('Practice is unavailable in this edition.');
    const poems = homeData.current.poems ?? selected?.poems ?? await loadJson(new URL('./data/generated/poems.json', import.meta.url), parsePoems);
    const { prepareKarutaResumeV03 } = await import('./karuta/prepare-resume-v03.ts');
    return { poems, restored: await prepareKarutaResumeV03(draft, poems, missionEnabled, loadImages) };
  }
  async function prepareResumeV03(draft: DraftV03) {
    if (draft.kind === 'learning') return prepareLearningResumeV03(draft);
    const { poems, restored } = await prepareKarutaDraft(draft, true);
    const mode: KarutaMode = restored.kind === 'recall' ? 'kimariji' : restored.kind === 'mission' ? 'tomofuda' : 'practice';
    const resumeKey = createLocalId();
    return { learningId: null, apply: () => { navigateScreen('home'); setKaruta({ mode, poems, restored, resumeKey }); } };
  }
  function canOfferLearning(draft: DraftV03 | null, ledger: Awaited<ReturnType<NonNullable<ApplicationPort['readResumeLedgerV03']>>>) {
    if (draft?.kind !== 'learning') return null;
    const session = resolveLearningDraftV03(draft, ledger.sessions);
    if (!session) return null;
    const plan = planResume(session, ledger.events);
    return plan.remainingInRange ? { draft, ...describeResumeV03(draft, plan.remainingInRange) } : null;
  }
  async function canOfferDraft(draft: DraftV03 | null, ledger: Awaited<ReturnType<NonNullable<ApplicationPort['readResumeLedgerV03']>>>) {
    if (!draft || draft.kind === 'learning') return canOfferLearning(draft, ledger);
    try {
      const { restored } = await prepareKarutaDraft(draft, false);
      return { draft, ...describeResumeV03(draft, undefined, restored.kind === 'mission' ? restored.run.mission.title : undefined) };
    } catch { return null; }
  }
  useEffect(() => {
    if (!resumeEnabled || screen !== 'home' || karuta || resumeFlow.request) return;
    let live = true;
    const refresh = () => {
      if (starting.current) return;
      void readResumeContext().then(async ({ journal, ledger, last }) => {
        const offer = await canOfferDraft(offerResumeV03(journal, last), ledger);
        if (live) { setResumeDisplay(offer ? { ...offer, revision: journal.revision } : null); setResumeChecked(true); }
      }).catch(() => { if (live) { setResumeDisplay(null); setResumeChecked(true); } });
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('koten:remote-records', refresh);
    return () => { live = false; window.removeEventListener('focus', refresh); window.removeEventListener('koten:remote-records', refresh); };
  }, [screen, karuta, port, resumeFlow.request]);
  async function resumeLearning() {
    if (starting.current) return;
    starting.current = true; setStartBusy(true); setStartError(false);
    try {
      const { journal, last } = await readResumeContext();
      if (!resumeDisplay || resumeDisplay.revision !== journal.revision || JSON.stringify(offerResumeV03(journal, last)) !== JSON.stringify(resumeDisplay.draft)) {
        setResumeDisplay(null);
        throw new Error('Resume offer changed; reload before retrying.');
      }
      await resumeFlow.resume({ last, prepareResume: prepareResumeV03 });
    } catch { setStartError(true); }
    finally { starting.current = false; setStartBusy(false); }
  }
  async function requestLearningExit(session: LearningSession, guard: () => void) {
    guard();
    if (!resumeFlow.journal || (resumeFlow.journal.activeLearningId !== session.sessionId && session.entry !== 'review')) throw new Error('Practice changed in another tab.');
    const ledger = await port.readResumeLedgerV03!();
    const draft = { kind: 'learning' as const, session };
    const resumable = Boolean(canOfferLearning(draft, ledger));
    const opened = resumeFlow.interrupt({ canResume: resumable,
      capture: async () => {
        guard();
        const latest = await port.readResumeLedgerV03!();
        if (!canOfferLearning(draft, latest)) throw new Error('Practice is no longer resumable.');
        return draft;
      },
      endGuard: guard,
      leave: () => navigateScreen('home', 'back'),
      lossNote: session.entry === 'exam' || session.entry === 'review' ? 'この回は途中から再開できません。' : '入力途中の回答は保存されません。',
    });
    if (!opened) throw new Error('Another operation is in progress.');
  }
  async function startNew(...args: Parameters<typeof prepareLearningStartV03>) {
    if (starting.current) return;
    starting.current = true;
    setStartBusy(true);
    setStartError(false);
    try {
      if (resumeEnabled) {
        const { journal, ledger, last } = await readResumeContext();
        const offer = await canOfferDraft(offerResumeV03(journal, last), ledger);
        await resumeFlow.activate({ last, canResume: Boolean(offer), resumeLabel: offer ? { mode: offer.mode, detail: offer.detail } : undefined,
          prepareNew: () => prepareLearningStartV03(...args), prepareResume: prepareResumeV03 });
      } else {
        const prepared = await prepareLearningStartV03(...args);
        prepared.apply();
      }
    } catch { setStartError(true); }
    finally { starting.current = false; setStartBusy(false); }
  }

  const requestKarutaInterruptV03: ResumeInterruptV03 = request => {
    const opened = resumeFlow.interrupt({ ...request, quickEnd: true, leave: () => { setKaruta(null); navigateScreen('home', 'back'); } });
    if (!opened) setStartError(true);
    return opened;
  };
  async function gateKarutaStartV03(prepare: () => Promise<() => void>) {
    if (starting.current) throw new Error('Another operation is in progress.');
    starting.current = true; setStartBusy(true); setStartError(false);
    try {
      if (!resumeEnabled) { (await prepare())(); return; }
      const { journal, ledger, last } = await readResumeContext();
      const offer = await canOfferDraft(offerResumeV03(journal, last), ledger);
        await resumeFlow.activate({ last, canResume: Boolean(offer), resumeLabel: offer ? { mode: offer.mode, detail: offer.detail } : undefined,
        prepareNew: async () => ({ learningId: null, apply: await prepare() }), prepareResume: prepareResumeV03 });
    } catch (error) { setStartError(true); throw error; }
    finally { starting.current = false; setStartBusy(false); }
  }
  function startReview(questionIds: readonly string[]) {
    if (!selected) return;
    const planned = planReviewQuestions(selected.questions, questionIds);
    if (!planned) { navigateScreen('review-error'); return; }
    const session = createSession({ sessionId: createLocalId(), range: selected.range, entry: 'review', order: selected.session?.order ?? settings?.order ?? 'number', seed: createSeed(Math.random), startedOn: new Date().toISOString().slice(0, 10), questionCount: planned.length });
    const apply = () => { setSelected({ ...selected, entry: 'review', answerMode: 'screen', planned, session, origin: selected.origin ?? { entry: selected.entry, answerMode: selected.answerMode } }); navigateScreen('session'); };
    if (resumeEnabled) void gateKarutaStartV03(async () => apply).catch(() => {}); else apply();
  }

  /**
   * 範囲選択の画面に出す自動の位置（発注086）。**読めるまで渡さない**——
   * 既定値で描くと、記録を読む前に「いまは段3」と言ってしまい、それが嘘になる。
   */
  // **画面には出さない**（依頼者・2026-09-15）。段は歌ごとに決まるので、範囲に 1 つの段を
  // 名乗ると実際の出題と食い違う。ボタンを押せるかどうかの判定にだけ使う。
  const [pickerAutoRung, setPickerAutoRung] = useState<number | undefined>(undefined);
  function openPicker(entry: EntryId, range: { from: number; to: number }, questions: PublishedQuestion[], poems: Poem[]) {
    setSelected({ entry, range, questions, poems, answerMode: 'screen' });
    setPickerAutoRung(undefined);
    navigateScreen('picker');
    void port.listEvents().then((events) => setPickerAutoRung(rangeAutoRung(range, progressFrom(events, questions), computeMastery(events).scores)));
  }

  function openHistory(questions: PublishedQuestion[], poems: Poem[], initialTab: '習熟度' | 'データ管理') {
    port.countUi?.('history', new Date().toISOString().slice(0, 10));
    setHistoryInitialTab(initialTab);
    setCatalogue(questions);
    setHistoryPoems(poems);
    navigateScreen('history-loading');
    readHistory((events, support) => { setHistory(summarize(events, questions, poems, support)); navigateScreen('history'); });
  }
  /** 読み込み済みのデータがなくても（復元入口など）正規ローダーで取り直して記録画面を開く。 */
  async function openHistoryLoaded(initialTab: '習熟度' | 'データ管理') {
    const cached = homeData.current;
    const [questions, poems] = cached.questions && cached.poems ? [cached.questions, cached.poems] : await Promise.all([
      Promise.all([
        loadJson(new URL('./data/generated/questions.blank.json', import.meta.url), parseQuestions),
        loadJson(new URL('./data/generated/questions.author.json', import.meta.url), parseQuestions),
      ]).then(([blanks, authors]) => [...blanks, ...authors]),
      loadJson(new URL('./data/generated/poems.json', import.meta.url), parsePoems),
    ]);
    openHistory([...questions], [...poems], initialTab);
  }
  function openBattle(poems: Poem[]) {
    homePosition.current = capturePagePosition();
    setRouteMotion('forward');
    setBattle({ poems, invite: battleInvite });
    setBattleInvite('');
  }
  const homeScreen = () => <Home onOpenMultiplayer={Multiplayer ? openBattle : undefined} openBattleInvite={!!battleInvite} port={port} resumeChecked={!resumeEnabled || resumeChecked} resumeOfferV03={resumeEnabled ? resumeDisplay ? { mode: resumeDisplay.mode, detail: resumeDisplay.detail, onResume: () => void resumeLearning() } : null : undefined} loadedData={homeData.current} routeMotion={routeMotion} returnPosition={homePosition.current} tomofudaPreview={missionEnabled} onOpenKaruta={karutaEnabled ? (mode, poems, range, startMission, view) => { homePosition.current = capturePagePosition(); setRouteMotion("forward"); setKaruta({ mode, poems, range, startMission, view }); } : undefined} onSettings={setSettings} syncedSettings={settings} onOpenSync={() => { setSyncReturn('home'); navigateScreen('sync'); }} onQuickStart={(range, questions, poems) => { setSettings((current) => current ? { ...current, reading: 'no-ruby' } : current); void startNew('quick', range, 'number', questions, poems, 'screen'); }} onPickEntry={(entry, range, questions, poems) => openPicker(entry, range, questions, poems ?? [])} onResume={(session, cardNumbers, questions, poems, masteryScores, progress) => startPlanned({ session, cardNumbers, questions, poems, answerMode: 'screen', masteryScores, progress })} onOpenHistory={(questions, poems) => openHistory(questions, poems, '習熟度')} />;
  // v0.3a MOT-02: one persistent viewport; its key is the committed app route, not data or question ids.
  const appRouteKey = battle ? 'karuta-invite' : Karuta && karuta ? 'karuta' : !settings ? 'home' : screen === 'session' && !(selected?.planned && selected.session) ? 'home' : screen;
  // 練習の準備中は、かるたの画面を読み込むときと同じネコチャンの読み込み表示を重ねる（2026-12-04 利用者指示）。
  const startLoader = <div class="app-start-loading"><div class="app-loading" role="status"><CatMascot /><p>練習を準備しています</p><div class="app-loading__bar" aria-hidden="true"><span /></div></div></div>;
  function renderScreen() {
  // 設定を読むのはホームである。**読み込みが済むまで他の画面へ渡さない**——
  // 既定値のまま渡すと、そこからの保存が保存済みの学年を消す（発注074 工程1）。
  if (Multiplayer && battleEndpoint && battle) return <Suspense fallback={<main aria-busy="true">対戦画面を開いています</main>}>
    <Multiplayer endpoint={battleEndpoint} poems={battle.poems} initialInvite={battle.invite}
      fullDeck={!!privateBattle} roomCapacity={battleCapacity}
      loadTitles={() => import('./achievements/shown.ts').then(({ shownTitles }) => shownTitles(port, homeData.current.questions ?? [], karutaEnabled && battle.poems.length === 100))}
      onBack={() => { setBattle(null); setRouteMotion('back'); }}
      onPractice={(practiceIds) => {
        setKaruta({ mode: 'practice', poems: battle.poems, practiceIds });
        setBattle(null);
        setRouteMotion('forward');
      }} />
  </Suspense>;
  if (Karuta && karuta) return <>{startBusy && startLoader}<Suspense fallback={<main class="loading"><h1>かるた</h1><div class="app-loading" role="status"><CatMascot /><p>かるたの画面を読み込み中</p><div class="app-loading__bar" aria-hidden="true"><span /></div></div></main>}>
    <Karuta initialPracticeIds={karuta.practiceIds} key={karuta.resumeKey ?? 'menu'} restored={karuta.restored} interrupt={resumeEnabled ? requestKarutaInterruptV03 : undefined} startGate={resumeEnabled ? gateKarutaStartV03 : undefined} listEvents={port.listEvents} routeMotion={routeMotion} poems={karuta.poems} initialMode={karuta.mode} initialView={karuta.view} initialRange={karuta.range} initialStartMission={karuta.startMission} preview={missionEnabled} onBack={() => { setRouteMotion("back"); setKaruta(null); }} onOpenDataManagement={() => { setRouteMotion('forward'); setKaruta(null); void openHistoryLoaded('データ管理'); }} />
  </Suspense></>;
  if (!settings) return homeScreen();
  if (screen === 'sync' && lanPreview) return <main class="sync-settings">
    <h1>端末間同期</h1>
    <p>スマートフォン用の確認版では、端末間同期を利用できません。</p>
    <button type="button" onClick={() => navigateScreen(syncReturn === 'history' && history ? 'history' : 'home', 'back')}>もどる</button>
  </main>;
  if (screen === 'sync') return <SyncSettings routeMotion={routeMotion} settings={settings} status={syncStatus} onChange={saveSyncSettings} onOpenHistory={() => openHistoryLoaded('習熟度')} backLabel={syncReturn === 'history' ? 'データ管理へ戻る' : 'ホームへ戻る'} onBack={() => navigateScreen(syncReturn === 'history' && history ? 'history' : 'home', 'back')} />;
  if (screen === 'picker' && selected) return <RangePicker routeMotion={routeMotion} entry={selected.entry} range={selected.range} order={settings.order} autoRung={pickerAutoRung} onBack={() => navigateScreen('home', 'back')} onStart={(range, order, answerMode, includeAuthors, rungAdjust) => {
    void startNew(selected.entry, range, order, selected.questions, selected.poems, answerMode, includeAuthors, rungAdjust);
    setSettings({ ...settings, order });
  }} />;
  if (screen === 'session' && selected?.planned && selected.session) {
    const session = selected.session;
    return <Session routeMotion={routeMotion} questions={selected.planned} progress={selected.progress} masteryScores={selected.masteryScores} poems={selected.poems} entry={selected.entry} answerMode={selected.answerMode} sessionId={session.sessionId} port={port} settings={settings} onSettings={setSettings} onBack={() => navigateScreen('home', 'back')} onRequestExit={resumeEnabled ? guard => requestLearningExit(session, guard) : undefined} onComplete={async (outcomes) => {
      navigateScreen('result-loading');
      const saved = await port.saveSession(completeSession(session));
      setSaveFailure('reason' in saved);
      if (resumeEnabled && !('reason' in saved)) {
        try { await resumeFlow.change({ kind: 'end' }); }
        catch { setSaveFailure(true); }
      }
      const allEvents = await port.listEvents();
      const support = karutaEnabled ? await loadKarutaSupport() : undefined;
      const poemIds = Array.from({ length: selected.range.to - selected.range.from + 1 }, (_, index) => `p${String(selected.range.from + index).padStart(3, '0')}`);
      setResult(summarizeSession({ sessionId: session.sessionId, range: selected.range, outcomes, allEvents, poemIds, today: new Date().toISOString().slice(0, 10),
        ...(support && { support: new Map([...support.byPoem].map(([poemId, value]) => [poemId, value.K])) }) }));
      navigateScreen('result');
    }} />;
  }
  if (screen === 'result-loading') return <main class="loading" aria-live="polite">結果を読み込んでいます。</main>;
  if (screen === 'review-error') return <main class="session"><p role="alert">この問題は表示できません。ホームに戻ってやり直してください。</p><button type="button" onClick={() => navigateScreen('home', 'back')}>ホームへ戻る</button></main>;
  if (screen === 'history-loading') return <main class="loading" aria-live="polite">記録を読み込んでいます。</main>;
  if (screen === 'history' && history) return <History routeMotion={routeMotion} returnPosition={historyPosition.current} summary={history} onOpenAlbum={missionEnabled && historyPoems.length === 100 ? () => { historyPosition.current = capturePagePosition(); setRouteMotion('forward'); setKaruta({ mode: 'tomofuda', poems: historyPoems, view: 'album' }); } : undefined} onHome={() => navigateScreen('home', 'back')} port={port} onChanged={reloadHistory} initialTab={historyInitialTab} poems={historyPoems} questions={catalogue} karutaEnabled={karutaEnabled} missionEnabled={missionEnabled} onOpenSync={appConfig.features.sync ? () => { setHistoryInitialTab('データ管理'); setSyncReturn('history'); navigateScreen('sync'); } : undefined} syncEnabled={settings.syncEnabled} syncCode={settings.syncCode} onDeleteRemote={deleteRemoteRecords} onStopSync={stopSync} onPauseSync={pauseSync} onResumeSync={resumeSync} />;
  if (screen === 'result' && result && selected) {
    // 結果に残った問題でも、壊れた穴埋めは再確認画面を作れない。押すと必ず失敗する
    // 導線を出さず、作者問題は既存の選択式 UI で再確認へ通す（発注074 工程16）。
    const retryQuestionIds = result.retryQuestionIds.filter((questionId) => planReviewQuestions(selected.questions, [questionId]) !== null);
    return <><>{saveFailure && <p class="result-save-failure" role="alert">保存に失敗しました。結果は表示しています。</p>}</><Result result={{ ...result, retryQuestionIds }} poems={selected.poems} onRetryWeak={startReview} onRetrySame={() => {
    const origin = selected.origin ?? { entry: selected.entry, answerMode: selected.answerMode };
    void startNew(origin.entry, selected.range, settings.order, selected.questions, selected.poems, origin.answerMode);
    }} onHome={() => navigateScreen('home', 'back')} /></>;
  }
  return homeScreen();
  }
  return <>{startError && <p role="alert">練習を開始できませんでした。記録を確認して、もう一度お試しください。</p>}{startBusy && startLoader}<div style={{ display: 'contents' }} inert={startBusy}><RouteViewportV03 routeKey={appRouteKey} direction={routeMotion ?? 'none'} ready={!appRouteKey.endsWith('-loading')} returnPosition={appRouteKey === 'home' ? homePosition.current : appRouteKey === 'history' ? historyPosition.current : null}>{renderScreen()}</RouteViewportV03></div>{resumeFlow.request && <ExitDialogV03 request={resumeFlow.request} onAction={resumeFlow.perform} onDismiss={resumeFlow.dismiss} />}</>;
}

/**
 * 利用番号を**同じ端末で使い続ける**（APP_SPEC §11）。
 * 毎回作り直すと、日ごとに別人として数えられ、**反復利用も匿名利用番号数も測れなくなる。**
 * 保存に無いときだけ作り、そのまま設定へ書き戻す。氏名・端末情報からは作らない。
 */
async function keepClientNumber(port: ApplicationPort, settings: UserSettings | null): Promise<string> {
  if (settings?.deviceId !== undefined && isClientNumber(settings.deviceId)) return settings.deviceId;
  const created = createClientNumber((length) => crypto.getRandomValues(new Uint8Array(length)));
  if (settings !== null) await port.saveSettings({ ...settings, deviceId: created });
  return created;
}

/**
 * 終わった日の統計を送る。**例外を投げない。** 送れなければ送信待ちへ残し、次の起動で再び試す。
 * 保持期間を過ぎた送信待ちは捨てる（`selectOutbox`）。
 */
export async function flushStats(port: ApplicationPort): Promise<void> {
  try {
    if (!STATS_COLLECTION_ENABLED) return;
    const consent = await port.loadSettings();
    if (!canSendStats(consent)) return;
    const today = statsDay();
    const send = createHttpSend();

    const finished = finishedDay(port.rawUiCounters?.(), today);
    if (finished && canSendDay(consent, finished.localDate) && port.listSessionsAll && port.listReportsAll) {
      const [events, sessions, reports, settings] = await Promise.all([port.listEvents(), port.listSessionsAll(), port.listReportsAll(), port.loadSettings()]);
      const poemIds = Array.from({ length: 100 }, (_, index) => `p${String(index + 1).padStart(3, '0')}`);
      const facts = summarizeDailyStats({ localDate: finished.localDate, events, sessions, reports, poemIds });
      const payload = buildStatsPayload({
        clientNumber: await keepClientNumber(port, settings),
        localDate: finished.localDate, product: 'hyakunin', grade: settings?.grade ?? '',
        counters: finished, appVersion: appConfig.appVersion, dataVersion: appConfig.dataVersion,
        expiresAt: expiresAtFrom(finished.localDate),
      }, facts);
      const result = await sendStats({ payload, allowed: true, send });
      if (result === 'retry' && port.enqueueStats) {
        await port.enqueueStats({ outboxId: createLocalId(), kind: 'stats', payload: payload as unknown as Record<string, unknown>, createdOn: finished.localDate });
      }
    }

    if (!port.listStats || !port.removeStats) return;
    const { send: pending, drop } = selectOutbox([...(await port.listStats())], today);
    for (const item of drop) await port.removeStats(item.outboxId);
    for (const item of pending) {
      if (item.kind !== 'stats') continue;
      if ((await sendStats({ payload: item.payload, allowed: true, send })) === 'sent') await port.removeStats(item.outboxId);
    }
  } catch {
    // 統計の都合で学習を止めない。
  }
}

/** index.html の起動画面が用意する。開発中は CSS を別に読まないので ready がない。 */
const boot = (window as { hyakuninBoot?: { ready: Promise<unknown> | null; fail: () => void } }).hyakuninBoot;

function start() {
  applyTheme(savedTheme());
  const mount = document.getElementById('app');
  keepStorage();
  if (mount) { installPressPuyo(); render(<ErrorBoundary><App /></ErrorBoundary>, mount); }
  // index.html の起動画面（ネコと読み込みバー）は、最初の画面を描いたら外す。
  document.getElementById('boot')?.remove();
  if (import.meta.env.PROD && import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') keepForNextTime();
}

/** 2 回目からは端末に残した画面で開く（sw-template.js）。最初の表示の通信を邪魔しないよう、読み込みが済んでから始める。 */
function keepForNextTime() {
  if (!('serviceWorker' in navigator)) return;
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const register = () => { void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

if (boot?.ready) void boot.ready.then(start, () => {});
else start();
