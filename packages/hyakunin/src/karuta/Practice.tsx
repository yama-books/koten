import { canSuspendPracticeV03, capturePracticeV03 } from './resume-adapters-v03.ts';
import type { PreparedKarutaResumeV03 } from './prepare-resume-v03.ts';
import type { ResumeStartGateV03, ResumeInterruptV03, RegisterInterruptV03 } from '../ui/components/resume-start-gate-v03.ts';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { MotionDetails } from '../ui/motion/MotionDetails.tsx';
import { createLocalId } from '../domain/local-id.ts';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { capturePagePosition, type PagePosition } from '../ui/motion/page-position.ts';
import { useRouteArrival, type RouteDirection } from '../ui/motion/route-arrival.ts';
import { animateDeal } from '../ui/motion/motion-layout.ts';
import { FeedbackMark } from '../ui/components/FeedbackMark.tsx';
import {
  advance, createGame, currentCard, isLevel, levelSettings, lowerDelay, options,
  promptLength, remainingCards, reveal, score, showsCardClue, startDealing,
  type Action, type Attempt, type Card, type Game, type Level, type Orientation, type Settings,
} from './engine.ts';
import { loadSettings, readRecords, saveSettings, writeRecord, type PracticeRecord } from './records.ts';
import { difficultyAccess, latestLevel, promotionProgress } from './promotion.ts';
import { cardImage, imageCardsEnabled, prepareCards } from './cards.ts';
import { Choices, RangeFields, SettingToggle, SpeedSlider, fullRange } from './controls.tsx';
import { CardReview, KimarijiGuide } from './CardReview.tsx';
import { SupportResult } from './SupportResult.tsx';
import { PromotionChecklist } from './PromotionChecklist.tsx';
import { ReadingLines, ReadingPrefixHint } from './ReadingLines.tsx';
import { ReadingConventionBubbleV02, useFirstReadingNoticeV02 } from './StudyPresentationV02.tsx';
import { StudyTutorialHint, useStudyTutorialHint } from './StudyTutorialHint.tsx';
import { StudyCardDialog, MemorizeControls, StudyDetailNotice, useStudyDetailNotice } from './StudyCardDialog.tsx';
import { reviewChoices, reviewLabels, maxExtensions } from './study-support.ts';
import { CatConfirmDialog } from './StageClearDialog.tsx';
import { readingMotionMs, scheduleReadingFrame } from './reading-motion.ts';
import { AcquisitionClock, StudyCountdown } from './TimingDisplay.tsx';
import { PauseDialogV03 } from '../ui/components/PauseDialogV03.tsx';
import { loadAcquisitionClock, saveAcquisitionClock } from './timing-display.ts';

const startLabels = { manual: '手動', countdown: 'カウントダウン', immediate: 'すぐに開始' };
const orientationLabels = { upright: '正位置', opposite: '上下', quarter: '四方向', free: 'バラバラ' };
const readingLabels = { full: '上の句全部', prefix: '決まり字まで', instant: '一括表示' };
const highlightLabels = { none: 'なし', reached: 'そろったら', visible: '一字ごと', after: '回答後' };
const cardClueLabels = { none: '表示なし', memorize: '暗記中のみ', always: 'いつも表示' };
const levelNames = ['入門', '初級', '中級', '上級', '達人'];

const sampleAngles: Record<Orientation, number[]> = {
  upright: [0, 0, 0], opposite: [0, 180, 0], quarter: [0, 90, 180], free: [-29, 51, 147],
};

function DifficultyBadge({ level }: { level: Level }) {
  return <span class="karuta-level-badge">難易度 {level}</span>;
}

function CardSample({ cards, images, angles, stack = false }: {
  cards: Card[]; images: boolean; angles: number[]; stack?: boolean;
}) {
  return <span class={stack ? 'karuta-card-sample karuta-card-sample--stack' : 'karuta-card-sample'} aria-hidden="true">
    {angles.map((angle, index) => {
      const card = cards[index];
      return <span class="karuta-sample-tile" key={index}
        style={{ '--angle': `${angle}deg`, '--layer': index }} data-fallback={!images || !card}>
        {images && card && <img src={cardImage(card)} alt="" loading="lazy" onError={event => {
          event.currentTarget.parentElement?.setAttribute('data-fallback', 'true');
        }} />}
      </span>;
    })}
  </span>;
}

const nowAction = (type: Exclude<Action['type'], 'tap' | 'inspect-study'>): Action =>
  ({ type, now: performance.now(), date: new Date().toISOString() });

