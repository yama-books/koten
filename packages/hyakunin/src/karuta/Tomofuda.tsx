import { NavigationHeaderV03 } from '../ui/components/NavigationV03.tsx';
import { CatMeter } from './CatMeter.tsx';
import { canSuspendMissionV03, captureMissionV03 } from './resume-adapters-v03.ts';
import type { PreparedKarutaResumeV03 } from './prepare-resume-v03.ts';
import type { ResumeStartGateV03, ResumeInterruptV03 } from '../ui/components/resume-start-gate-v03.ts';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { MotionDetails } from '../ui/motion/MotionDetails.tsx';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createLocalId } from '../domain/local-id.ts';
import { MenuIcon } from '../ui/components/MenuIcon.tsx';
import { CatMascot } from '../ui/components/CatMascot.tsx';
import { ChapterIcon } from '../ui/components/ChapterIcon.tsx';
import { capturePagePosition, type PagePosition } from '../ui/motion/page-position.ts';
import { useRouteArrival, type RouteDirection } from '../ui/motion/route-arrival.ts';
import type { ComponentChildren } from 'preact';
import { CardFace, TomofudaGuide } from './CardReview.tsx';
import { SettingToggle } from './controls.tsx';
import { loadAcquisitionClock, saveAcquisitionClock } from './timing-display.ts';
import { MissionStatusBadge } from './MissionStatusBadge.tsx';
import { SupportResult } from './SupportResult.tsx';
import { imageCardsEnabled, prepareCardSet } from './cards.ts';
import type { Card } from './engine.ts';
import {
  assessmentVersion, chapters, curriculumVersion, missionById, missionProgress, missions, missionTasks,
  readingVersion, recoveryFor, validateCurriculum, type Mission, type MissionEvent, type Stage,
} from './tomofuda-model.ts';
import { Comparison, StudyQuestion, TakeQuestion, type QuestionFacts } from './TomofudaQuestion.tsx';
import { FriendAlbum } from './FriendAlbum.tsx';
import { ExamEntry } from './LearningMilestone.tsx';
import { isExamMission } from './learning-policy.ts';
import { MissionStudyPreview } from './MissionStudyPreview.tsx';
import { StageClearDialog } from './StageClearDialog.tsx';
import { studyAssessmentVersion } from './tomofuda-model.ts';
import { readMissionEvents, saveMissionEvents } from './tomofuda-records.ts';
import { battleTakes, readRecords } from './records.ts';
import { masteryRings, takeCounts, type MasteryRing } from './mastery-rings.ts';
import { missionBoardSize, moreBoardSize, pickExtras, takeStagesWithExtras } from './mission-board.ts';
import { flowerCatUrl, missionCat } from './mission-cat.ts';

type Question = {
  id: string; mission: Mission; no: number; stage: MissionEvent['stage']; board: number[];
  compare?: number[]; recovery?: true; memorize?: true;
};
type Run = {
  id: string; mission: Mission; mode: 'lesson' | 'shortcut' | 'review';
  /** 試験課題の none で選んだ道（Q14）。true は試験、false は「練習を続ける」、未定は入口を出す。 */
  exam?: boolean;
  /** クリア済みの課題の再度練習の種類（2026-12-04 利用者指示）。ヒントなしは札取り③だけ、増やすは札を倍近くに。途中からの再開はしない。 */
  variant?: 'hintless' | 'more';
  queue: { mission: Mission; no: number }[]; recent: MissionEvent[]; recoveredAt: number; recoveries: number;
};

const studyStages: readonly Stage[] = ['compare', 'match', 'reverse', 'find', 'flow'];
const maxSetQuestions = 15;
/** 段階の表示名と説明（2026-12-02 名前の裁定）。内部名と記録は変えない。 */
const stageNames: Record<MissionEvent['stage'], string> = {
  compare: '札の確認', match: '暗記練習', reverse: '暗記練習', find: '暗記練習',
  flow: '札流し', wait: '聞き分け', both: '札取り①', poem: '札取り②',
  none: '札取り③', review: '復習', shortcut: '習得確認',
};
const stageNotes: Record<MissionEvent['stage'], string> = {
  compare: '似た札の違いを確かめます。', match: '取り札を選びます。', reverse: '決まり字を選びます。',
  find: '札が決まる文字を選びます。', flow: '札を見て決まり字を言えるか確認してください。',
  wait: '札が決まるまで待ちます。', both: '', poem: '',
  none: 'ヒントなしで札を取ります。', review: '日を空けて確認します。', shortcut: '覚えている札を確認します。',
};
/** 進捗バーはどの課題でも同じ5つの枠を出し、課題にない枠は薄く出す（2026-12-02 利用者）。練習の枠は課題ごとに1つだけ入る。 */
const takeStages = new Set<MissionEvent['stage']>(['both', 'poem', 'none']);
/** 札取りが1段階だけの課題は丸数字を付けない。試験課題の none は「合格試験」（練習を選んだときは「札取り」）。 */
const stageName = (stage: MissionEvent['stage'], mission: Mission, practice = false) => {
  if (stage === 'none' && isExamMission(mission)) return practice ? '札取り' : '合格試験';
  if (takeStages.has(stage) && missionTasks(mission).filter(task => takeStages.has(task.stage)).length <= 1) return '札取り';
  return stageNames[stage];
};
const chapterDescriptions = ['一字決まり', '二択の友札', '三択の友札', '六字決まり', '', '', ''];

function shuffleBoard(board: readonly number[], previous: readonly number[] = []): number[] {
  const shuffled = [...board];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (shuffled.every((no, index) => previous[index] === no)) shuffled.push(shuffled.shift()!);
  return shuffled;
}

/** 習得の輪。習得→修練→熟達と、100首そろうごとに内側へ輪が増える。押すと札一覧へ（2026-12-04 利用者指示）。 */
function MasteryRingButton({ rings, onAlbum }: { rings: MasteryRing[]; onAlbum?: () => void }) {
  const top = rings[rings.length - 1]!;
  const radii = rings.length === 1 ? [27] : rings.length === 2 ? [28, 20] : [28.5, 21.5, 14.5];
  const text = rings.map(ring => `${ring.kind}${ring.count}首`).join('・');
  const body = <>
    <svg viewBox="0 0 64 64" aria-hidden="true">{rings.map((ring, index) => <g key={ring.kind} data-ring={index + 1}>
      <circle cx="32" cy="32" r={radii[index]} class="mission-launch__ring-track" />
      {ring.count > 0 && <circle cx="32" cy="32" r={radii[index]} class="mission-launch__ring-fill" pathLength={100} strokeDasharray={`${ring.count} 100`} transform="rotate(-90 32 32)" />}
    </g>)}</svg>
    <span aria-hidden="true">{/* 種類／N首／／100首 の3段（2026-12-03 利用者指示）。 */}<small class="mission-launch__ring-kind">{top.kind}</small><span class="mission-launch__ring-count"><strong>{top.count}</strong><small>首</small></span><small class="mission-launch__ring-all">/100首</small></span>
  </>;
  return onAlbum
    ? <button type="button" class="mission-launch__ring" data-rings={rings.length} aria-label={`札一覧を見る（${text}）`} onClick={onAlbum}>{body}</button>
    : <span class="mission-launch__ring" data-rings={rings.length} role="meter" aria-label="習得の進み具合" aria-valuemin={0} aria-valuemax={100} aria-valuenow={top.count} aria-valuetext={text}>{body}</span>;
}

