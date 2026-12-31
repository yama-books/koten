import { ThemePicker } from '../components/ThemePicker.tsx';
import { SisterApps } from '../components/SisterApps.tsx';
import { useLoadFallback } from '../../domain/load-fallback.ts';
import { createLocalId } from '../../domain/local-id.ts';
import { capturePagePosition, type PagePosition } from '../motion/page-position.ts';
import { useRouteArrival, type RouteDirection } from '../motion/route-arrival.ts';
import { appConfig } from "@koten/shared/app-config";
import { NavigationHeaderV03, ResumeOfferV03 } from "../components/NavigationV03.tsx";
import type { Session, UserSettings } from "@koten/shared/domain/event";
import { loadJson } from "@koten/shared/data/load";
import { GradePicker } from "@koten/shared/grade-picker";
import { DECLINED_GRADE } from '@koten/shared/domain/event';
import { StatsNotice } from "@koten/shared/stats-notice";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { lazy, Suspense } from "preact/compat";

const HomeMission = lazy(() => import("../../karuta/HomeMission.tsx"));
const HomeKarutaCount = lazy(() => import("../../karuta/HomeKarutaCount.tsx"));
import { parsePoems, type Poem } from "../../data/schema.ts";
import {
  parseQuestions,
  type PublishedQuestion,
} from "../../data/question-schema.ts";
import {
  CHUNK_CARD_COUNT,
  ENTRY_LABELS,
  ENTRY_RULES,
  isEntryAvailable,
  type EntryId,
} from "../../domain/entry.ts";
import { buildViewEvent } from "../../domain/record.ts";
import { STATS_COLLECTION_ENABLED, statsDay } from "../../domain/stats.ts";
import { progressFrom, type RungProgress } from "../../domain/entry.ts";
import { normalizeRange, parseRange, splitIntoChunks } from "../../domain/range.ts";
import { planResume, type ResumePlan } from "../../domain/resume.ts";
import { computeMastery } from "@koten/shared/domain/mastery/compute";
import { resolveActiveRange } from "../../domain/session.ts";
import { createMemoryPort } from "../../domain/ports.ts";
import type { ApplicationPort } from "../adapters/indexeddb-port.ts";
import { initialSettings, loadUserSettings } from "../settings.ts";
import { PoemToolbar, PoemNumber } from "../components/PoemToolbar.tsx";
import { SyncInstallGuide } from '../components/SyncInstallGuide.tsx';
import { InstallSteps, installPlatform } from '../components/InstallSteps.tsx';
import { MotionDisclosure } from '../motion/MotionDisclosure.tsx';
import { MenuIcon } from "../components/MenuIcon.tsx";
import { imageCardsEnabled, imageSource } from "../../karuta/cards.ts";
import { CatMascot } from "../components/CatMascot.tsx";
import { HomeRangePickerV02 } from "../components/HomeRangePickerV02.tsx";

export type HomeData = { poems?: Poem[]; questions?: PublishedQuestion[] };

type Props = {
  loadedData?: HomeData;
  resumeOfferV03?: { mode: string; detail: string; onResume: () => void } | null;
  /** 続きの案内を調べ終えたか。渡さなければ調べ終えたものとして扱う。 */
  resumeChecked?: boolean;
  routeMotion?: RouteDirection | null;
  returnPosition?: PagePosition | null;
  port?: ApplicationPort;
  onPickEntry?: (
    entry: EntryId,
    range: { from: number; to: number },
    questions: PublishedQuestion[],
    poems: Poem[],
  ) => void;
  onQuickStart?: (
    range: { from: number; to: number },
    questions: PublishedQuestion[],
    poems: Poem[],
  ) => void;
  onResume?: (
    session: Session,
    cardNumbers: readonly number[],
    questions: PublishedQuestion[],
    poems: Poem[],
    /** 作者問題の方式を決める項目別得点（発注081）。再開の計画と同じイベントから作る。 */
    masteryScores: Readonly<Record<string, number>>,
    /** 歌ごとの段の進み具合（発注084）。得点と同じイベントから作る。 */
    progress: RungProgress,
  ) => void;
  /** 記録を開く。**目録も渡す**——完全制覇は段8 の制覇で決まり、段は問題が持つ（発注084）。 */
  /** 歌も渡す。**一覧に初句を出すため**——番号だけでは歌を思い出せない。 */
  onOpenHistory?: (questions: PublishedQuestion[], poems: Poem[]) => void;
  /** 読み込んだ設定と、書き換えた設定を上へ渡す。**設定の出所は保存領域ひとつである。** */
  onSettings?: (settings: UserSettings) => void;
  syncedSettings?: UserSettings | null;
  onOpenSync?: () => void;
  onOpenMultiplayer?: (poems: Poem[]) => void;
  openBattleInvite?: boolean;
  onOpenKaruta?: (mode: 'practice' | 'kimariji' | 'tomofuda', poems: Poem[], range: { from: number; to: number }, startMission?: boolean, view?: 'free' | 'list' | 'flow' | 'album') => void;
  tomofudaPreview?: boolean;
  poems?: Poem[];
  questions?: PublishedQuestion[];
};
/** 再開に要るものは1つの状態にまとめる。**得点だけ別に読むと、計画と方式が別の時点を指す。** */
type Restorable = { session: Session; plan: ResumePlan; masteryScores: Readonly<Record<string, number>>; progress: RungProgress };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const installNoticeKey = "hyakunin:install-notice-dismissed";
const installNoticeSessionKey = "hyakunin:install-notice-session-hidden";
const syncIntroSessionKey = "hyakunin:sync-intro-session-dismissed";
const syncIntroForeverKey = "hyakunin:sync-intro-forever-dismissed";