export function Practice({ startGate, restored, interrupt, registerInterrupt, cards, scope, initialRange, onReview, onPracticeState, routeMotion = null, returnPosition }: {
  startGate?: ResumeStartGateV03; restored?: Extract<PreparedKarutaResumeV03, { kind: 'practice' }>; interrupt?: ResumeInterruptV03; registerInterrupt?: RegisterInterruptV03;
  routeMotion?: RouteDirection | null;
  returnPosition?: PagePosition | null;
  cards: Card[]; scope: Card[]; initialRange?: { from: number; to: number }; onReview: (ids: string[]) => void; onPracticeState: (running: boolean) => void;
}) {
  const [settings, setSettings] = useState(loadSettings);
  const [level, setLevel] = useState<Level>(1);
  const [history, setHistory] = useState<Attempt[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const historyRef = useRef(history);
  historyRef.current = history;
  const [showUnlock, setShowUnlock] = useState(false);
  const access = useMemo(() => difficultyAccess(history), [history]);
  const chosenLevel = useRef(false);
  const [settingsOpen, setSettingsOpen] = useState(scope.length > 0);
  const [levelAsk, setLevelAsk] = useState<Level>();
  const homeRange = initialRange && (initialRange.from !== 1 || initialRange.to !== 100) ? initialRange : null;
  const [range, setRange] = useState(scope.length ? 'selection' : homeRange ? 'number' : 'all');
  const [numberRange, setNumbers] = useState(initialRange ?? fullRange);
  const [length, setLength] = useState(1);
  const rangeModes = scope.length ? ['all', 'number', 'length', 'selection'] : ['all', 'number', 'length'];
  const rangeNames: Record<string, string> = { all: '全100首', number: '歌番号で指定', length: '決まり字の長さ', selection: `選んだ歌（${scope.length}首）` };
  const [useImages, setUseImages] = useState(imageCardsEnabled);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const pendingBoard = useRef<Game | null>(null);
  const starting = useRef(false);
  const active = useRef(true);
  const [settingsError, setSettingsError] = useState(false);
  const [game, setGame] = useState<Game | null>(null);
  const readingNotice = useFirstReadingNoticeV02('karuta', game?.round.id,
    game?.index === 0 && game.phase === 'question' && game.shown > 0,
    game?.index === 0);
  const blockedDetail = game?.phase === 'memorize' && (!game.study || game.round.settings.memorizeReview === 'off');
  const detailNotice = useStudyDetailNotice(blockedDetail);
  const showTutorial = useStudyTutorialHint('karuta', game?.round.id, historyReady &&
    game?.round.level === 1 && game.phase === 'memorize' && game.generation === 0 && !!game.study &&
    game.round.settings.memorizeReview !== 'off' && !history.some(row => row.level === 1));
  const routeRoot = useRef<HTMLElement>(null);
  const setupPosition = useRef<PagePosition>();
  useRouteArrival(routeRoot, loading || loadError ? null : !game ? 'setup' : game.phase === 'results' ? 'result' : null,
    game ? 'forward' : routeMotion, ':scope > *', 'setup', setupPosition.current ?? returnPosition);
  const boardRef = useRef<HTMLDivElement>(null);
  const reviewOrigin = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const writingIds = useRef(new Set<string>());
  const failedIds = useRef(new Set<string>());
  const restoredOnce = useRef(false);
  const [interruptError, setInterruptError] = useState(false);
  const [failed, setFailed] = useState<Map<string, PracticeRecord>>(new Map());
  const [showAcquisition, setShowAcquisition] = useState(loadAcquisitionClock);
  const changeClock = (visible: boolean) => { setShowAcquisition(visible); if (!saveAcquisitionClock(visible)) setSettingsError(true); };
  const [reflow, setReflow] = useState(false);
  const gameRef = useRef<Game | null>(null);
  const actionFocus = useRef<HTMLButtonElement>(null);
  const focusPhase = useRef<Game['phase'] | undefined>(undefined);
  const available = range === 'selection' ? scope : range === 'number'
    ? cards.filter(card => card.poem.cardNo >= numberRange.from && card.poem.cardNo <= numberRange.to)
    : range === 'all' ? cards : cards.filter(card => card.length === length);
  // 「とりあえず始める」も、上のふきだしと詳しい設定で選んだ範囲を使う（2026-12-04 利用者指示）。
  const recommendedCards = available;
  const recommendedRange = range === 'number' ? `${numberRange.from}-${numberRange.to}` : range === 'length' ? String(length) : range;
  const recommended = levelSettings(level);
  const delay = lowerDelay(level);
  const lowerCondition = delay === null ? 'ボタンで表示'
    : level === 10 ? '上の句に続けて表示' : `上の句の終了から${delay / 1000}秒後`;
  const displayedCount = Math.min(recommended.count, recommendedCards.length);
  const stackSize = displayedCount <= 1 ? 1 : displayedCount <= 5 ? 2 : displayedCount <= 8 ? 3 : displayedCount <= 10 ? 4 : 5;
  const aids = recommended.cardClue !== 'none' ? 'both' : recommended.highlight !== 'none' ? 'reading' : 'none';
  const eligibleRange = !scope.length && recommendedCards.length >= Math.max(6, recommended.count);
  const selectedProgress = useMemo(() => promotionProgress(history, level, 1), [history, level]);
  const actualCount = Math.min(settings.count, available.length);

  function configure<K extends keyof Settings>(key: K, value: Settings[K]) {
    const next = { ...settings, [key]: value };
    setSettings(next);
    setSettingsError(!saveSettings(next));
  }

  function persist(record: PracticeRecord) {
    if (writingIds.current.has(record.id)) return;
    writingIds.current.add(record.id);
    setPending(previous => new Set(previous).add(record.id));
    void writeRecord('practice', record).then(() => {
      failedIds.current.delete(record.id);
      setHistory(previous => previous.some(attempt => attempt.id === record.id) ? previous : [...previous, record]);
      setFailed(previous => {
        const next = new Map(previous);
        next.delete(record.id);
        return next;
      });
    }, () => { failedIds.current.add(record.id); setFailed(previous => new Map(previous).set(record.id, record)); }).finally(() => {
      writingIds.current.delete(record.id);
      setPending(previous => {
        const next = new Set(previous);
        next.delete(record.id);
        return next;
      });
    });
  }

  function apply(next: Game | null) {
    const previous = gameRef.current;
    if (next === previous) return;
    gameRef.current = next;
    setGame(next);
    if (Boolean(next) !== Boolean(previous)) onPracticeState(Boolean(next));
    if (!next || next.round.id !== previous?.round.id || next.attempts.length === previous.attempts.length) return;
    const attempt = next.attempts.at(-1);
    if (!attempt) return;
    let clearedWith: string | undefined;
    if (attempt.remaining === 1 && attempt.rated && attempt.level !== undefined) {
      const progress = promotionProgress([...historyRef.current.filter(row => row.roundId !== attempt.roundId), ...next.attempts], attempt.level, attempt.studySupport?.version ?? 0);
      if (progress.passed && progress.roundIds[1] === attempt.roundId) [clearedWith] = progress.roundIds;
    }
    persist({ ...attempt, ...(clearedWith && { clearedWith }), settings: next.round.settings, range: next.round.range });
  }

  function dispatch(action: Action) {
    if (document.hidden && action.type !== 'pause') return;
    if (gameRef.current) apply(advance(gameRef.current, action));
  }

  useLayoutEffect(() => {
    if (!restored || restoredOnce.current) return;
    restoredOnce.current = true; setUseImages(restored.images);
    const next = startDealing(restored.game, performance.now(), matchMedia('(prefers-reduced-motion: reduce)').matches);
    apply(document.hidden ? advance(next, nowAction('pause')) : next);
  }, [restored]);
  const [exitOpen, setExitOpen] = useState(false);
  function requestExit() {
    const current = gameRef.current;
    if (!current || !interrupt) return;
    const blocked = () => starting.current || writingIds.current.size > 0 || failedIds.current.size > 0;
    if (blocked()) { setInterruptError(true); return; }
    if (current.phase === 'results') { apply(null); return; }
    const wasPaused = current.phase === 'paused';
    if (!wasPaused) dispatch(nowAction('pause'));
    const guard = () => { if (blocked()) throw new Error('Save the current attempt first.'); };
    const canResume = canSuspendPracticeV03(gameRef.current, blocked());
    const cancel = () => { setExitOpen(false); if (!wasPaused && gameRef.current?.phase === 'paused') dispatch(nowAction('resume')); };
    setInterruptError(false);
    const opened = interrupt({ canResume, endGuard: guard, cancel,
      capture: async () => { guard(); const records = await readRecords(); guard(); return capturePracticeV03(gameRef.current!, useImages, records.practice, blocked()); },
      lossNote: canResume ? '再開した回は昇級判定の対象外です。' : undefined });
    if (opened) setExitOpen(true); else cancel();
  }
  useLayoutEffect(() => {
    if (!registerInterrupt) return;
    registerInterrupt(game ? requestExit : undefined);
    return () => registerInterrupt(undefined);
  });
  async function prepare(game: Game, images: boolean) {
    if (starting.current) return;
    if (startGate) {
      try {
        await startGate(async () => {
          await prepareCards(game.round, images);
          if (!active.current) throw new Error('Practice view has closed.');
          return () => {
            pendingBoard.current = null; setLoadError(false); setUseImages(images); setReflow(false);
            const next = startDealing(game, performance.now(), matchMedia('(prefers-reduced-motion: reduce)').matches);
            apply(document.hidden ? advance(next, nowAction('pause')) : next);
          };
        });
      } catch { if (active.current) { pendingBoard.current = game; setLoadError(true); } }
      return;
    }
    starting.current = true;
    pendingBoard.current = game;
    setLoadError(false);
    setLoading(true);
    onPracticeState(true);
    try {
      await prepareCards(game.round, images);
      if (!active.current) return;
      pendingBoard.current = null;
      setUseImages(images);
      setReflow(false);
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const next = startDealing(game, performance.now(), reduced);
      apply(document.hidden ? advance(next, nowAction('pause')) : next);
    } catch {
      if (active.current) setLoadError(true);
    } finally {
      starting.current = false;
      if (active.current) setLoading(false);
    }
  }

  function chooseLevel(next: Level) {
    chosenLevel.current = true;
    setShowUnlock(false);
    setLevel(next);
  }

  /** 詳しい設定を開いているときは、難易度の自動設定で任意設定が消えることを先に確かめる（2026-12-04 利用者指示）。 */
  function askLevel(step: -1 | 1) {
    const next = level + step;
    if (settingsOpen && isLevel(next) && next <= access.limit) { setLevelAsk(next); return; }
    stepLevel(step);
  }

  function stepLevel(step: -1 | 1) {
    chosenLevel.current = true;
    if (step === 1 && level >= access.limit) {
      if (level < 10) setShowUnlock(true);
      return;
    }
    setShowUnlock(false);
    setLevel(current => {
      const next = current + step;
      return isLevel(next) && next <= access.limit ? next : current;
    });
  }

  function start(mode: 'recommended' | 'settings' | 'again', requested?: Level) {
    const prior = gameRef.current;
    if (starting.current || (mode === 'again' && !prior)) return;
    const source = mode === 'recommended' ? recommendedCards : mode === 'settings' ? available : prior!.round.slots.map(slot => slot.card);
    if (!source.length) return;
    if (!prior) setupPosition.current = capturePagePosition();
    const standardLevel = mode === 'recommended' ? requested ?? level : mode === 'again' ? prior?.round.level : undefined;
    if (mode === 'recommended' && standardLevel !== undefined && standardLevel > access.limit) return;
    const config = { ...(mode === 'recommended' ? levelSettings(standardLevel!) : mode === 'settings' ? settings : prior!.round.settings), deal: true };
    if (mode === 'recommended') chooseLevel(standardLevel!);
    const promotion = mode === 'recommended' && !scope.length && standardLevel !== undefined
      ? { previousPoems: promotionProgress(history, standardLevel, 1).previousPoems } : undefined;
    const rangeKey = range === 'number' ? `${numberRange.from}-${numberRange.to}` : range === 'length' ? String(length) : range;
    const next = createGame(source, config,
      mode === 'recommended' ? recommendedRange : mode === 'settings' ? rangeKey : prior!.round.range, createLocalId(), Math.random, 0, true,
      standardLevel, promotion);
    void prepare(next, useImages);
  }

  useEffect(() => {
    active.current = true;
    void readRecords().then(({ practice }) => {
      if (!active.current) return;
      setHistory(previous => [...new Map([...practice, ...previous].map(row => [row.id, row])).values()]);
      setHistoryReady(true);
      if (!chosenLevel.current) setLevel(latestLevel(practice) ?? 1);
    }, () => {});
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!game) return;
    function suspend() { dispatch(nowAction('pause')); }
    function visibility() { if (document.hidden) suspend(); }
    let width = window.innerWidth;
    function resize() {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      if (gameRef.current?.phase === 'question' || gameRef.current?.phase === 'memorize') {
        setReflow(true);
        suspend();
      }
    }
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('popstate', suspend);
    window.addEventListener('resize', resize);
    visibility();
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('popstate', suspend);
      window.removeEventListener('resize', resize);
    };
  }, [game?.round.id]);

  useEffect(() => {
    if (!game || game.due === null) return;
    const due = game.due;
    const cancel = scheduleReadingFrame(due, () => {
      const current = gameRef.current;
      if (current?.due === due && current.round.id === game.round.id && current.phase === game.phase &&
        current.generation === game.generation && current.index === game.index && !document.hidden) dispatch(nowAction('timer'));
    }, game.phase === 'question' && game.round.level !== undefined);
    return cancel;
  }, [game?.due, game?.round.id, game?.phase, game?.generation, game?.index]);

  useEffect(() => {
    if (!game || game.round.level !== undefined || game.phase !== 'question' ||
      game.shown >= promptLength(currentCard(game), game.round.settings.reading)) return;
    let frame = 0;
    const timeout = window.setTimeout(() => {
      frame = requestAnimationFrame(timestamp => {
        const current = gameRef.current;
        if (!document.hidden && current?.round.id === game.round.id && current.phase === 'question' &&
          current.index === game.index && current.generation === game.generation && current.shown === game.shown) apply(reveal(current, timestamp));
      });
    }, game.shown === 0 ? 0 : game.round.settings.speed);
    return () => { clearTimeout(timeout); cancelAnimationFrame(frame); };
  }, [game?.phase, game?.round.id, game?.index, game?.generation, game?.shown]);

  useEffect(() => {
    if (game?.phase === focusPhase.current) return;
    focusPhase.current = game?.phase;
    if (game?.phase === 'paused' || game?.phase === 'results' || game?.phase === 'memorize') actionFocus.current?.focus({ preventScroll: true });
  }, [game?.phase]);

  useLayoutEffect(() => {
    if (game?.phase === 'dealing') return animateDeal(boardRef.current, game.due);
  }, [game?.round.id, game?.phase, game?.due]);

  if (loading || loadError) return <section class="karuta-setup">
    {loading && <p role="status">札を読み込んでいます。</p>}
    {loadError && <>
      <p role="status">札を読み込めませんでした。</p>
      <div class="karuta-actions">
        <button type="button" onClick={() => {
          if (pendingBoard.current) void prepare(pendingBoard.current, useImages);
        }}>もう一度読み込む</button>
        {useImages && <button class="primary" type="button" onClick={() => {
          if (pendingBoard.current) void prepare(pendingBoard.current, false);
        }}>文字札で始める</button>}
        <button type="button" onClick={() => {
          pendingBoard.current = null;
          setLoadError(false);
          apply(null);
          onPracticeState(false);
        }}>設定に戻る</button>
      </div>
    </>}
  </section>;

  if (!game) return <section class="karuta-setup" ref={routeRoot}>
    {scope.length > 0 && <section class="karuta-scope-intro" aria-label="選んだ歌の練習"><h2>選んだ歌で練習</h2><p>{scope.length}首・{scope.map(card => card.prefix).join('、')}</p></section>}
    <div class="karuta-quick" data-follow={settingsOpen || undefined}>
      <div class="karuta-range-bubble" role="group" aria-label="出題範囲">
        <span class="karuta-range-bubble__label">出題範囲</span>
        {range === 'selection' ? <span>選んだ歌</span> : range === 'length' ? <span>決まり字{length}字</span> : <span class="karuta-range-bubble__fields">
          <input aria-label="最初の番" type="number" inputMode="numeric" min="1" max="100" value={range === 'all' ? 1 : numberRange.from}
            onChange={event => { const value = Math.min(100, Math.max(1, Number(event.currentTarget.value) || 1)); setNumbers(current => ({ from: Math.min(value, current.to), to: Math.max(value, current.to) })); setRange('number'); }} />
          <span aria-hidden="true">〜</span>
          <input aria-label="最後の番" type="number" inputMode="numeric" min="1" max="100" value={range === 'all' ? 100 : numberRange.to}
            onChange={event => { const value = Math.min(100, Math.max(1, Number(event.currentTarget.value) || 100)); setNumbers(current => ({ from: Math.min(value, current.from), to: Math.max(value, current.from) })); setRange('number'); }} />
          <span>番</span></span>}
        <b class="karuta-range-bubble__count">{available.length}<small>首</small></b>
      </div>
      <section class="karuta-level-panel" aria-labelledby="karuta-level-title">
        <div class="karuta-level-category"><h2 id="karuta-level-title">難易度</h2><span class="karuta-level-badge">{levelNames[Math.floor((level - 1) / 2)]}</span></div>
        <div class="karuta-level-stepper">
          <button type="button" aria-label="難易度を下げる" disabled={level === 1} onClick={() => askLevel(-1)}>−</button>
          <output aria-label="選択中の難易度"><span key={level}>{level}</span></output>
          <div class="karuta-level-up">
            <button type="button" aria-label="難易度を上げる" disabled={level === 10} onClick={() => askLevel(1)}>＋</button>
            {showUnlock && level === access.limit && level < 10 && <p class="karuta-level-tip" role="status">
              難易度{access.next}をクリアすると、{access.limit + 1}に挑戦できます。
            </p>}
          </div>
        </div>
        <div class="karuta-level-meter" aria-hidden="true"><span style={{ inlineSize: `${level * 10}%` }} /></div>
        <dl class="karuta-level-conditions" key={level}>
          <div><dt>取り札</dt><span class="karuta-level-sample" aria-hidden="true"><CardSample cards={cards} images={useImages} angles={Array(stackSize).fill(0)} stack /></span>
            <dd>{displayedCount}枚</dd></div>
          <div><dt>札の向き</dt><span class="karuta-level-sample" aria-hidden="true"><CardSample cards={cards} images={useImages} angles={sampleAngles[recommended.orientation]} /></span>
            <dd>{orientationLabels[recommended.orientation]}</dd></div>
          <div><dt>決まり字</dt><span class="karuta-level-sample" aria-hidden="true"><span class="karuta-aid-sample" data-aids={aids}>
            <span><b>す</b></span><span><b>す</b></span>
          </span></span>
            <dd class="karuta-keep">{recommended.cardClue === 'memorize' ? level === 4 ? <>暗記中のみ<wbr />半数に表示</> : <>暗記中のみ<wbr />札に表示</>
              : aids === 'both' ? '札にも表示' : aids === 'reading' ? '歌に表示' : '表示なし'}</dd></div>
        </dl>
        <p class="karuta-level-note karuta-level-note--center">暗記 {recommended.memorize}秒・札の確認：{reviewLabels[recommended.memorizeReview ?? 'full']}</p>
        {!eligibleRange && <p class="karuta-level-note">
          この範囲の練習は昇級判定の対象外です。
        </p>}
        <PromotionChecklist level={level} progress={selectedProgress} cleared={access.cleared.has(level)} />
      </section>
      {settingsOpen
        ? <button class="primary karuta-start-follow" type="button" disabled={!actualCount} onClick={() => start('settings')}>この設定で札を並べる</button>
        : <button class="primary" type="button" onClick={() => start('recommended')}>とりあえず始める</button>}
      <button id="karuta-practice-settings-trigger" class="karuta-settings-toggle" type="button" aria-expanded={settingsOpen} aria-controls="karuta-practice-settings"
        onClick={() => setSettingsOpen(open => !open)}>{settingsOpen ? '設定を閉じる' : '詳しく設定してから始める'}</button>
    </div>
    <KimarijiGuide cards={cards} images={useImages} />
    <MotionDisclosure open={settingsOpen} id="karuta-practice-settings" triggerId="karuta-practice-settings-trigger" lazy><div class="karuta-custom">
    <div class="karuta-fields">
      <div class="karuta-setting-panel karuta-setting-panel--wide">
        <Choices label="出題範囲" value={range} values={rangeModes} format={value => rangeNames[value]} onChange={setRange} />
        {range === 'number' && <RangeFields value={numberRange} onChange={setNumbers} />}
        {range === 'length' && <Choices label="出題する決まり字" value={length} values={[1, 2, 3, 4, 5, 6]} format={n => `${n}字`} oneLine onChange={setLength} />}
      </div>
      <SettingToggle checked={showAcquisition} onChange={changeClock}>ストップウォッチを表示</SettingToggle>
      <Choices label="札の枚数" value={settings.count} values={options.count} illustrated format={n => <>
        <CardSample cards={cards} images={useImages} angles={Array.from({ length: n / 5 }, () => 0)} stack />
        <span class="karuta-choice-caption">{n}枚</span>
      </>} onChange={value => configure('count', value)} />
      <SpeedSlider speed={settings.speed} disabled={settings.reading === 'instant'} onChange={value => configure('speed', value)} />
      <Choices label="札の向き" value={settings.orientation} values={options.orientation} illustrated format={value => <>
        <CardSample cards={cards} images={useImages} angles={sampleAngles[value]} />
        <span class="karuta-choice-caption">{orientationLabels[value]}</span>
      </>} onChange={value => configure('orientation', value)} />
    </div>
    <MotionDetails class="karuta-options" summary="さらに細かい設定">
        <p class="karuta-level-note">難易度{level}の下の句は{lowerCondition}。</p>
        <div class="karuta-fields">
          <Choices label="始め方" value={settings.start} values={options.start} format={value => startLabels[value]} onChange={value => configure('start', value)} />
          {settings.start === 'countdown' && <Choices label="札を覚える時間" value={settings.memorize} values={options.memorize} format={n => `${n}秒`} onChange={value => configure('memorize', value)} />}
          <Choices label="読み札の表示" value={settings.reading} values={options.reading} oneLine format={value => readingLabels[value]} onChange={value => configure('reading', value)} />
          <Choices label="決まり字の強調" value={settings.highlight} values={options.highlight} oneLine format={value => highlightLabels[value]} onChange={value => configure('highlight', value)} />
          <Choices label="暗記中の札の確認" value={settings.memorizeReview === 'off' ? 'off' : 'full'} values={reviewChoices} disabled={settings.start === 'immediate'} format={value => reviewLabels[value]} onChange={value => configure('memorizeReview', value)} />
          <Choices label="取り札の決まり字" value={settings.cardClue} values={options.cardClue}
            format={value => cardClueLabels[value]} onChange={value => configure('cardClue', value)} />
          {settings.start === 'immediate' && settings.cardClue === 'memorize' &&
            <p>「すぐに開始」では札を覚える時間がありません。暗記中に表示するには、手動かカウントダウンを選んでください。</p>}
          <Choices label="表示後の回答時間" value={settings.limit} values={options.limit} format={n => n ? `${n}秒` : '制限なし'} onChange={value => configure('limit', value)} />
        </div>
        <div class="karuta-checks">
          <SettingToggle checked={settings.lastOnly} onChange={value => configure('lastOnly', value)}>最後の一字だけ強調</SettingToggle>
        </div>
    </MotionDetails>
    {actualCount < settings.count && <p role="status">{actualCount ? `この範囲では${actualCount}枚で練習します。` : 'この範囲には出題できる歌がありません。'}</p>}
    <p class="karuta-level-note">自由設定の練習は昇級判定の対象外です。</p>
    {settingsError && <p role="status">設定を保存できませんでした。次に開くときに選び直してください。</p>}
    </div></MotionDisclosure>
    {levelAsk && <CatConfirmDialog title={`難易度${levelAsk}に設定しますか？`}
      body="指定難易度で自動設定します。任意設定の内容は失われますが、よろしいですか？"
      confirm={`難易度${levelAsk}に設定する`} cancel="やっぱり自分で設定する"
      onConfirm={() => { const next = levelAsk; setLevelAsk(undefined); setSettingsOpen(false); chooseLevel(next); }}
      onCancel={() => setLevelAsk(undefined)} />}
  </section>;

  const totals = score(game.attempts);
  const done = game.phase === 'results';
  const busy = pending.size > 0;
  const status = busy ? '記録を保存しています。' : failed.size ? '保存できていない記録があります。' : '';
  if (done) {
    const resultLevel = game.round.level;
    const interrupted = game.attempts.length !== game.round.questions.length || game.attempts.some(attempt => attempt.outcome === 'aborted');
    const progress = resultLevel !== undefined && game.round.rated && !interrupted &&
      !busy && failed.size === 0 ? promotionProgress(history, resultLevel, 1) : null;
    const followingLevel = (resultLevel ?? 10) + 1;
    const passed = resultLevel !== undefined && access.cleared.has(resultLevel);
    const nextLevel = progress && passed && isLevel(followingLevel) && followingLevel <= access.limit ? followingLevel : undefined;
    const review = [...new Set(game.attempts.filter(attempt => attempt.outcome !== 'aborted' && (!attempt.firstCorrect || attempt.usedHint)).map(attempt => attempt.poemId))];
    const assisted = game.attempts.filter(attempt => attempt.outcome === 'taken' && attempt.usedHint).length;
    return <section class="karuta-result" ref={routeRoot}>
      <div class="karuta-level-heading">
        <h2>{interrupted ? '途中までの結果' : '練習の結果'}</h2>
        {resultLevel !== undefined && <DifficultyBadge level={resultLevel} />}
      </div>
      {progress && resultLevel !== undefined && <PromotionChecklist level={resultLevel} progress={progress} cleared={passed} />}
      {(!game.round.rated || interrupted) && <p class="karuta-level-note">この回は昇級判定の対象外です{game.studySupport && !game.studySupport.eligible && game.round.level !== undefined ? '（標準の時間ではないため）' : ''}。</p>}
      {game.studySupport && <p class="karuta-level-note">暗記 {Math.round(game.studySupport.elapsedMs / 1000)}秒・延長 {game.studySupport.extensions}回・確認 {new Set(game.studySupport.views.map(view => view.poemId)).size}首{!game.studySupport.eligible && game.round.level !== undefined && game.round.rated && !interrupted ? '（標準の時間ではないため判定対象外）' : ''}</p>}
      <CardReview attempts={game.attempts} cards={game.round.questions} images={useImages}
        cardClue={game.round.settings.cardClue === 'always'} />
      <dl class="karuta-stats">
        <div><dt>取った札</dt><dd>{totals.taken}枚</dd></div>
        <div><dt>獲得率</dt><dd>{totals.total ? `${Math.round(totals.taken / totals.total * 100)}%` : '—'}</dd></div>
        {resultLevel !== undefined && <>
          <div><dt>上の句で獲得</dt><dd>{totals.taken - assisted}枚</dd></div>
          <div><dt>下の句で獲得</dt><dd>{assisted}枚</dd></div>
        </>}
        <div><dt>初回正解率</dt><dd>{totals.total ? `${Math.round(totals.first / totals.total * 100)}%` : '—'}</dd></div>
        <div><dt>お手つき</dt><dd>{totals.mistakes}回</dd></div>
        <div><dt>反応の中央値</dt><dd>{totals.median === null ? '—' : `${(totals.median / 1000).toFixed(2)}秒`}</dd></div>
      </dl>
      <SupportResult keys={game.attempts.map(attempt => 'practice:' + attempt.id)}
        poemIds={[...new Set(game.attempts.filter(attempt => attempt.outcome !== 'aborted').map(attempt => attempt.poemId))]}
        ready={!busy && failed.size === 0} />
      {status && <p role="status">{status}</p>}
      {failed.size > 0 && <button type="button" disabled={busy} onClick={() => failed.forEach(persist)}>もう一度保存する</button>}
      <div class="karuta-actions">
        {resultLevel !== undefined && <button ref={actionFocus} class="primary" type="button" disabled={busy || failed.size > 0}
          onClick={() => start('recommended', nextLevel ?? resultLevel)}>{nextLevel === undefined ? '別の札で練習する' : `難易度 ${nextLevel} に進む`}</button>}
        {nextLevel !== undefined && <button type="button" onClick={() => start('recommended', resultLevel)}>同じ難易度を続ける</button>}
        <button ref={resultLevel === undefined ? actionFocus : undefined} class={resultLevel === undefined ? 'primary' : undefined} type="button"
          disabled={busy || failed.size > 0} onClick={() => start('again')}>同じ札で練習する</button>
        <button type="button" disabled={busy || failed.size > 0} onClick={() => apply(null)}>設定に戻る</button>
        {review.length > 0 && <button type="button" disabled={busy || failed.size > 0} onClick={() => onReview(review)}>決まり字を復習する</button>}
      </div>
    </section>;
  }

  // v0.3a: 一時停止中も盤面を残し、上に PauseDialogV03 を重ねる。表示だけ元の段階を使い、操作の判定は実際の段階で行う。
  const paused = game.phase === 'paused';
  const view = paused ? { ...game, phase: game.resume ?? 'memorize' } : game;
  const card = currentCard(game);
  const { highlight, lastOnly, cardClue, readingClue, start: startMode } = game.round.settings;
  // Normal practice: do not show memorize-only clues during the deal or reading.
  const clue = showsCardClue(game) && (cardClue !== 'memorize' || view.phase === 'memorize');
  const reserveClueSpace = cardClue === 'always' || (cardClue === 'memorize' && startMode !== 'immediate');
  const after = view.phase === 'feedback';
  const availableIds = new Set(remainingCards(game).map(item => item.poem.poemId));
  const last = game.attempts.at(-1);
  const standard = game.round.level !== undefined;
  const showAnswer = after && last && (!standard || last.outcome === 'taken' || last.outcome === 'revealed');
  if (showAnswer) availableIds.add(last.poemId);
  const playing = !paused && view.phase === 'question' && game.shown > 0;
  const manualLower = game.round.level !== undefined && lowerDelay(game.round.level) === null;
  const memorizing = view.phase === 'memorize';
  const countdown = memorizing ? game.due : null;
  const frozenLeft = paused && memorizing ? game.timeLeft : null;
  const policy = game.round.settings.memorizeReview ?? 'full';
  const canInspect = memorizing && !!game.study && policy !== 'off';
  const inspected = game.study?.inspected ? game.round.slots.find(slot => slot.card.poem.poemId === game.study?.inspected)?.card ?? null : null;

  function renderLines(lines: string[][], upper: boolean) {
    const shown = upper ? game!.shown : game!.lowerShown;
    const settled = game!.settled?.[upper ? 'upper' : 'lower'] ?? 0;
    return <ReadingLines lines={lines} shown={shown} settled={settled} showAnswer={Boolean(showAnswer)}
      animate={!after && view.phase === 'question' && game!.round.settings.reading !== 'instant'}
      emphasize={unitIndex => upper && unitIndex < card.length && (!lastOnly || unitIndex === card.length - 1)
        && (highlight === 'visible' || (highlight === 'reached' && (shown >= card.length || after)) || (highlight === 'after' && after))} />;
  }

  return <section class="karuta-game">
    {interruptError && <p role="alert">先に練習記録を保存してください。</p>}

    <div class="karuta-progress"><span>取った札 {totals.taken} / {game.round.slots.length}枚</span><span>出題 {game.index + 1} / {game.round.slots.length}</span><span>お手つき {totals.mistakes}回</span></div>
    <div class="karuta-play" data-paused={paused || undefined}>
      <div class="karuta-reader">
        <ReadingConventionBubbleV02 {...readingNotice} />
        <div class="karuta-reading karuta-reading-layout" role="group" aria-label={memorizing ? '札を覚える時間' : '読み札'} key={game.generation}
          data-memorizing={memorizing || undefined} data-full-poem={standard || undefined} data-feedback={after || undefined} style={{ '--karuta-character-fade': `${readingMotionMs(game.round.settings.speed)}ms` }}>
          <div class="karuta-reader-verse" data-part="upper" aria-hidden={memorizing || undefined}>{renderLines(card.lines, true)}</div>
          {standard && <div class="karuta-reader-verse" data-part="lower" aria-hidden={memorizing || undefined}>{renderLines(card.lowerLines, false)}</div>}
          {memorizing && <div class="karuta-memorize-inline">
            <p class="karuta-memorize-label">暗記時間</p>
            {(countdown !== null || frozenLeft !== null) && <StudyCountdown deadline={countdown} frozenMs={frozenLeft} totalMs={(game.round.settings.memorize + (game.study?.extensions ?? 0) * 10) * 1000} />}
            {!showTutorial && <p class="karuta-memorize-guide">{canInspect ? '札をタップして歌を確認' : '札の位置を覚える'}</p>}
          </div>}
        </div>
        {readingClue && <ReadingPrefixHint prefix={card.prefix} shown={view.phase === 'question' || after} />}
        {showAcquisition && <AcquisitionClock started={game.started} running={!paused && view.phase === 'question'} elapsed={after ? last?.elapsed ?? null : null} valid={game.timingValid && !game.lowerStartedBy} />}
        <div class="karuta-message" role="status">
          {view.phase === 'dealing' && '札を並べています。'}
          {view.phase === 'question' && game.wrongSlot && <FeedbackMark kind="incorrect" label="お手つき" />}
          {after && last?.outcome === 'taken' && <FeedbackMark kind="correct" label="取りました" />}
          {after && last?.outcome === 'timeout' && <>時間切れ。正しい札は<br /><span class="karuta-answer-line">「{card.poem.ku.slice(3).join('　')}」</span>です。</>}
          {after && last?.outcome === 'skipped' && (standard ? 'この問題をとばしました。' : <>とばしました。正しい札は<br /><span class="karuta-answer-line">「{card.poem.ku.slice(3).join('　')}」</span>です。</>)}
        </div>
      </div>
      <div class="karuta-board" ref={boardRef} data-hy-motion-deal="stack" data-turned={game.round.settings.orientation !== 'upright' ? 'true' : undefined} data-clue={reserveClueSpace ? 'true' : undefined} data-dealing={view.phase === 'dealing' ? 'true' : undefined} aria-label="取り札">
        <StudyTutorialHint visible={showTutorial && !inspected} />
        {game.round.slots.map(({ card: slot, angle }, index) => {
          const id = slot.poem.poemId;
          const state = showAnswer && last.poemId === id ? (last.outcome === 'taken' ? 'taken' : 'answer')
            : playing && game.wrongSlot === id ? 'wrong' : undefined;
          return <div class="karuta-slot" data-outcome={state} key={id} style={{ '--delay': `${index * 50}ms` }}>
            {availableIds.has(id) && <button type="button" class="karuta-card" disabled={!playing && !memorizing} aria-haspopup={canInspect ? 'dialog' : undefined}
              data-state={state}
              style={{ '--angle': `${angle}deg` }} aria-label={`${clue && (!game.round.hintIds || game.round.hintIds.includes(id)) ? `${slot.prefix}、` : ''}${slot.poem.reading.historical.ku.slice(3).join('、')}${canInspect ? '、歌を確認' : ''}${state === 'answer' ? '、正解の札' : ''}`}
              onClick={event => {
                const current = gameRef.current;
                if (canInspect && current?.phase === 'memorize') {
                  reviewOrigin.current = event.currentTarget;
                  dispatch({ type: 'inspect-study', poemId: id, now: performance.now(), date: new Date().toISOString() });
                } else if (current?.phase === 'memorize') detailNotice.show();
                else if (playing && current?.phase === 'question') dispatch({ type: 'tap', poemId: id, now: performance.now(), date: new Date().toISOString() });
              }}>
              <span class="karuta-card-face" key={state === 'wrong' ? game.mistakes : 'card'}>
                {useImages
                  ? <img class="karuta-card-image" src={cardImage(slot)} alt="" draggable={false} />
                  : <span class="karuta-card-lines" aria-hidden="true">{slot.fudaLines.map((line, lineIndex) => <span key={lineIndex}>{line}</span>)}</span>}
                {state && <span class="karuta-card-mark" aria-hidden="true">
                  {state !== 'answer' && <span class="karuta-card-mark-glyph">{state === 'wrong' ? '×' : '✓'}</span>}
                </span>}
              </span>
              {clue && (!game.round.hintIds || game.round.hintIds.includes(id)) && <small class="karuta-card-clue" aria-hidden="true">{slot.prefix}</small>}
            </button>}
          </div>;
        })}
      </div>
    </div>
    {blockedDetail && <StudyDetailNotice visible={detailNotice.visible} />}
    {memorizing && <MemorizeControls startRef={actionFocus} onStart={() => dispatch(nowAction('start'))} onExtend={() => dispatch(nowAction('extend'))} canExtend={countdown !== null && !!game.study && game.study.extensions < maxExtensions} extensions={game.study?.extensions ?? 0} disabled={!!inspected} />}
    <StudyCardDialog card={inspected} full={!!game.study?.full} canReveal={policy === 'step' && !game.study?.full} images={useImages} origin={reviewOrigin.current?.querySelector('.karuta-card-face')} onReveal={() => inspected && dispatch({ type: 'inspect-study', poemId: inspected.poem.poemId, reveal: true, now: performance.now(), date: new Date().toISOString() })} onClose={() => { dispatch(nowAction('close-study')); reviewOrigin.current?.focus({ preventScroll: true }); }} />
    <PauseDialogV03 open={paused && !exitOpen} note={reflow ? '画面の大きさが変わったため、札の位置が変わりました。' : undefined}
      resumeLabel={reflow ? '札の位置を確認する' : undefined}
      onResume={() => { if (gameRef.current?.phase !== 'paused') return; dispatch(nowAction(reflow ? 'recheck' : 'resume')); setReflow(false); }}
      onStop={() => { if (interrupt) requestExit(); else dispatch(nowAction('abort')); }} />
    <div class="karuta-actions karuta-game-actions">
      <button type="button" disabled={paused} onClick={() => dispatch(nowAction('pause'))}>一時停止</button>
      {manualLower && <button class="karuta-lower-button" type="button" disabled={!playing || game.readingStage !== 'waiting'}
        onClick={() => dispatch(nowAction('hint'))}><span class="karuta-play-icon" aria-hidden="true" />下の句</button>}
      {playing && game.readingStage === 'complete' && <button class="karuta-action-wide" type="button" onClick={() => dispatch(nowAction('answer'))}>正しい札を確認する</button>}
      <button class="karuta-action-wide" type="button" disabled={!playing} onClick={() => dispatch(nowAction('skip'))}>とばす</button>
    </div>
    {!busy && failed.size > 0 && <p role="status">保存できていない記録があります。</p>}
  </section>;
}