export function MissionLaunch({ cards, onOpen, onFree, onList, onFlow, onAlbum }: { cards: Card[]; onOpen: (start: boolean) => void; onFree?: () => void; onList?: () => void; onFlow?: () => void; onAlbum?: () => void }) {
  const [progress, setProgress] = useState<ReturnType<typeof missionProgress> | null>();
  const [counts, setCounts] = useState<Map<number, number>>(new Map());
  useEffect(() => {
    let live = true;
    const byNumber = new Map(cards.map(card => [card.poem.cardNo, card]));
    void readMissionEvents().then(events => {
      if (!live) return;
      setProgress(missionProgress(events, byNumber));
      void readRecords().then(records => { if (live) setCounts(takeCounts([...records.practice, ...battleTakes(records.battle, records.room)], events)); }, () => undefined);
    }, () => { if (live) setProgress(null); });
    return () => { live = false; };
  }, [cards]);
  const next = progress?.recommended;
  // 次にやる課題が章の中で何番目か（利用者・2026-12-02）。
  const order = next ? missions.filter(mission => mission.chapter === next.chapter).indexOf(next) + 1 : 0;
  const started = !!(progress && (progress.states.get(missions[0].id)?.completedByStage.get('both')?.size || progress.confirmed.size));
  const count = progress?.confirmed.size ?? 0;
  return <section class="tomofuda-panel friend-feature mission-launch" aria-labelledby="mission-launch-heading">
    <div class="mission-launch__head">
      <MenuIcon name="kimariji" />
      <h2 id="mission-launch-heading">決まり字を習得する</h2>
      {progress && <MasteryRingButton rings={masteryRings(count, counts)} onAlbum={onAlbum} />}
    </div>
    {progress === undefined && <p class="friend-launch-loading" role="status">記録を読み込んでいます。</p>}
    {progress === null && <p class="friend-launch-loading" role="alert">記録を読み込めませんでした。</p>}
    <div class="mission-launch__actions">
      {next && <button class="primary mission-launch__go" type="button" onClick={() => onOpen(true)}>
        <span>{started ? '次の課題に挑戦' : 'はじめる'}</span>
        <small>第{next.chapter}章 {chapters[next.chapter - 1]}（{order}）</small>
      </button>}
      {/* 「課題の一覧」「決まり字の一覧」「札流し」「自由練習」の4つ（2026-12-04 利用者指示）。 */}
      <div class="mission-launch__grid">
        <button class="mission-launch__sub" type="button" onClick={() => onOpen(false)}>課題の一覧</button>
        {onList && <button class="mission-launch__sub" type="button" onClick={onList}>決まり字の一覧</button>}
        {onFlow && <button class="mission-launch__sub" type="button" onClick={onFlow}>札流し</button>}
        {onFree && <button class="mission-launch__sub" type="button" onClick={onFree}>自由練習</button>}
      </div>
    </div>
  </section>;
}

function MissionProgress({ value, max, label }: { value: number; max: number; label: string }) {
  return <div class="tomofuda-line-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
    <span data-hy-motion-progress style={{ transform: `scaleX(${max > 0 ? value / max : 0})` }} />
  </div>;
}

function FriendMeter({ count }: { count: number }) {
  return <div class="friend-meter">
    <div class="friend-meter-label"><span>ヒントなしで取れた札</span><strong class="friend-count">{count} / 100首</strong></div>
    <MissionProgress max={100} value={count} label="ヒントなしで取れた札" />
  </div>;
}

type MenuView = 'home' | 'chapters' | 'chapter' | 'album';

/** 出題中の見出し：「第2章 二枚札 ⑥二枚札のまとめ」と章・課題の番号をそろえて出す（2026-12-04 利用者指示）。 */
function MissionTitle({ mission }: { mission: Mission }) {
  const order = missions.filter(item => item.chapter === mission.chapter).indexOf(mission) + 1;
  const mark = order >= 1 && order <= 20 ? String.fromCharCode(0x245f + order) : order + '.';
  return <><small class="friend-title-chapter">第{mission.chapter}章 {chapters[mission.chapter - 1]}</small> <span>{mark}{mission.title}</span></>;
}
/** 「習得確認」の入口（2026-12-04 利用者指示で一時的に閉じる：合格すると未習の範囲へむやみに進んでしまうため）。
 * 判定と保存済みの記録の扱いは変えない。開き直すときは true に戻す。 */
const shortcutOpen = false;