/*
 * 学年は初回には聞かず、使った日が3日目になったときに一度だけアンケートとして聞く（2026-12-24 利用者指示）。
 * 続けて使う人に絞って聞くためで、答えなかった人にも二度と聞かない。日数は端末ごとに数える。
 *
 * 利用状況を集計するお知らせも、初めての画面には出さず、このアンケートの中で初めて出す（2026-12-30 利用者指示）。
 * どちらかのボタンを押すまで `noticeConfirmed` は偽のままなので、それまでは何も送らない（domain/stats.ts の canSendStats）。
 * 「答えない」は学年を答えないという意味で、集計を断る操作ではない（APP_SPEC §11 の裁定）。そのことは画面にも書く。
 */
const visitDaysKey = "hyakunin:visit-days";
const gradeSurveyKey = "hyakunin:grade-survey-done";
const SURVEY_DAY = 3;
/** 端末間同期の案内は、初めて開いた人には出さず、別の日にもう一度使った人から出す（2026-12-30 利用者指示）。 */
const SYNC_INTRO_DAY = 2;
function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
/** Counts today among the days this device has opened the app, keeping only as many as the survey needs. */
function countVisitDay(): number {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(visitDaysKey) ?? "[]");
    const days = Array.isArray(stored) ? stored.filter((day): day is string => typeof day === "string") : [];
    const today = localDay();
    const next = days.includes(today) ? days : [...days, today].slice(-SURVEY_DAY);
    window.localStorage.setItem(visitDaysKey, JSON.stringify(next));
    return next.length;
  } catch { return 0; }
}
function gradeSurveyWasDone() {
  try { return window.localStorage.getItem(gradeSurveyKey) === "true"; }
  catch { return false; }
}

function syncIntroWasDismissed() {
  try { return window.localStorage.getItem(syncIntroForeverKey) === "true" || window.sessionStorage.getItem(syncIntroSessionKey) === "true"; }
  catch { return false; }
}