export function Tomofuda({ startGate, restored, interrupt, cards, startOnOpen = false, startView, onBack, routeMotion = null, returnPosition }: { onOpenDataManagement?: () => void; startGate?: ResumeStartGateV03; restored?: Extract<PreparedKarutaResumeV03, { kind: 'mission' }>; interrupt?: ResumeInterruptV03; cards: Card[]; startOnOpen?: boolean; startView?: 'album'; onBack?: () => void; routeMotion?: RouteDirection | null; returnPosition?: PagePosition | null }) {
  const byNumber = useMemo(() => {
    const indexed = new Map(cards.map(card => [card.poem.cardNo, card]));
    validateCurriculum(indexed);
    return indexed;
  }, [cards]);
  const [events, setEvents] = useState<MissionEvent[] | undefined>(restored?.events);
  const restoredOnce = useRef(false);
  const [loadError, setLoadError] = useState(false);
  const [run, setRun] = useState<Run>();
  const [examGate, setExamGate] = useState<Run>();
  const [question, setQuestion] = useState<Question>();
  const [lessonPreview, setLessonPreview] = useState<{ targets: number[]; mission: Mission }>();
  const [pending, setPending] = useState<MissionEvent[]>();
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>();
  const saveRef = useRef(saveState);
  saveRef.current = saveState;
  const savePromise = useRef<Promise<void>>();
  const [hold, setHold] = useState(false);
  useEffect(() => setHold(false), [question?.id]);
  const [preview, setPreview] = useState<Mission>();
  const [menuView, setMenuView] = useState<MenuView>(startView ?? 'home');
  // 札取り①②③で足す札（2026-12-04 利用者指示）。課題を始めるときに選んで先読みし、その回の間は同じ札を使う。
  const extraCards = useRef<{ mission?: string; nos: number[] }>({ nos: [] });
  const extrasFor = (mission: Mission) => {
    if (extraCards.current.mission !== mission.id) extraCards.current = { mission: mission.id, nos: pickExtras(mission, byNumber) };
    return extraCards.current.nos;
  };
  const [activeChapter, setActiveChapter] = useState<number>();
  const [selectedMission, setSelectedMission] = useState<string | null>();
  const [summary, setSummary] = useState<{ cleared: boolean; chapterCleared: boolean; title: string; missionId: string; chapter: number; runId: string; exam?: boolean; passed?: boolean }>();
  const [award, setAward] = useState<number>();
  /** 今の問題で終えた段階（2026-12-02 利用者裁定）。「次へ」で確認を出す。 */
  const [stageClear, setStageClear] = useState<{ stage: MissionEvent['stage']; next?: MissionEvent['stage']; open?: true }>();
  const [, setMessage] = useState('');
  const [importing] = useState(false);
  const [showAcquisition, setShowAcquisition] = useState(loadAcquisitionClock);
  const [clockSaveError, setClockSaveError] = useState(false);
  const changeClock = (visible: boolean) => { setShowAcquisition(visible); setClockSaveError(!saveAcquisitionClock(visible)); };
  const heading = useRef<HTMLHeadingElement>(null);
  const menuPanel = useRef<HTMLElement>(null);
  const [menuMotion, setMenuMotion] = useState<RouteDirection | null>(routeMotion);
  const menuPositions = useRef(new Map<string, PagePosition>());
  const [menuReturn, setMenuReturn] = useState<PagePosition | null>(returnPosition ?? null);
  const inFlight = useRef(false);
  const started = useRef(false);
  const opened = useRef(false);
  const progress = useMemo(() => missionProgress(events ?? [], byNumber), [byNumber, events]);
  const recommendedChapter = progress.recommended?.chapter ?? 7;
  const menuKey = (view: MenuView) => view === 'chapter' ? 'chapter:' + (activeChapter ?? recommendedChapter) : view;
  const rememberMenu = () => { if (!question && !preview && !summary) menuPositions.current.set(menuKey(menuView), capturePagePosition()); };

  useEffect(() => {
    let live = true;
    void readMissionEvents().then(rows => { if (live) setEvents(rows); }, () => { if (live) setLoadError(true); });
    return () => { live = false; };
  }, []);
  useLayoutEffect(() => {
    if (started.current) heading.current?.focus({ preventScroll: true });
  }, [question?.id, summary, preview, menuView, lessonPreview]);
  // The current route, not a question ID or a pending ref, controls arrival.
  // The existing heading focus effect above is retained.
  const menuRoute = !events || loadError ? null : lessonPreview && question && run ? 'lesson-preview' : (question && run) ||
    (startOnOpen && !opened.current && progress.recommended) ? null
    : preview ? 'preview' : summary ? 'summary'
    : menuView === 'chapter' ? 'chapter:' + (activeChapter ?? recommendedChapter) : menuView;
  useRouteArrival(menuPanel, menuRoute, lessonPreview || preview || summary ? 'forward' : menuMotion,
    ':scope > :not(.friend-chapters, .friend-comparison, .tomofuda-album, .tomofuda-summary), :scope > .friend-chapters > .tomofuda-chapter > .tomofuda-row, :scope .friend-chapter-units > .tomofuda-unit', undefined, menuReturn);
  useEffect(() => {
    if (!restored || !events || restoredOnce.current) return;
    restoredOnce.current = true; opened.current = true; started.current = true;
    selectNext(restored.run, true);
  }, [events, restored]);
  useEffect(() => {
    if (!startOnOpen || !events || opened.current) return;
    opened.current = true;
    if (progress.recommended) start(progress.recommended, 'lesson');
  }, [events, startOnOpen]);

  function selectNext(current: Run, endAllowed: boolean) {
    const overall = progress.states.get(current.mission.id)!;
    // クリア済みの課題の「再度練習」（2026-12-04 利用者指示）。この回より前の記録だけでクリア済みなら、
    // この回の記録だけで残りを数え直す。中断から戻っても同じ判定になるので、再開の記録の形は変えない。
    const again = current.mode === 'lesson' && overall.complete
      && missionProgress((events ?? []).filter(row => row.runId !== current.id), byNumber).states.get(current.mission.id)?.complete === true;
    const state = again ? missionProgress((events ?? []).filter(row => row.runId === current.id), byNumber).states.get(current.mission.id)! : overall;
    if (again && current.exam === undefined) current = { ...current, exam: false };
    if (!again && current.variant) current = { ...current, variant: undefined };
    const remaining = again && current.variant === 'hintless' ? state.remaining.filter(item => item.stage === 'none') : state.remaining;
    const done = again && current.variant === 'hintless' ? remaining.length === 0 : state.complete;
    const finish = (rawCleared: boolean) => {
      const cleared = rawCleared && !again;
      const chapter = missions.filter(item => item.chapter === current.mission.chapter && !item.optional);
      setRun(undefined);
      setQuestion(undefined);
      setSummary({ cleared, title: current.mission.title, missionId: current.mission.id, chapter: current.mission.chapter, runId: current.id, exam: current.exam === true, passed: current.exam === true && state.passed,
        chapterCleared: cleared && !current.mission.optional && chapter.every(item => progress.states.get(item.id)?.complete) });
    };
    if (current.mode !== 'lesson') {
      const item = current.queue[0];
      if (item) {
        const prior = [...(events ?? [])].reverse().find(row => row.missionId === item.mission.id)?.board;
        setQuestion({ id: createLocalId(), ...item, stage: current.mode, board: shuffleBoard(item.mission.boardNos, prior) });
        setRun({ ...current, queue: current.queue.slice(1) });
        return;
      }
      if (current.mode === 'review' || state.complete) {
        finish(current.mode === 'shortcut' && state.complete);
        return;
      }
      current = { ...current, mode: 'lesson', recent: [], recoveredAt: 0 };
    }
    if (done || (endAllowed && current.recent.length >= maxSetQuestions)) {
      finish(done);
      return;
    }
    const task = remaining[0]!;
    // 試験課題で残りが none だけになったら、試験に進むか練習を続けるかを選ぶ（Q14）。
    if (current.exam === undefined && isExamMission(current.mission) && state.remaining.every(item => item.stage === 'none')) {
      setRun(current);
      setQuestion(undefined);
      setExamGate(current);
      return;
    }
    const last = current.recent.at(-1);
    const eligible = task.targets.filter(no => no !== last?.target);
    const candidates = eligible.length ? eligible : task.targets;
    const no = !last && current.mission.template === 'first' ? current.mission.targetNos.find(n => candidates.includes(n))!
      : candidates[Math.floor(Math.random() * candidates.length)];
    const prior = last?.board ?? [...(events ?? [])].reverse().find(row => row.missionId === current.mission.id)?.board;
    const board = shuffleBoard((takeStagesWithExtras as readonly string[]).includes(task.stage) ? [...task.board, ...extrasFor(current.mission)] : task.board, prior);
    const recovery = current.recoveries < 2 && !current.exam && current.variant !== 'hintless'
      ? recoveryFor(current.recent.slice(current.recoveredAt).filter(row => row.stage === task.stage))
      : undefined;
    if (recovery && !studyStages.includes(task.stage)) {
      const recoveryBoard = recovery.kind === 'compare' ? [recovery.pair.target, recovery.pair.selected] : board;
      setQuestion({ id: createLocalId(), mission: current.mission,
        no: recovery.kind === 'compare' ? recovery.pair.target : no,
        stage: recovery.kind === 'hint' ? task.stage === 'none' ? 'poem' : 'both' : recovery.kind,
        board: recoveryBoard, recovery: true,
        ...(recovery.kind === 'hint' && (task.stage === 'none' || task.stage === 'poem') && { memorize: true }) });
      setRun({ ...current, recoveries: current.recoveries + 1, recoveredAt: current.recent.length });
      return;
    }
    setQuestion({ id: createLocalId(), mission: current.mission, no, stage: task.stage, board,
      ...(task.stage === 'compare' && { compare: task.targets }) });
    setRun(current);
  }

  function start(mission: Mission, mode: Run['mode'], variant?: Run['variant']) {
    extraCards.current = { mission: mission.id, nos: pickExtras(mission, byNumber, Math.random, variant === 'more' ? moreBoardSize(mission) : undefined) };
    const apply = () => {
    rememberMenu();
    started.current = true;
    setSummary(undefined);
    setPreview(undefined);
    setAward(undefined);
    setPending(undefined);
    setSaveState(undefined);
    setMessage('');
    const firstTask = progress.states.get(mission.id)?.remaining[0];
    const newTargets = firstTask?.targets.filter(no => mission.newNos.includes(no)) ?? [];
    const targets = newTargets.length ? firstTask!.targets : [];
    setLessonPreview(mode === 'lesson' && firstTask && firstTask.stage !== 'none' && targets.length ? { targets, mission } : undefined);
    const queue = mode === 'review' ? progress.review.map(item => ({ mission: item.mission, no: item.no }))
      : mode === 'shortcut' ? (progress.states.get(mission.id)?.remaining.find(task => task.stage === 'none')?.targets ?? [])
        .map(no => ({ mission, no })) : [];
    selectNext({ id: createLocalId(), mission, mode, ...(variant && { variant }), queue, recent: [], recoveredAt: 0, recoveries: 0 }, false);
    };
    if (startGate) void startGate(async () => {
      if (!events || inFlight.current) throw new Error('Mission records are unavailable.');
      const latest = await readMissionEvents();
      if (latest.length !== events.length || latest.some(row => !events.some(old => old.id === row.id))) throw new Error('Mission records changed. Reopen the mission menu.');
      await prepareCardSet([...mission.boardNos, ...extraCards.current.nos].map(no => byNumber.get(no)!), imageCardsEnabled);
      return apply;
    }).catch(() => {}); else apply();
  }

  function store(rows: MissionEvent[]) {
    if (inFlight.current) return savePromise.current;
    savePromise.current = storeOnce(rows);
    return savePromise.current;
  }

  async function storeOnce(rows: MissionEvent[]) {
    inFlight.current = true;
    setSaveState('saving');
    try {
      await saveMissionEvents(rows);
      const saved = await readMissionEvents();
      const after = missionProgress(saved, byNumber);
      const newCard = rows.find(row => !progress.confirmed.has(row.target) && after.confirmed.has(row.target));
      setAward(newCard?.target);
      const missionId = rows[0]?.missionId;
      const stage = rows[0]?.stage;
      const before = missionId ? progress.states.get(missionId) : undefined;
      const later = missionId ? after.states.get(missionId) : undefined;
      setStageClear(run?.mode === 'lesson' && stage && stage !== 'compare' && later && !later.complete &&
        before?.remaining.some(task => task.stage === stage) && !later.remaining.some(task => task.stage === stage)
        ? { stage, next: later.remaining[0]?.stage } : undefined);
      setEvents(saved);
      setRun(current => current && { ...current, recent: [...current.recent, ...rows] });
      setSaveState('saved');
    } catch {
      setSaveState('error');
    } finally {
      inFlight.current = false;
    }
  }

  function finishQuestion(facts: QuestionFacts) {
    if (!run || !question || inFlight.current || saveState === 'saved') return;
    if (question.recovery) {
      setSaveState('saved');
      return;
    }
    const date = new Date().toISOString();
    const rows = (question.compare ?? [question.no]).map((no, index): MissionEvent => ({
      ...facts, id: index === 0 ? question.id : createLocalId(), runId: run.id, date,
      missionId: question.mission.id, stage: question.stage, target: no, board: question.board,
      curriculumVersion, readingVersion, assessmentVersion: facts.studySupport ? studyAssessmentVersion : assessmentVersion,
      ...(facts.studySupport && roleFor(question.stage, run.exam === true)),
    }));
    setPending(rows);
    void store(rows);
  }

  /** 取る段階の新しい記録に付ける役割（段C）。both・poem は練習、それ以外の取る段階は独立の確認。 */
  function roleFor(stage: MissionEvent['stage'], exam: boolean): Pick<MissionEvent, 'role'> | undefined {
    if (exam && stage === 'none') return { role: 'exam' };
    if (stage === 'both' || stage === 'poem') return { role: 'practice' };
    if (stage === 'none' || stage === 'wait' || stage === 'shortcut' || stage === 'review') return { role: 'check' };
    return undefined;
  }

  function next() {
    if (!run || saveState !== 'saved') return;
    if (stageClear && !stageClear.open) { setStageClear({ ...stageClear, open: true }); return; }
    setStageClear(undefined);
    const retry = pending?.[0]?.interrupted && run.mode !== 'lesson' && question;
    setSaveState(undefined);
    setPending(undefined);
    setAward(undefined);
    selectNext(retry ? { ...run, queue: [{ mission: retry.mission, no: retry.no }, ...run.queue] } : run, true);
  }

  // One comparison acknowledgement, then advance only after the original save succeeds.
  useEffect(() => {
    if (question?.stage === 'compare' && saveState === 'saved') next();
  }, [question?.id, saveState]);

  function exit() {
    if (inFlight.current) return;
    setRun(undefined);
    setQuestion(undefined);
    setLessonPreview(undefined);
    setPending(undefined);
    setSaveState(undefined);
    setAward(undefined);
    setStageClear(undefined);
    setSummary(undefined);
    setPreview(undefined);
  }

  function openMenu(view: MenuView, direction: 'forward' | 'back' = 'forward') {
    started.current = true;
    if (direction === 'forward') rememberMenu();
    setMenuReturn(direction === 'back' ? menuPositions.current.get(menuKey(view)) ?? null : null);
    setMenuMotion(direction);
    setMenuView(view);
  }

  function finishToHome() {
    if (inFlight.current) return;
    exit();
    openMenu('home', 'back');
  }

  function goBack() {
    if (inFlight.current) return;
    if (lessonPreview) { exit(); openMenu(menuView, 'back'); }
    else if (preview) { exit(); openMenu('chapter', 'back'); }
    else if (summary) finishToHome();
    else if (menuView === 'chapter') openMenu('chapters', 'back');
    else if (menuView === 'album' && startView === 'album') onBack?.();
    else if (menuView !== 'home') openMenu('home', 'back');
    else onBack?.();
  }

  function requestSafeInterrupt() {
    if (!interrupt || inFlight.current || saveState === 'saving' || saveState === 'error') return;
    const current = examGate ?? run;
    const safe = Boolean(lessonPreview || examGate || saveState === 'saved' && question?.stage !== 'compare');
    if (!current || !safe) return;
    const blocked = () => inFlight.current || saveRef.current === 'saving' || saveRef.current === 'error';
    const guard = () => { if (blocked()) throw new Error('Save the current mission record first.'); };
    const canResume = canSuspendMissionV03(current, safe, blocked());
    interrupt({ canResume, endGuard: guard, capture: async () => { guard(); return captureMissionV03(current, await readMissionEvents(), safe, blocked()); },
      lossNote: canResume ? '保存済みの課題から続けます。' : 'この回は途中から再開できません。' });
  }
  /** 計測中の問題からの離脱。TakeQuestion を既存の規則で止め、読み中の未確定の回答は中断として保存する（正解にしない）。 */
  function requestQuestionInterrupt() {
    if (!interrupt) { finishToHome(); return; }
    if (inFlight.current || saveState === 'saving') return;
    if (saveState === 'saved' && question?.stage !== 'compare') { requestSafeInterrupt(); return; }
    setHold(true);
    const opened = interrupt({ canResume: false,
      endGuard: async () => { await savePromise.current; if (saveRef.current === 'error') throw new Error('Save the current mission record first.'); },
      capture: () => { throw new Error('This question cannot be resumed.'); },
      cancel: () => setHold(false),
      lossNote: 'この問題は取れた札になりません。' });
    if (!opened) setHold(false);
  }
  function frame(body: ComponentChildren) {
    return <>
      {onBack && <NavigationHeaderV03 title={startView === 'album' && menuView === 'album' ? '札一覧' : '決まり字を習得する'} busy={importing || saveState === 'saving'}
        onBack={interrupt && (lessonPreview || examGate || saveState === 'saved' && question?.stage !== 'compare') ? requestSafeInterrupt : (!question || lessonPreview) ? goBack : undefined}
        onInterrupt={interrupt && (lessonPreview || examGate || saveState === 'saved' && question?.stage !== 'compare') ? requestSafeInterrupt : interrupt && question && run && saveState !== 'saving' ? requestQuestionInterrupt : undefined} />}
      {body}
    </>;
  }

  if (loadError) return frame(<p role="status">記録を開けませんでした。画面を開き直してください。</p>);
  if (!events) return frame(<p role="status">記録を読み込んでいます。</p>);
  if (lessonPreview && question && run) return frame(<MissionStudyPreview targets={lessonPreview.targets.map(no => byNumber.get(no)!)} newNos={lessonPreview.mission.newNos}
    boardCount={question.board.length} headingRef={heading} sectionRef={menuPanel} onNext={() => setLessonPreview(undefined)} onBack={interrupt ? requestSafeInterrupt : goBack} />);
  if (examGate) {
    const remainingTargets = progress.states.get(examGate.mission.id)?.remaining.find(task => task.stage === 'none')?.targets.length ?? 0;
    return frame(<section class="tomofuda friend-learning">
      <div class="tomofuda-heading"><h2 ref={heading} tabIndex={-1}>{examGate.mission.title}</h2></div>
      <ExamEntry remaining={remainingTargets}
        onExam={() => { setExamGate(undefined); selectNext({ ...examGate, exam: true }, false); }}
        onPractice={() => { setExamGate(undefined); selectNext({ ...examGate, exam: false }, false); }} />
      <button type="button" class="friend-text-button friend-next" onClick={() => { if (interrupt) requestSafeInterrupt(); else { setExamGate(undefined); exit(); } }}>ここで終える</button>
    </section>);
  }
  if (question && run) {
    const target = byNumber.get(question.no)!;
    const board = question.board.map(no => byNumber.get(no)!);
    // 再度練習の回は、この回の記録だけで残りを数える（selectNext と同じ判定）。
    const overallState = progress.states.get(question.mission.id);
    const againView = run.mode === 'lesson' && overallState?.complete === true
      && missionProgress((events ?? []).filter(row => row.runId !== run.id), byNumber).states.get(question.mission.id)?.complete === true;
    const runTasks = againView ? missionProgress((events ?? []).filter(row => row.runId === run.id), byNumber).states.get(question.mission.id)?.remaining ?? [] : [];
    const pendingTasks = againView ? run.variant === 'hintless' ? runTasks.filter(task => task.stage === 'none') : runTasks : overallState?.remaining ?? [];
    const steps = [...new Set(missionTasks(question.mission).map(task => task.stage))];
    const pendingStages = new Set(pendingTasks.map(task => task.stage));
    const remaining = new Set(pendingTasks.filter(task => task.stage === question.stage).flatMap(task => task.targets)).size;
    const examining = run.exam === true && question.stage === 'none';
    // ヒントなしの出題は、文の代わりに読み札の枠の上辺へ雲の印を出す（2026-12-04 利用者指示）。
    const hintless = examining || (question.stage === 'none' && !question.recovery);
    const practiceBeforeExam = run.exam === false && question.stage === 'none' && isExamMission(question.mission);
    const lessonStep = run.mode === 'lesson' && !question.recovery && steps.some(stage => stage === question.stage);
    const stageLabel = (stage: MissionEvent['stage']) => stage === 'none' && isExamMission(question.mission)
      ? (stage === question.stage && practiceBeforeExam ? '札取り' : '合格試験') : stageNames[stage];
    // 段階が1つだけの小さな課題（はじめの三首・五首の練習・七首の札流し）は、1首を1つの段階として並べる。
    const perPoem = steps.length === 1 && question.mission.template !== 'final';
    const stageTargets = [...new Set(missionTasks(question.mission).filter(task => task.stage === question.stage).flatMap(task => task.targets))];
    // 札流しは出る順が毎回変わるので、歌の並びでなく「1枚目・2枚目…」を左から埋め、
    // 済んだ枠の下に決まり字を出す（2026-12-03 利用者指示）。いま出ている歌の決まり字は答えになるので出さない。
    const flowSlots = perPoem && question.stage === 'flow';
    const flowDone = flowSlots ? stageTargets.filter(no => !pendingTasks.some(task => task.targets.includes(no)))
      .map(no => ({ no, at: events.findIndex(row => row.missionId === question.mission.id && row.stage === 'flow' && row.target === no) }))
      .sort((a, b) => (a.at < 0 ? Infinity : a.at) - (b.at < 0 ? Infinity : b.at)).map(row => row.no) : [];
    const bar: { key: string; label: string; current: boolean; complete: boolean; sub?: string }[] = flowSlots
      ? stageTargets.map((_, index) => ({ key: 'slot' + index, label: `${index + 1}枚目`,
        current: index === flowDone.length, complete: index < flowDone.length,
        sub: index < flowDone.length ? `「${byNumber.get(flowDone[index])?.prefix ?? ''}」` : undefined }))
      : perPoem
      ? question.mission.targetNos.filter(no => stageTargets.includes(no)).map(no => ({ key: String(no), label: `「${byNumber.get(no)?.prefix ?? ''}」の歌`,
        current: no === question.no, complete: !pendingTasks.some(task => task.targets.includes(no)) }))
      : steps.map(stage => ({ key: stage, label: stageLabel(stage), current: stage === question.stage, complete: !pendingStages.has(stage) }));
    const confirmation = question.stage === 'compare' || question.stage === 'flow';
    const firstSuccess = question.stage === 'both' && question.mission.template === 'first' &&
      pending?.[0]?.outcome === 'taken' && !pending[0].interrupted &&
      events.filter(row => row.missionId === question.mission.id && row.stage === 'both' &&
        row.outcome === 'taken' && !row.interrupted).length === 1;
    return frame(<section class="tomofuda friend-learning">
      <div class="tomofuda-heading">
        <h2 ref={heading} tabIndex={-1}>{run.mode === 'review' ? '復習する' : <MissionTitle mission={question.mission} />}</h2>
        {!interrupt && <button type="button" disabled={saveState === 'saving'} onClick={finishToHome}>ここで終える</button>}
      </div>
      {lessonStep ? <div class="friend-stage-progress">
        {bar.length > 1 ? <ol aria-label="課題の進み具合">
          {bar.map((step, index) => <li key={step.key} aria-current={step.current ? 'step' : undefined} data-complete={step.complete || undefined}
            data-linked={index > 0 && (bar[index - 1].complete || bar[index - 1].current) && (step.complete || step.current) || undefined}>
            <span aria-hidden="true">{step.complete && !step.current ? '✓' : index + 1}</span>
            <span>{step.label}</span>
            {step.sub && <span class="friend-stage-sub">{step.sub}</span>}
            {step.current && <span class="friend-stage-here">いまここ</span>}
            {step.complete && <span class="sr-only">完了</span>}
          </li>)}
        </ol> : <p class="friend-stage-single"><strong>{bar[0]?.label}</strong></p>}
        <p class="friend-stage-note">{!hintless && <span>{stageNotes[question.stage]}</span>}{' '}
          {!remaining ? <span>達成</span> : confirmation ? <span>あと{question.stage === 'compare' ? 1 : remaining}回</span>
            : !perPoem && <CatMeter count={remaining} label={`あと${remaining}首`} />}</p>
      </div> : <p class="tomofuda-progress">{question.recovery ? '復習' :
        '残り ' + (run.queue.length + Number(saveState !== 'saved')) + ' 問'}</p>}
      {studyStages.includes(question.stage as Stage)
        ? <StudyQuestion key={question.id} target={target} board={board} stage={question.stage as Stage}
          focus={question.mission.focusGroup} submit={finishQuestion} />
        : <TakeQuestion key={question.id} id={question.id} target={target} board={board} stage={question.stage}
          memorize={question.memorize} prepare hold={hold} hintBadge={hintless} left={lessonStep ? remaining : undefined}
          seconds={question.mission.template === 'final' && question.mission.chapter > 1 ? 5 : undefined} onStop={interrupt ? requestQuestionInterrupt : finishToHome} showAcquisition={showAcquisition}
          kanaNoticeScope={'mission:chapter:' + question.mission.chapter}
          showKanaNote={!events.some(row => missionById.get(row.missionId)?.chapter === question.mission.chapter && !studyStages.includes(row.stage as Stage) && row.id !== question.id && !row.interrupted)} exam={examining}
          tutorial={run.mode === 'lesson' && question.mission.id === 'v02-c1-start' && question.stage === 'both' &&
            question.no === question.mission.targetNos[0] && run.recent.length === 0 && !events.some(row => row.missionId === question.mission.id)} submit={finishQuestion} />}
      {firstSuccess && <p class="tomofuda-discovery">「{target.prefix}」で取れる札です（<strong class="tomofuda-one-letter">一字決まり</strong>）。</p>}
      {award !== undefined && <p class="tomofuda-award" role="status"><CatMascot size="sm" /><span class="tomofuda-award__bubble"><span class="tomofuda-award__text">{award}番の札が「取れた札」に追加されました！</span>{byNumber.get(award) && <span class="tomofuda-award__card"><CardFace card={byNumber.get(award)!} images={imageCardsEnabled} /></span>}</span></p>}
      {saveState === 'error' && pending && <div class="karuta-actions" role="status">
        保存できませんでした。<button type="button" onClick={() => void store(pending)}>もう一度保存する</button>
      </div>}
      {saveState === 'saving' && <p role="status">記録を保存しています。</p>}
      {saveState === 'saved' && question.stage !== 'compare' && <button class="primary friend-next" type="button" onClick={next}>次へ</button>}
      {stageClear?.open && <StageClearDialog cleared={stageName(stageClear.stage, question.mission)}
        next={stageClear.next && stageName(stageClear.next, question.mission)}
        onContinue={next} onStop={() => { setStageClear(undefined); requestQuestionInterrupt(); }} />}
    </section>);
  }
  if (preview) return frame(<section key="preview" ref={menuPanel} class="tomofuda friend-preview">
    <h2 ref={heading} tabIndex={-1}>{preview.title}</h2>
    <Comparison cards={preview.boardNos.map(no => byNumber.get(no)!)} focus={preview.focusGroup} />
    <button class="friend-next" type="button" onClick={() => { exit(); openMenu('chapter', 'back'); }}>課題一覧へ戻る</button>
  </section>);
  if (summary) return frame(<section ref={menuPanel} class="tomofuda friend-summary">
    <div class="tomofuda-panel tomofuda-summary" data-clear={summary.chapterCleared ? 'chapter' : summary.cleared ? 'mission' : undefined}>
      {summary.passed || summary.cleared
        // クリアしたら、その課題の花付きの猫が出てきて吹き出しで知らせる（2026-12-24 利用者指示）。
        ? <div class="mission-clear" data-result={summary.passed ? 'passed' : summary.chapterCleared ? 'chapter' : 'clear'}>
          <h2 ref={heading} tabIndex={-1} class="mission-clear__bubble">{summary.passed ? '合格！' : summary.chapterCleared ? `第${summary.chapter}章クリア！` : 'クリア！'}</h2>
          <img class="mission-clear__cat" src={flowerCatUrl(missionCat(summary.missionId))} alt="" width={176} height={176} decoding="async" />
        </div>
        : <h2 ref={heading} tabIndex={-1}>{summary.exam ? '試験の記録を保存しました' : '練習完了'}</h2>}
      <p>{summary.title}</p>
      <FriendMeter count={progress.confirmed.size} />
    </div>
    {(() => {
      const own = (events ?? []).filter(row => row.runId === summary.runId);
      return <SupportResult keys={own.map(row => 'mission:' + row.id)} ready={own.length > 0}
        poemIds={[...new Set(own.filter(row => row.stage !== 'compare' && row.stage !== 'flow').map(row => 'p' + String(row.target).padStart(3, '0')))]} />;
    })()}
    <div class="friend-actions">
      {progress.recommended && <button class="primary" type="button"
        onClick={() => start(progress.recommended!, 'lesson')}>つづける</button>}
      <button type="button" onClick={finishToHome}>ここで終える</button>
    </div>
  </section>);

  if (menuView === 'chapters' || menuView === 'chapter') return frame(<section key={menuView} ref={menuPanel} class="tomofuda friend-menu">
    {menuView === 'chapters'
      ? <><h2 ref={heading} tabIndex={-1}>課題を選ぶ</h2></>
      : <div class="friend-feature-heading"><ChapterIcon chapter={activeChapter ?? recommendedChapter} />
        <div class="friend-copy"><small class="friend-count">第{activeChapter ?? recommendedChapter}章</small>
          <h2 ref={heading} tabIndex={-1}>{chapters[(activeChapter ?? recommendedChapter) - 1]}</h2>
          {chapterDescriptions[(activeChapter ?? recommendedChapter) - 1] && <p>{chapterDescriptions[(activeChapter ?? recommendedChapter) - 1]}</p>}</div></div>}
    <section class="friend-chapters" aria-label={menuView === 'chapters' ? '全7章' : '課題一覧'}>
      {chapters.map((chapter, index) => {
        const number = index + 1;
        const units = missions.filter(mission => mission.chapter === number);
        const required = units.filter(mission => !mission.optional);
        const cleared = required.filter(mission => progress.states.get(mission.id)?.complete).length;
        const available = units.some(mission => progress.states.get(mission.id)?.unlocked);
        if (menuView === 'chapter' && number !== (activeChapter ?? recommendedChapter)) return null;
        return <section class="tomofuda-chapter" key={number} data-current={number === progress.recommended?.chapter || undefined}>
          {menuView === 'chapters' && <button class="tomofuda-row" type="button" onClick={() => {
            setActiveChapter(number);
            setSelectedMission(undefined);
            openMenu('chapter');
          }}>
            <ChapterIcon chapter={number} />
            <span class="friend-copy"><small class="friend-count">第{number}章</small><strong>{chapter}</strong>
              {chapterDescriptions[index] && <small>{chapterDescriptions[index]}</small>}
              <span class="friend-meta"><span class="friend-count">{cleared} / {required.length}課題</span>
                <MissionStatusBadge complete={cleared === required.length} unlocked={available} chapter /></span>
            </span>
            <span class="friend-chevron" aria-hidden="true">›</span>
          </button>}
          {menuView === 'chapter' && <div class="tomofuda-list friend-chapter-units">
            <p class="friend-chapter-count"><span>必須課題</span><strong class="friend-count">{cleared} / {required.length}課題</strong></p>
            <MissionProgress max={required.length || 1} value={cleared} label="必須課題の達成状況" />
            {units.map((mission, position) => {
              const state = progress.states.get(mission.id)!;
              const need = mission.prerequisites.map(key => missionById.get(key)!)
                .find(item => !progress.states.get(item.id)?.complete);
              const selected = (selectedMission === undefined ? progress.recommended?.id : selectedMission) === mission.id;
              const prefixes = mission.targetNos.slice(0, 3).map(no => byNumber.get(no)!.prefix);
              const initial = byNumber.get(mission.boardNos[0])!.lines[0][0];
              const lastMission = units[position - 1];
              const previousInitial = lastMission && byNumber.get(lastMission.boardNos[0])!.lines[0][0];
              const group = number === 5 ? ({ 0: '前半', 5: '中盤', 11: '後半', 17: '応用' } as Record<number, string>)[position]
                : number === 6 && initial !== previousInitial ? '「' + initial + '」から始まる歌' : undefined;
              return <div class="tomofuda-unit" key={mission.id} data-current={mission.id === progress.recommended?.id || undefined}>
                {group && <h3>{group}</h3>}
                <button class="tomofuda-row" type="button" id={`friend-mission-trigger-${mission.id}`} aria-controls={`friend-mission-panel-${mission.id}`} aria-expanded={selected} onClick={() => setSelectedMission(selected ? null : mission.id)}>
                  <span class="friend-mission-mark" data-complete={state.complete || undefined} aria-hidden="true">{state.complete ? '✓' : position + 1}</span>
                  <span class="friend-copy"><strong>{mission.title}</strong>
                    <small class="friend-prefixes">{prefixes.map((prefix, index) => <span key={index}>{index > 0 && <span class="friend-prefix-separator" aria-hidden="true">・</span>}{prefix}</span>)}{mission.targetNos.length > 3 && <span>ほか</span>}</small>
                    <span class="friend-meta">{mission.optional && <small>自由練習</small>}<MissionStatusBadge complete={state.complete} unlocked={state.unlocked} passed={state.passed} /></span>
                  </span>
                  <span class="friend-chevron" aria-hidden="true" data-open={selected || undefined}>›</span>
                </button>
                <MotionDisclosure open={selected} id={`friend-mission-panel-${mission.id}`} triggerId={`friend-mission-trigger-${mission.id}`} lazy><div class="tomofuda-mission-detail">
                  {need && <p class="friend-prerequisite">先に「{need.title}」の確認が必要です。</p>}
                  <p class="friend-detail-label"><strong>{mission.optional ? '練習の内容' : 'クリア条件'}</strong>
                    <span class="friend-meta"><span class="friend-count">出題 {mission.targetNos.length}首</span><span class="friend-count">盤面 {mission.boardNos.length}枚</span></span></p>
                  <ul class="karuta-condition-list">
                    {missionTasks(mission).map(task => {
                      const done = state.completedByStage.get(task.stage) ?? new Set<number>();
                      const skipped = task.targets.filter(no => !done.has(no) && state.shortened.has(no)).length;
                      const verified = task.stage === 'none' ? skipped : 0;
                      const met = done.size + skipped === task.targets.length;
                      return <li key={task.stage}><span aria-label={met ? '達成' : '未達成'}>{met ? '✓' : '○'}</span>
                        <span>{stageName(task.stage, mission)}</span><span><span class="friend-count">{done.size + verified} / {task.targets.length}首</span>
                          {skipped > verified && <small>確認により {skipped}首省略</small>}</span></li>;
                    })}
                  </ul>
                  <div class="friend-actions">
                    {state.unlocked && !state.complete && <button class="primary" type="button" disabled={importing}
                      onClick={() => start(mission, 'lesson')}>練習する</button>}
                    {state.unlocked && state.complete && <>
                      <button type="button" disabled={importing} onClick={() => start(mission, 'lesson')}>再度練習</button>
                      {missionTasks(mission).some(task => task.stage === 'none') && <button type="button" disabled={importing}
                        onClick={() => start(mission, 'lesson', 'hintless')}>ヒントなしで再度練習</button>}
                      {moreBoardSize(mission) > missionBoardSize(mission) && missionTasks(mission).some(task => (takeStagesWithExtras as readonly string[]).includes(task.stage)) &&
                        <button type="button" disabled={importing} onClick={() => start(mission, 'lesson', 'more')}>札を増やして再度練習</button>}
                    </>}
                    <button type="button" disabled={importing} onClick={() => { rememberMenu(); started.current = true; setPreview(mission); }}>札を見る</button>
                    {shortcutOpen && state.unlocked && !state.complete && mission.newNos.length > 0 && <button class="friend-text-button" type="button" disabled={importing}
                      onClick={() => start(mission, 'shortcut')}>習得確認</button>}
                    {shortcutOpen && state.unlocked && !state.complete && mission.newNos.length > 0 && <MotionDetails class="friend-shortcut-help" summary="？ この確認について"><p>覚えている札をヒントなしで取り、条件を満たした歌は練習の一部を省略できます。</p></MotionDetails>}
                  </div>
                </div></MotionDisclosure>
              </div>;
            })}
          </div>}
        </section>;
      })}
    </section>
    <button type="button" class="friend-text-button friend-next" onClick={() => openMenu(menuView === 'chapter' ? 'chapters' : 'home', 'back')}>{menuView === 'chapter' ? '課題の選択へ戻る' : '入口へ戻る'}</button>
  </section>);

  if (menuView === 'album') return frame(<section key="album" ref={menuPanel} class="tomofuda friend-menu friend-album">
    <FriendAlbum heading={<h2 ref={heading} tabIndex={-1}>札一覧</h2>} cards={[...byNumber.values()].sort((a, b) => a.poem.cardNo - b.poem.cardNo)} confirmed={progress.confirmed} retained={progress.retained} events={events ?? []} />
    <button type="button" class="friend-text-button friend-next" onClick={goBack}>{startView === 'album' ? '戻る' : '入口へ戻る'}</button>
  </section>);

  return frame(<section key="home" ref={menuPanel} class="tomofuda friend-menu">
    <FriendMeter count={progress.confirmed.size} />
    <div class="tomofuda-panel friend-feature">
      <h2 ref={heading} tabIndex={-1} class="friend-eyebrow">{progress.recommended ? '次の課題' : 'すべての課題をクリア'}</h2>
      {progress.recommended ? <>
        <div class="friend-feature-heading">
          <ChapterIcon chapter={recommendedChapter} />
          <div class="friend-copy">
            <small class="friend-count">第{recommendedChapter}章</small>
            <h3>{chapters[recommendedChapter - 1]}</h3>
            <p>{progress.recommended.title}</p>
          </div>
        </div>
        <div class="friend-actions">
          <button class="primary" type="button" disabled={importing}
            onClick={() => start(progress.recommended!, 'lesson')}>{events.length ? '次の課題に挑戦' : 'はじめる'}</button>
          {shortcutOpen && progress.recommended.newNos.length > 0 && <button class="friend-text-button" type="button" disabled={importing}
            onClick={() => start(progress.recommended!, 'shortcut')}>習得確認</button>}
                    {shortcutOpen && progress.recommended.newNos.length > 0 && <MotionDetails class="friend-shortcut-help" summary="？ この確認について"><p>覚えている札をヒントなしで取り、条件を満たした歌は練習の一部を省略できます。</p></MotionDetails>}
        </div>
      </> : <p>すべての必須の課題を確認しました。</p>}
    </div>
    <div class="friend-menu-list">
      {progress.review.length > 0 && <button type="button" class="friend-menu-row" disabled={importing}
        onClick={() => start(progress.review[0].mission, 'review')}>
        <span class="friend-row-symbol" aria-hidden="true">↺</span>
        <span class="friend-copy"><strong>復習する</strong><small>復習対象 <span class="friend-count">{progress.review.length}首</span></small></span>
        <span class="friend-chevron" aria-hidden="true">›</span>
      </button>}
      <button type="button" class="friend-menu-row" data-hy-motion-press disabled={importing} onClick={() => openMenu('chapters')}>
        <MenuIcon name="three" /><span class="friend-copy"><strong>課題を選ぶ</strong></span>
        <span class="friend-chevron" aria-hidden="true">›</span>
      </button>
      <button type="button" class="friend-menu-row" data-hy-motion-press disabled={importing} onClick={() => openMenu('album')}>
        <MenuIcon name="poem" /><span class="friend-copy"><strong>札一覧</strong><small>100枚の札と、ヒントなしで取れた札です。</small></span>
        <span class="friend-chevron" aria-hidden="true">›</span>
      </button>
    </div>
    <TomofudaGuide cards={cards} images={imageCardsEnabled} />
    {/* 折りたたまずに、一覧の下にスイッチ 1 行で置く（2026-12-03 利用者指示）。記録の書き出し・読み込みは「これまでの記録」に統合したので、ここには置かない。 */}
    <div class="karuta-options karuta-options--flat">
      <SettingToggle checked={showAcquisition} onChange={changeClock}>ストップウォッチを表示</SettingToggle>
      {clockSaveError && <p role="status">設定を保存できませんでした。</p>}
    </div>
  </section>);
}