function isStandaloneLaunch() {
  return window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function installNoticeWasDismissed() {
  try {
    return window.localStorage.getItem(installNoticeKey) === "true";
  } catch {
    return false;
  }
}

function installNoticeWasSessionHidden() {
  try {
    return window.sessionStorage.getItem(installNoticeSessionKey) === "true";
  } catch {
    return false;
  }
}

function rememberInstallNoticeSessionHidden() {
  try {
    window.sessionStorage.setItem(installNoticeSessionKey, "true");
  } catch {
    // 保存できなくても、この表示のあいだは閉じたままになる。
  }
}

/** 共有ボタンの形。conj・vintage-kana の案内と同じ図形にそろえる。 */
function ShareIcon() {
  return (
    <svg class="install-guide__icon" viewBox="0 0 24 24" role="img" aria-label="共有" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
    </svg>
  );
}

function rememberInstallNoticeDismissal() {
  try {
    window.localStorage.setItem(installNoticeKey, "true");
  } catch {
    // プライベートブラウズなどで保存できなくても、案内そのものは使える。
  }
}
// 統計を実際に送信する導線ができるまで、同意と学年選択は表示しない。
// 部品・設定値は、その導線を実装するときに同じ契約のまま再利用する。
// 収集の切り替えは `domain/stats.ts` の1か所から引く。ここに真偽を直書きしない。
const statsCollectionEnabled = STATS_COLLECTION_ENABLED;
// 読み込み先は静的な文字列で書くこと。テンプレートリテラルにすると、バンドラが
// data/generated/ を丸ごと走査して全ファイルを公開成果物へ出力する（HANDOFF §8 の F-4）。
const poemsUrl = new URL("../../data/generated/poems.json", import.meta.url);
const blankQuestionsUrl = new URL(
  "../../data/generated/questions.blank.json",
  import.meta.url,
);
const authorQuestionsUrl = new URL(
  "../../data/generated/questions.author.json",
  import.meta.url,
);
const memoryPort = {
  ...createMemoryPort(),
  saveLocalReport: async () => true,
} as ApplicationPort;

export function Home({
  routeMotion = null,
  returnPosition,
  port,
  onPickEntry,
  onQuickStart,
  onResume,
  onOpenHistory,
  onSettings,
  syncedSettings,
  onOpenSync,
  onOpenKaruta,
  onOpenMultiplayer,
  openBattleInvite,
  tomofudaPreview,
  poems: suppliedPoems,
  questions: suppliedQuestions,
  loadedData,
  resumeOfferV03,
  resumeChecked = true,
}: Props) {
  const activePort = port ?? memoryPort;
  const initialRange = parseRange(window.location.search);
  const [poems, setPoems] = useState<Poem[] | null>(suppliedPoems ?? loadedData?.poems ?? null);
  // 練習と対戦がそろうときだけ横に並べ、片方だけなら幅いっぱいの1枚にする。
  const karutaPair = !!tomofudaPreview && !!onOpenMultiplayer;
  useEffect(() => {
    if (openBattleInvite && poems?.length === 100) onOpenMultiplayer?.(poems);
  }, [openBattleInvite, poems, onOpenMultiplayer]);
  const [questions, setQuestions] = useState<PublishedQuestion[]>(
    suppliedQuestions ?? loadedData?.questions ?? [],
  );
  const [poemsFailed, setPoemsFailed] = useState(false);
  const [poemAttempt, setPoemAttempt] = useState(0);
  const [questionStatus, setQuestionStatus] = useState<"loading" | "ready" | "failed">(
    suppliedPoems || suppliedQuestions || loadedData?.questions ? "ready" : "loading",
  );
  const [questionAttempt, setQuestionAttempt] = useState(0);
  const questionsReady = questionStatus === "ready";
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [activeRange, setActiveRange] = useState({
    from: initialRange.from,
    to: initialRange.to,
  });
  const [current, setCurrent] = useState(initialRange.from);
  const [viewing, setViewing] = useState(false);
  const [authorPractice, setAuthorPractice] = useState(false);
  const [authorOpen, setAuthorOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [viewSessionId] = useState(() => createLocalId());
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  // 読み込みが長引いても、ホームを出さないままにはしない。
  const settleTimedOut = useLoadFallback(1500);
  const [pendingGrade, setPendingGrade] = useState<string | undefined>();
  const [restorable, setRestorable] = useState<Restorable | null>(null);
  const [standalone] = useState(isStandaloneLaunch);
  const [installDismissed, setInstallDismissed] = useState(installNoticeWasDismissed);
  const [installSessionHidden, setInstallSessionHidden] = useState(installNoticeWasSessionHidden);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [syncIntroDismissed, setSyncIntroDismissed] = useState(syncIntroWasDismissed);
  const [visitDays] = useState(countVisitDay);
  const [survey, setSurvey] = useState<"pending" | "thanks" | "done">(() => gradeSurveyWasDone() ? "done" : "pending");
  function finishSurvey(grade: string | undefined) {
    try { window.localStorage.setItem(gradeSurveyKey, "true"); } catch { /* 保存できなくても、この表示中は閉じる。 */ }
    // 別の端末で答えた学年が同期で届いているときは、それを消さない。
    void persist({ ...settings, grade: grade ?? settings.grade ?? DECLINED_GRADE, noticeConfirmed: true,
      ...(!settings.noticeConfirmed && { noticeConfirmedOn: statsDay() }) });
    if (grade === undefined) { setSurvey("done"); return; }
    setSurvey("thanks");
  }
  function dismissSyncIntro(forever: boolean) {
    setSyncIntroDismissed(true);
    try {
      (forever ? window.localStorage : window.sessionStorage).setItem(forever ? syncIntroForeverKey : syncIntroSessionKey, "true");
    } catch { /* 保存できない環境でも、この表示中は閉じる。 */ }
  }
  // 読み込みは起動時の 1 度だけ走る。受け手を deps に入れて読み直させない。
  const onSettingsRef = useRef(onSettings);
  onSettingsRef.current = onSettings;

  useEffect(() => { if (syncedSettings) setSettings(syncedSettings); }, [syncedSettings]);

  useEffect(() => {
    const receiveInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", receiveInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", receiveInstallPrompt);
  }, []);

  useEffect(() => {
    if (suppliedPoems) return;
    if (loadedData?.poems) {
      setPoems(loadedData.poems);
      return;
    }
    let active = true;
    loadJson(poemsUrl, parsePoems).then(
      (loaded) => {
        if (loadedData) loadedData.poems = loaded;
        if (active) setPoems(loaded);
      },
      () => { if (active) setPoemsFailed(true); },
    );
    return () => { active = false; };
  }, [suppliedPoems, loadedData, poemAttempt]);

  useEffect(() => {
    if (suppliedPoems || suppliedQuestions) return;
    if (loadedData?.questions) {
      setQuestions(loadedData.questions);
      setQuestionStatus("ready");
      return;
    }
    let active = true;
    Promise.all([
      loadJson(blankQuestionsUrl, parseQuestions),
      loadJson(authorQuestionsUrl, parseQuestions),
    ]).then(([blanks, authors]) => {
      const loaded = [...blanks, ...authors];
      if (loadedData) loadedData.questions = loaded;
      if (!active) return;
      setQuestions(loaded);
      setQuestionStatus("ready");
    }, () => {
      if (active) setQuestionStatus("failed");
    });
    return () => { active = false; };
  }, [suppliedPoems, suppliedQuestions, loadedData, questionAttempt]);

  useLayoutEffect(() => {
    document.title = appConfig.products.hyakunin.displayName;
    void loadUserSettings(activePort).then((loaded) => {
      setSettings(loaded);
      setPendingGrade(loaded.grade === DECLINED_GRADE ? undefined : loaded.grade);
      setSettingsLoaded(true);
      onSettingsRef.current?.(loaded);
    });
    Promise.all([activePort.loadLastSession(), activePort.listEvents()]).then(
      ([session, events]) => {
        if (session !== null)
          setRestorable({
            session,
            plan: planResume(resolveActiveRange(session, initialRange), events),
            masteryScores: computeMastery(events).scores,
            progress: progressFrom(events, questions),
          });
      },
    );
  }, [activePort]);

  // 「全◯回」は 20 首ずつの分割数。選んでいる範囲から先に出しておく。
  const plannedChunkCount = useMemo(
    () => splitIntoChunks(normalizeRange(from, to)).length,
    [from, to],
  );
  const selected = useMemo(
    () =>
      poems?.filter(
        (poem) =>
          poem.cardNo >= activeRange.from && poem.cardNo <= activeRange.to,
      ) ?? [],
    [poems, activeRange],
  );
  const index = Math.max(
    0,
    selected.findIndex((poem) => poem.cardNo === current),
  );
  const poem = selected[index];
  const routeRoot = useRef<HTMLElement>(null);
  const returnedFromViewer = useRef(false);
  const viewerPosition = useRef<PagePosition>();
  useRouteArrival(routeRoot, poems && !poemsFailed ? (viewing && poem ? 'viewer' : 'home') : null,
    viewing && poem ? 'forward' : returnedFromViewer.current ? 'back' : routeMotion,
    viewing && poem ? ':scope > .poem-toolbar' : ':scope > .nav-edge, :scope > .range-panel', undefined, returnedFromViewer.current ? viewerPosition.current : returnPosition);
  // 再確認は厳密な問題ID列を保存しないため途中から再開できない（発注057 R2）。
  // 誘いを出してから断るより、最初から出さない。ここが唯一の関門である。
  const shouldOfferRestore =
    questionsReady &&
    restorable !== null &&
    restorable.session.entry !== "review" &&
    restorable.session.entry !== "exam" &&
    !restorable.session.completed &&
    restorable.plan.remainingInRange > 0;
  // iPadOS 13 以降の Safari は Macintosh を名乗る。UA だけ見ると iPad へ Android 向けの文面が出る。
  const installForIos = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const dismissInstallNotice = () => {
    rememberInstallNoticeDismissal();
    setInstallDismissed(true);
  };
  const hideInstallNoticeForSession = () => {
    rememberInstallNoticeSessionHidden();
    setInstallSessionHidden(true);
  };
  const showInstallPrompt = async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    setInstallPrompt(null);
    await prompt.prompt();
    // 追加を取りやめた人には、次の機会にも案内を残す。
    const choice = await prompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") dismissInstallNotice();
  };
  const persist = async (next: UserSettings) => {
    setSettings(next);
    onSettingsRef.current?.(next);
    await activePort.saveSettings(next);
  };
  useEffect(() => {
    if (!viewing || !poem) return;
    void activePort.appendEvent(
      buildViewEvent({
        // 歌を眺めただけで、問題に答えていない。段を持たない。
        rung: null,
        eventId: createLocalId(),
        product: "hyakunin",
        poemId: `p${String(poem.cardNo).padStart(3, "0")}`,
        sessionId: viewSessionId,
        itemKey: `p${String(poem.cardNo).padStart(3, "0")}:text`,
        kind: "view",
        hintUsed: false,
        localDate: new Date().toISOString().slice(0, 10),
        sameSessionRepeat: false,
        appVersion: appConfig.appVersion,
        dataVersion: appConfig.dataVersion,
      }),
    );
  }, [activePort, poem, viewSessionId, viewing]);
  function returnToRangeSelection() {
    returnedFromViewer.current = true;
    setViewing(false);
  }
  function startView(authors = false) {
    viewerPosition.current = capturePagePosition();
    returnedFromViewer.current = false;
    setAuthorPractice(authors);
    setAuthorOpen(false);
    const range = normalizeRange(from, to);
    setFrom(range.from);
    setTo(range.to);
    setActiveRange(range);
    setCurrent(range.from);
    setViewing(true);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${new URLSearchParams({ from: String(range.from), to: String(range.to) })}`,
    );
  }
  function choose(entry: EntryId) {
    if (entry === "view") {
      startView();
      return;
    }
    onPickEntry?.(entry, normalizeRange(from, to), questions, poems ?? []);
  }
  if (!poems)
    return (
      <main class={poemsFailed ? "error-screen" : "loading"}>
        <h1>{appConfig.products.hyakunin.displayName}</h1>
        {poemsFailed ? <>
          <p role="alert">歌のデータを読み込めませんでした。</p>
          <button type="button" onClick={() => { setPoemsFailed(false); setPoemAttempt(attempt => attempt + 1); }}>もう一度読み込む</button>
        </> : <div class="app-loading" role="status">
          <CatMascot />
          <p>100首の歌を読み込み中</p>
          <div class="app-loading__bar" aria-hidden="true"><span /></div>
        </div>}
      </main>
    );
  if (viewing && poem) {
    const ku =
      settings.reading === "no-ruby"
        ? poem.ku
        : poem.reading[settings.reading].ku;
    const authorReading =
      settings.reading === "no-ruby"
        ? null
        : poem.reading[settings.reading].author;
    return (
      <main class="viewer" ref={routeRoot}>
        <NavigationHeaderV03 title={authorPractice ? "作者を確認" : "歌を確認"} onBack={returnToRangeSelection} backLabel="範囲を選び直す" />
        {/* 表記・縦横・円と歌番号は、出題画面と同じ規則で出す（2026-12-03 利用者指示）。 */}
        <PoemToolbar
          reading={settings.reading}
          writing={settings.writing}
          onReading={(reading) => persist({ ...settings, reading })}
          onWriting={(writing) => persist({ ...settings, writing })}
          ordinal={index + 1}
          total={selected.length}
          percent={selected.length === 0 ? 0 : Math.round(((index + 1) / selected.length) * 100)}
        />
        {/*
          歌を出す時、句を順にふわっと浮かべる（依頼者・2026-10-02）。歌ごとに作り直して動きを付け直す。
          動きは CSS だけで、動きを減らす設定では止める。
        */}
        <article
          key={poem.cardNo}
          class={`poem-sheet poem-sheet--${settings.writing} poem-sheet--enter`}
          aria-labelledby="poem-title"
        >
          <h1 id="poem-title" class="sr-only">
            {poem.cardNo}
            {!authorPractice && ` ${poem.author.canonical}`}
          </h1>
          <div class="poem" lang="ja">
            <PoemNumber cardNo={poem.cardNo} writing={settings.writing} />
            <div
              class="poem__half"
              aria-label={`上の句 ${ku.slice(0, 3).join(" ")}`}
            >
              {ku.slice(0, 3).map((line, index) => (
                <span key={line} style={{ "--k": index }}>{line}</span>
              ))}
            </div>
            <div
              class="poem__half"
              aria-label={`下の句 ${ku.slice(3).join(" ")}`}
            >
              {ku.slice(3).map((line, index) => (
                <span key={line} style={{ "--k": index + 3 }}>{line}</span>
              ))}
            </div>
          </div>
          {/* 作者名は句の後に出す。「作者名を見る」で開いた時は、押してすぐ出す。 */}
          <div class="author" style={{ "--k": authorPractice ? 0 : 5 }}>
            {!authorPractice || authorOpen ? (
              <>
                <strong>{poem.author.canonical}</strong>
                {authorReading && <span>{authorReading}</span>}
              </>
            ) : (
              <button type="button" onClick={() => setAuthorOpen(true)}>
                作者名を見る
              </button>
            )}
          </div>
        </article>
        <nav class="pager" aria-label="歌を移動">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => {
              setCurrent(selected[index - 1].cardNo);
              setAuthorOpen(false);
            }}
          >
            前の歌
          </button>
          <button
            type="button"
            disabled={index === selected.length - 1}
            onClick={() => {
              setCurrent(selected[index + 1].cardNo);
              setAuthorOpen(false);
            }}
          >
            次の歌
          </button>
        </nav>
      </main>
    );
  }
  /*
   * 設定と続きの案内がそろうまで、ホームの中身を透明にしておく（2026-12-03 利用者指示）。
   * そろう前に見せると、同期の案内や続きのカードが後から上に差し込まれ、
   * 首数の吹き出しなどが触る直前に下へずれて「押しても反応しない」ように見えた。
   */
  const settled = (settingsLoaded && resumeChecked) || settleTimedOut;
  // 先生が配った番号付きURLで来た人には聞かない。授業の画面にアンケートを割り込ませない。
  const showGradeSurvey = survey === "thanks" || (statsCollectionEnabled && settingsLoaded
    && (settings.grade === undefined || !settings.noticeConfirmed) && survey === "pending" && visitDays >= SURVEY_DAY && !initialRange.explicit);
  return (
    <main class="home" ref={routeRoot} data-settling={settled ? undefined : ""}>
      <header class="nav-edge">
        <h1 class="wordmark">{appConfig.products.hyakunin.displayName}</h1>
      </header>
      {showGradeSurvey && (
        <div class="onboarding grade-survey" role="region" aria-label="アンケート">
          <div class="onboarding__dialog" role="dialog" aria-modal="true" aria-label="利用状況アンケート">
            {survey === "thanks" ? <>
              <p class="grade-survey__thanks" role="status">ご回答ありがとうございます。</p>
              <button class="stats-notice__confirm" type="button" onClick={() => setSurvey("done")}>OK</button>
            </> : <>
              <p class="grade-survey__lead">利用状況アンケートにご協力ください。</p>
              {!settings.noticeConfirmed && <div class="grade-survey__notice"><StatsNotice /><p class="stats-notice__help">学年を答えない場合も、集計は行います。</p></div>}
              <GradePicker value={pendingGrade} onChange={setPendingGrade} />
              <div class="grade-survey__actions">
                <button class="stats-notice__confirm" type="button" disabled={pendingGrade === undefined} onClick={() => finishSurvey(pendingGrade)}>答える</button>
                <button type="button" onClick={() => finishSurvey(undefined)}>答えない</button>
              </div>
            </>}
          </div>
        </div>
      )}
      {initialRange.hadInvalidQuery && (
        <p class="review-note" role="status">
          範囲を読み込めなかったため、全範囲を表示しています。
        </p>
      )}
      {appConfig.features.sync && settingsLoaded && visitDays >= SYNC_INTRO_DAY && !showGradeSurvey && !settings.syncEnabled && !syncIntroDismissed && <section class="sync-intro" aria-labelledby="sync-intro-title">
        <span class="sync-intro__sparkle" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M12 2.5 14.5 9.5 21.5 12 14.5 14.5 12 21.5 9.5 14.5 2.5 12 9.5 9.5Z" fill="currentColor" /></svg></span>
        <h2 id="sync-intro-title">端末同士をつなごう</h2>
        <p>QRコードでスマホやタブレットの学習記録を同期できます。同期もファイルへの書き出しもしないと、記録が消えることがあります。</p>
        <div class="sync-intro__actions"><button class="sync-intro__try" type="button" onClick={onOpenSync}>試してみる</button><button type="button" onClick={() => dismissSyncIntro(false)}>OK</button><button type="button" onClick={() => dismissSyncIntro(true)}>今後は表示しない</button></div>
      </section>}
      {resumeOfferV03 && <ResumeOfferV03 {...resumeOfferV03} />}
      {resumeOfferV03 === undefined && shouldOfferRestore && restorable && <ResumeOfferV03 mode="暗唱"
        detail={`${restorable.session.entry === 'quick' ? '' : ENTRY_LABELS[restorable.session.entry] + '・'}${restorable.session.from}〜${restorable.session.to}番・あと${restorable.plan.remainingInRange}首`}
        onResume={() => onResume?.(restorable.session, restorable.plan.cardNumbers, questions, poems, restorable.masteryScores, restorable.progress)} />}
      <section class="range-panel">
        <HomeRangePickerV02 from={from} to={to} onChange={range => { setFrom(range.from); setTo(range.to); }}
          help={<>
            <p>穴埋め・作者の問題を1回に{ENTRY_RULES.quick.questionCount}問出します。</p>
            {plannedChunkCount > 1 && <p>{CHUNK_CARD_COUNT}首ずつ、{plannedChunkCount}組に分けます。</p>}
          </>}>
          <button
            class="primary entry-start"
            type="button"
            disabled={!questionsReady || !isEntryAvailable("learn", questions.length)}
            aria-disabled={!questionsReady || !isEntryAvailable("learn", questions.length)}
            onClick={() =>
              onQuickStart?.(normalizeRange(from, to), questions, poems)
            }
          >
            とりあえず始める
          </button>
        </HomeRangePickerV02>
        {questionStatus === "loading" && <p role="status">問題を読み込んでいます。</p>}
        {questionStatus === "failed" && <div class="entry-actions">
          <p role="alert">問題を読み込めませんでした。</p>
          <button type="button" onClick={() => { setQuestionStatus("loading"); setQuestionAttempt(attempt => attempt + 1); }}>もう一度読み込む</button>
        </div>}
        {questionsReady && questions.length === 0 && <p role="status">出題できる問題がありません。</p>}
        {/*
          押せることが分かりにくかった（依頼者・2026-10-02）。結果画面の「学習記録の詳細」と同じ枠のボタンにし、
          ▼ と中身の予告（`data-hint`）を飾りとして添える。ボタンの文字は「学習方法を選ぶ」のまま。
        */}
        <div class="hy-motion-accordion">
        <button
          id="home-learning-method-trigger"
          class="entry-method-toggle"
          type="button"
          aria-controls="home-learning-method-panel"
          data-hint="穴埋め・作者・試験から選ぶ"
          aria-expanded={practiceOpen}
          onClick={() => setPracticeOpen((open) => !open)}
        >
          学習方法を選ぶ
        </button>
        <MotionDisclosure open={practiceOpen} id="home-learning-method-panel" triggerId="home-learning-method-trigger">
          <div class="practice-choices" aria-label="学習方法" data-hy-motion-list>
            <div class="practice-choice">
              <button class="menu-icon-button home-learning-choice" type="button" data-hy-motion-press aria-labelledby="home-learning-learn-label" aria-describedby="home-learning-learn-hint" disabled={!questionsReady} onClick={() => choose("learn")}>
                <MenuIcon name="blank" />
                <span class="home-learning-choice__copy">
                  <span id="home-learning-learn-label" class="home-learning-choice__label">{ENTRY_LABELS.learn}</span>
                  <span id="home-learning-learn-hint" class="home-learning-choice__hint">歌の空欄を埋める</span>
                </span>
                <span class="home-learning-choice__chevron" aria-hidden="true" />
              </button>
            </div>
            <div class="practice-choice">
              <button class="menu-icon-button home-learning-choice" type="button" data-hy-motion-press aria-labelledby="home-learning-author-label" aria-describedby="home-learning-author-hint" disabled={!questionsReady} onClick={() => choose("author")}>
                <MenuIcon name="author" />
                <span class="home-learning-choice__copy">
                  <span id="home-learning-author-label" class="home-learning-choice__label">{ENTRY_LABELS.author}</span>
                  <span id="home-learning-author-hint" class="home-learning-choice__hint">歌から作者名を答える</span>
                </span>
                <span class="home-learning-choice__chevron" aria-hidden="true" />
              </button>
            </div>
            <div class="practice-choice">
              <button class="menu-icon-button home-learning-choice" type="button" data-hy-motion-press aria-labelledby="home-learning-exam-label" aria-describedby="home-learning-exam-hint" disabled={!questionsReady} onClick={() => choose("exam")}>
                <MenuIcon name="exam" />
                <span class="home-learning-choice__copy">
                  <span id="home-learning-exam-label" class="home-learning-choice__label">{ENTRY_LABELS.exam}</span>
                  <span id="home-learning-exam-hint" class="home-learning-choice__hint">試験のように解いて採点</span>
                </span>
                <span class="home-learning-choice__chevron" aria-hidden="true" />
              </button>
            </div>
          </div>
        </MotionDisclosure>
        </div>
        <div class="entry-secondary menu-grid" aria-label="見るだけ">
          <span class="menu-section-title">見るだけ</span>
          <button class="menu-icon-button" type="button" onClick={() => choose("view")}>
            <MenuIcon name="poem" /><span class="home-menu-label">歌を確認</span>
          </button>
          <button class="menu-icon-button" type="button" onClick={() => startView(true)}>
            <MenuIcon name="author" /><span class="home-menu-label">作者を確認</span>
          </button>
        </div>
        {onOpenKaruta && poems?.length === 100 && (
          <div class="entry-secondary menu-grid" aria-label="札で学ぶ">
            {/* 累計の札は札一覧への入口（2026-12-04 利用者指示）。対戦の札も数えるので、見出しの横に置く（2026-12-22 利用者指示）。 */}
            <div class="menu-section-title home-karuta-head">
              <span>かるたで学ぶ</span>
              {tomofudaPreview && <Suspense fallback={null}><HomeKarutaCount onOpen={() => onOpenKaruta("tomofuda", poems, normalizeRange(from, to), false, 'album')} /></Suspense>}
            </div>
            {!tomofudaPreview && <button class="menu-icon-button" type="button" aria-label="決まり字を覚える" onClick={() => onOpenKaruta("kimariji", poems, normalizeRange(from, to))}>
              <MenuIcon name="kimariji" /><span class="home-menu-label">決まり字を覚える</span>
              {tomofudaPreview && <small class="menu-icon-hint">友札・暗記</small>}
            </button>}
            <button class={karutaPair ? "menu-icon-button" : "menu-icon-button home-karuta-practice"} type="button" aria-label="かるた練習" onClick={() => onOpenKaruta("practice", poems, normalizeRange(from, to))}>
              <MenuIcon name="karuta" /><span class="home-menu-label">かるた練習</span>
              {tomofudaPreview && <small class="menu-icon-hint">札を取って力試し</small>}
            </button>
            {onOpenMultiplayer && <button class={karutaPair ? "menu-icon-button" : "menu-icon-button home-karuta-practice"} type="button" aria-label="かるた対戦" onClick={() => onOpenMultiplayer(poems)}>
              <MenuIcon name="battle" /><span class="home-menu-label">かるた対戦</span>
              <small class="menu-icon-hint">CPU や友だちと対戦</small>
            </button>}
            <div class="home-mission">
              {/* ミッションの入口はここ 1 か所（v0.3a 入口の裁定 #9）。暗唱が主なので、暗唱の入口より下、かるた練習の下に置く（利用者・2026-12-01、12-02）。 */}
              {tomofudaPreview && <Suspense fallback={<section class="tomofuda-panel friend-feature home-mission-placeholder" aria-hidden="true" />}>
                <HomeMission poems={poems} onOpen={start => onOpenKaruta("tomofuda", poems, normalizeRange(from, to), start)} onFree={() => onOpenKaruta("kimariji", poems, normalizeRange(from, to), false, 'free')}
                  onList={() => onOpenKaruta("kimariji", poems, normalizeRange(from, to), false, 'list')}
                  onFlow={() => onOpenKaruta("kimariji", poems, normalizeRange(from, to), false, 'flow')}
                  onAlbum={() => onOpenKaruta("tomofuda", poems, normalizeRange(from, to), false, 'album')} />
              </Suspense>}
            </div>
          </div>
        )}
      </section>
      <button type="button" disabled={!questionsReady} onClick={() => onOpenHistory?.(questions, poems)}>
        これまでの記録
      </button>
      <ThemePicker />
      <SisterApps />
      <footer class="foot-line">
        {/* 文面とボタンは conj・vintage-kana の案内とそろえる。<wbr> で文節の切れ目だけを折り返し位置にする。 */}
        {!showGradeSurvey && settings.syncEnabled && settings.syncCode && <SyncInstallGuide code={settings.syncCode} />}
        {!showGradeSurvey && !settings.syncEnabled && !standalone && !installDismissed && !installSessionHidden && (
          <section class="install-guide install-guide--first" aria-label="ホーム画面への追加">
            <p class="install-guide__text">
              {installForIos
                ? <>共有ボタン<ShareIcon />から<wbr />ホーム画面に<wbr />追加すると、<wbr />アプリとして<wbr />扱えます</>
                : installPrompt
                  ? <>ホーム画面に<wbr />追加すると、<wbr />アプリとして<wbr />扱えます</>
                  : <>メニューの<wbr />「ホーム画面に追加」で<wbr />アプリとして<wbr />扱えます</>}
            </p>
            {!installPrompt && <InstallSteps />}
            <div class="install-guide__actions">
              {installPrompt && <button class="install-guide__add" type="button" onClick={() => void showInstallPrompt()}>ホーム画面に追加する</button>}
              <div class="install-guide__minor">
                <button type="button" onClick={hideInstallNoticeForSession}>今は追加しない</button>
                <button class="install-guide__dismiss" type="button" onClick={dismissInstallNotice}>今後は表示しない</button>
              </div>
            </div>
          </section>
        )}
        {!showGradeSurvey && !settings.syncEnabled && !standalone && installDismissed && (
          installPlatform() === 'other'
            ? <p class="install-guide install-guide--returning">ホーム画面に追加するには、ブラウザのメニューを開いてください。</p>
            : <div class="install-guide install-guide--returning"><InstallSteps summary="ホーム画面に追加する方法" /></div>
        )}
        {/* 版は名乗る。テスト公開の断り書きと既知の制約は README と変更履歴が持つ（発注074 工程3）。 */}
        <p class="app-version">{appConfig.appVersion}</p>
        {/* 札画像の出典は、各画面ではなくここだけに出す（2026-12-22 利用者指示）。 */}
        {onOpenKaruta && imageCardsEnabled && <p class="image-credit">札画像の出典 <a href={imageSource} target="_blank" rel="noreferrer">百人一首工房（2020年版）</a></p>}
      </footer>
    </main>
  );
}
