import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CardClue } from './CardClue.tsx';
import { cardImage, imageCardsEnabled, prepareCards } from './cards.ts';
import { advance, createMissionQuestion, readableUpper, showsCardClue, type Action, type Card } from './engine.ts';
import { boundary, type MissionEvent, type Stage } from './tomofuda-model.ts';
import { StudyFuda } from './CardReview.tsx';
import { FriendPoemDialog } from './FriendPoemDialog.tsx';
import { ReadingLines, ReadingPrefixHint } from './ReadingLines.tsx';
import { ReadingConventionBubbleV02, useFirstReadingNoticeV02, StudyPromptStageV02 } from './StudyPresentationV02.tsx';
import { StudyTutorialHint, useStudyTutorialHint } from './StudyTutorialHint.tsx';
import { MemorizeControls, StudyCardDialog, StudyDetailNotice, useStudyDetailNotice } from './StudyCardDialog.tsx';
import { maxExtensions, type ReviewMode, type StudySummary } from './study-support.ts';
import { readingMotionMs, scheduleReadingFrame } from './reading-motion.ts';
import { animateDeal } from '../ui/motion/motion-layout.ts';
import { AcquisitionClock, StudyCountdown } from './TimingDisplay.tsx';
import { PauseDialogV03 } from '../ui/components/PauseDialogV03.tsx';

export type QuestionFacts = Pick<MissionEvent, 'picks' | 'readable' | 'boundary' | 'early' | 'errors' |
  'lower' | 'revealed' | 'interrupted' | 'outcome'> & { studySupport?: StudySummary };

const number = (card: Card) => card.poem.cardNo;
const lower = (card: Card) => card.poem.reading.modern.ku.slice(3).join('　');

export function MissionCard({ card }: { card: Card }) {
  return imageCardsEnabled
    ? <img class="karuta-card-image" src={cardImage(card)} alt="" draggable={false} />
    : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, index) => <span key={index}>{line}</span>)}</span>;
}

function Reading({ lines, shown, emphasis = 0, animate = false, settled = 0 }: {
  lines: string[][]; shown: number; emphasis?: number; animate?: boolean; settled?: number;
}) {
  return <div class="tomofuda-verse"><ReadingLines lines={lines} shown={shown} settled={settled}
    animate={animate} emphasize={offset => offset < emphasis} /></div>;
}

export function Comparison({ cards, focus }: { cards: Card[]; focus?: string | null }) {
  const [selected, setSelected] = useState<Card | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <p class="friend-comparison-guide">{focus
      ? '藤色の決まり字を比べて、見分ける文字を確認。'
      : '藤色が決まり字です。'}</p>
    <div class="tomofuda-compare friend-comparison" data-hy-motion-enter>
      {cards.map((card, index) => <article key={number(card)} style={{ '--hy-motion-index': index }}>
        <p class="friend-compare-number"><strong>{number(card)}番</strong></p>
        <div class="tomofuda-pair">
          <Reading lines={card.lines} shown={Infinity} emphasis={card.length} />
          <button class="friend-compare-detail" type="button" aria-haspopup="dialog"
            aria-label={number(card) + '番の歌を詳しく見る'} onClick={event => {
              trigger.current = event.currentTarget;
              setSelected(card);
            }}>
            <span class="tomofuda-sample" role="img" aria-label={lower(card)}><MissionCard card={card} /></span>
            <span class="friend-compare-hint">タップで詳細</span>
          </button>
        </div>
      </article>)}
    </div>
    <FriendPoemDialog selected={selected} face={selected && <MissionCard card={selected} />}
      origin={selected ? trigger.current?.querySelector('.tomofuda-sample') : null}
      onClose={() => { setSelected(null); trigger.current?.focus({ preventScroll: true }); }} />
  </>;
}

export function StudyQuestion({ target, board, stage, focus, submit }: {
  target: Card; board: Card[]; stage: Stage;
  focus?: string | null; submit: (facts: QuestionFacts) => void;
}) {
  const [answered, setAnswered] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [pickedNo, setPickedNo] = useState<number>();
  const [pickedText, setPickedText] = useState<string>();
  const gate = boundary(target, board);
  const stagePosition = focus ? [...focus].length : gate - 1;
  const targetUnits = target.lines.flat();
  function answer(correct: boolean, picked?: number) {
    if (answered) return;
    setPickedNo(picked);
    if (!correct) {
      setWrong(true);
      return;
    }
    setAnswered(true);
    submit({ picks: picked === undefined ? [] : [picked], readable: targetUnits.length, boundary: gate,
      early: 0, errors: Number(wrong), lower: false, revealed: stage === 'flow', interrupted: false,
      outcome: stage === 'flow' || stage === 'compare' ? 'viewed' : 'correct' });
  }
  if (stage === 'compare') return <div class="tomofuda-panel friend-compare-panel">
    {answered ? <p role="status">札の違いを確認しました。</p> : <><Comparison cards={board} focus={focus} />
      <button class="primary" type="button" onClick={() => answer(true)}>確認した</button></>}
  </div>;
  if (stage === 'flow') return <div class="tomofuda-panel">
    <StudyPromptStageV02 face={<StudyFuda card={target} images={imageCardsEnabled} />}
      prefix={answered ? target.prefix : undefined} announcePrefix={answered} />
    {!answered && <button class="primary" type="button" onClick={() => answer(true)}>決まり字を見る</button>}
  </div>;
  const endings = [...new Set(board.map(card => card.lines.flat()[stagePosition]).filter(Boolean))];
  const askCharacter = stage === 'find' && endings.length >= 2;
  const askReverse = stage === 'reverse' || (stage === 'find' && !askCharacter);
  return <div class="tomofuda-panel">
    <h3>{askCharacter ? 'どの文字で確定？' : askReverse ? '決まり字は？' : '取り札は？'}</h3>
    {askReverse ? <StudyFuda card={target} images={imageCardsEnabled} />
      : askCharacter ? <p>{targetUnits.slice(0, stagePosition).join('')} □ <span>・{lower(target)}</span></p>
        : <div class="friend-study-reading"><Reading lines={target.lines} shown={Infinity} emphasis={target.length} /></div>}
    {askCharacter || askReverse ? <div class="karuta-actions friend-study-choices">
      {askCharacter ? endings.map(character => {
        const marked = pickedText === character ? answered ? 'correct' : 'wrong' : undefined;
        return <button class="friend-study-choice" key={character} type="button" disabled={answered}
          data-marked={marked} onClick={() => { setPickedText(character); answer(character === targetUnits[stagePosition]); }}>
          {character}{marked && <span class="friend-study-choice-mark" aria-hidden="true">{marked === 'correct' ? '✓' : '×'}</span>}
        </button>;
      }) : board.map(card => {
        const marked = pickedNo === number(card) ? answered ? 'correct' : 'wrong' : undefined;
        return <button class="friend-study-choice" key={number(card)} type="button" disabled={answered}
          data-marked={marked} onClick={() => answer(card === target, number(card))}>
          {card.prefix}{marked && <span class="friend-study-choice-mark" aria-hidden="true">{marked === 'correct' ? '✓' : '×'}</span>}
        </button>;
      })}
    </div> : <div class="friend-study-cards" role="group" aria-label="取り札">
      {board.map(card => {
        const marked = pickedNo === number(card) ? answered ? 'correct' : 'wrong' : undefined;
        return <button class="friend-study-card" key={number(card)} type="button" disabled={answered}
          aria-label={lower(card)} data-marked={marked} onClick={() => answer(card === target, number(card))}>
          <span class="tomofuda-sample">
            <MissionCard card={card} />
            {marked && <span class="friend-study-mark" aria-hidden="true">{marked === 'correct' ? '✓' : '×'}</span>}
          </span>
          <span class="friend-study-label">{lower(card)}</span>
        </button>;
      })}
    </div>}
    <p class="karuta-message" role="status">{answered ? '正解！' : wrong ? 'もう一度' : ''}</p>
  </div>;
}

export function TakeQuestion({ id, target, board, stage, memorize = false, prepare = false, showAcquisition = true, tutorial = false, exam = false, hintBadge = false, showKanaNote = true, kanaNoticeScope = 'mission', hold = false, left, seconds: fixedSeconds, onStop, submit }: {
  id: string; target: Card; board: Card[]; stage: Stage | 'review' | 'shortcut'; memorize?: boolean; prepare?: boolean; showAcquisition?: boolean; tutorial?: boolean;
  /** 試験中（Q14）。札の確認と暗記延長を止める。 */
  exam?: boolean; hintBadge?: boolean; showKanaNote?: boolean; kanaNoticeScope?: string;
  /** 共通の中断確認を開いている間。画面を隠したときと同じ規則で止める（暗記は一時停止、読み中は中断扱い）。 */
  hold?: boolean;
  /** 課題の中で、この段階にあと何首残っているか。暗記時間に大きく出す。 */
  left?: number;
  /** 暗記時間の秒数。省くと札の枚数で決める（まとめの短縮は裁定 2026-12-03）。 */
  seconds?: number;
  /** 一時停止ダイアログの「今日はここまで」。持ち主の共通終了確認へつなぐ。 */
  onStop?: () => void;
  submit: (facts: QuestionFacts) => void;
}) {
  // 札取り②も全文で確かめる（2026-12-04 利用者裁定）。全文を見た回の記録は既存の規則どおり1段下がる。
  const policy: ReviewMode = exam ? 'off' : memorize || stage === 'both' || stage === 'poem' ? 'full' : 'off';
  const seconds = fixedSeconds ?? (board.length <= 3 ? 10 : board.length <= 5 ? 15 : 20);
  const preparation = prepare ? { seconds, policy } : undefined;
  const [game, setGame] = useState(() => createMissionQuestion(board, target, id, performance.now(), memorize, preparation, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false));
  const reviewOrigin = useRef<HTMLButtonElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<'loading' | 'error' | 'ready'>('loading');
  const readingNotice = useFirstReadingNoticeV02(kanaNoticeScope, id,
    showKanaNote && load === 'ready' && game.phase === 'question' && game.shown > 0,
    showKanaNote);
  const blockedDetail = load === 'ready' && game.phase === 'memorize' && (!game.study || policy === 'off');
  const detailNotice = useStudyDetailNotice(blockedDetail);
  const showTutorial = useStudyTutorialHint('mission', id, tutorial && load === 'ready' &&
    game.phase === 'memorize' && game.generation === 0 && !!game.study && policy !== 'off');
  const [retry, setRetry] = useState(0);
  const [earlyCard, setEarlyCard] = useState<number>();
  const [finished, setFinished] = useState<QuestionFacts>();
  const state = useRef({ game, early: 0, picks: [] as number[], done: false, earlyUntil: 0 });
  const gate = boundary(target, board);
  const showPoemHint = stage === 'poem' || stage === 'both';
  const wait = stage === 'wait';
  const showCardHint = memorize ? showsCardClue(game) : stage === 'both';

  function act(type: Exclude<Action['type'], 'inspect-study'>, picked?: Card) {
    const current = state.current;
    if (current.done || (document.hidden && type !== 'abort' && type !== 'pause')) return;
    const now = performance.now();
    const date = new Date().toISOString();
    const readable = readableUpper(current.game, now);
    if (type === 'tap' && current.game.phase !== 'question') return;
    if (type === 'tap' && picked) {
      if (now < current.earlyUntil || now < current.game.cooldown) return;
      if (readable < gate) {
        current.early++;
        current.earlyUntil = now + 250;
        setEarlyCard(number(picked));
        return;
      }
      if (current.picks.length < 20) current.picks.push(number(picked));
    }
    const action: Action = type === 'tap' ? { type, now, date, poemId: picked!.poem.poemId } : { type, now, date };
    const next = advance(current.game, action);
    current.game = next;
    setGame(next);
    const last = next.attempts.at(-1);
    if (type !== 'abort' && !last) return;
    current.done = true;
    const facts: QuestionFacts = { picks: current.picks.slice(0, 20), readable, boundary: gate,
      early: Math.min(current.early, 20), errors: Math.min(next.mistakes, 20), lower: Boolean(next.lowerStartedBy),
      revealed: last?.outcome === 'revealed', interrupted: type === 'abort' || !next.timingValid,
      ...(next.studySupport && { studySupport: next.studySupport }),
      outcome: type === 'abort' || !next.timingValid ? 'interrupted'
        : last?.outcome === 'taken' ? 'taken' : 'skipped' };
    setFinished(facts);
    submit(facts);
  }

  useEffect(() => {
    let active = true;
    void prepareCards(state.current.game.round, imageCardsEnabled).then(() => {
      if (!active) return;
      const initial = createMissionQuestion(board, target, id, performance.now(), memorize, preparation, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, true);
      state.current.game = initial;
      setGame(initial);
      setLoad('ready');
      if (document.hidden) { if (initial.phase === 'memorize' || initial.phase === 'dealing') act('pause'); else act('abort'); }
    }, () => { if (active) setLoad('error'); });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    if (load !== 'ready' || game.phase !== 'memorize' || game.due === null) return;
    const tick = () => { const current = state.current.game; const now = performance.now(); if (!document.hidden && current.phase === 'memorize' && current.due !== null && now >= current.due) act('timer'); };
    tick(); const interval = window.setInterval(tick, 100); const timer = window.setTimeout(tick, Math.max(0,game.due-performance.now()));
    return () => { clearInterval(interval); clearTimeout(timer); };
  }, [load, game.phase, game.due]);

  function inspect(card: Card, origin: HTMLButtonElement) {
    const current = state.current;
    if (current.done || document.hidden || current.game.phase !== 'memorize') return;
    reviewOrigin.current = origin;
    current.game = advance(current.game,{type:'inspect-study',poemId:card.poem.poemId,now:performance.now(),date:new Date().toISOString()});
    setGame(current.game);
  }

  useLayoutEffect(() => {
    if (load === 'ready' && game.phase === 'dealing') return animateDeal(boardRef.current, game.due);
  }, [load, game.phase, game.due]);

  useEffect(() => {
    if (load !== 'ready' || (game.phase !== 'question' && game.phase !== 'dealing') || game.due === null) return;
    return scheduleReadingFrame(game.due, () => {
      if (state.current.game === game && !document.hidden) act('timer');
    }, game.phase === 'question');
  }, [game, load]);

  useEffect(() => {
    if (load !== 'ready') return;
    function suspend() { if (state.current.game.phase === 'paused') return; if (state.current.game.phase === 'memorize' || state.current.game.phase === 'dealing') act('pause'); else act('abort'); }
    function visibility() { if (document.hidden) suspend(); }
    let width = window.innerWidth;
    function resize() {
      if (width === window.innerWidth) return;
      width = window.innerWidth;
      suspend();
    }
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('resize', resize);
    };
  }, [load]);

  useEffect(() => {
    if (!hold || load !== 'ready') return;
    const phase = state.current.game.phase;
    if (phase === 'paused' || phase === 'results') return;
    act(phase === 'memorize' || phase === 'dealing' ? 'pause' : 'abort');
  }, [hold, load]);

  if (load === 'error') return <div class="tomofuda-panel">
    <p role="status">札を表示できませんでした。</p>
    <button type="button" onClick={() => { setLoad('loading'); setRetry(value => value + 1); }}>もう一度読み込む</button>
  </div>;
  const shown = game.shown;
  const last = game.attempts.at(-1);
  const preparing = game.phase === 'memorize';
  const paused = game.phase === 'paused';
  const canInspect = load === 'ready' && preparing && !!game.study && policy !== 'off';
  const inspected = board.find(card => card.poem.poemId === game.study?.inspected) ?? null;
  const countdown = load === 'ready' && preparing ? game.due : null;
  const frozenLeft = paused && game.resume === 'memorize' ? game.timeLeft : null;
  return <div class="tomofuda-panel">
    {wait && <p>見分ける文字が出るまで待とう。</p>}

    <div class="karuta-play tomofuda-play" data-paused={paused || undefined}>
      <div class="karuta-reader" data-hint-badge={hintBadge || undefined}>
        {hintBadge && <span class="friend-hint-badge">ヒントなし</span>}
        <ReadingConventionBubbleV02 {...readingNotice} />
        <div role="group" aria-label={preparing || paused ? '暗記時間' : '読み札'} class="tomofuda-reading karuta-reading-layout" data-full-poem="true" data-memorizing={preparing || paused || undefined}
          data-feedback={!!finished || undefined} style={{ '--karuta-character-fade': `${readingMotionMs(game.round.settings.speed)}ms` }}>
          <Reading lines={target.lines} shown={shown} emphasis={showPoemHint ? target.length : 0} animate={!finished} settled={game.settled?.upper} />
          <Reading lines={target.lowerLines} shown={game.lowerShown} animate={!finished} settled={game.settled?.lower} />
          {(preparing || paused) && <div class="karuta-memorize-inline"><p class="karuta-memorize-label">{load !== 'ready' ? '札を読み込んでいます' : paused ? '一時停止中' : '暗記時間'}</p>{(countdown !== null || frozenLeft !== null) && <StudyCountdown deadline={countdown} frozenMs={frozenLeft} totalMs={(seconds+(game.study?.extensions??0)*10)*1000} />}{preparing && !showTutorial && <p class="karuta-memorize-guide">{canInspect ? '札をタップして歌を確認' : '札の位置を覚える'}</p>}</div>}
          {preparing && !!left && <p class="karuta-memorize-left">あと<b>{left}</b>首</p>}
        </div>
        {showPoemHint && <ReadingPrefixHint prefix={target.prefix} shown={shown >= target.length} />}
        {showAcquisition && <AcquisitionClock started={game.started} running={load === 'ready' && game.phase === 'question' && !finished} elapsed={finished ? last?.elapsed ?? null : null} valid={game.timingValid && !game.lowerStartedBy} />}
        <p class="karuta-message" role="status">
          {load !== 'ready' ? '札を読み込んでいます。' : game.phase === 'dealing' ? '札を並べています。' : finished?.interrupted ? '読みを中断しました。次へ進むと同じ札を練習できます。'
            : last?.outcome === 'taken' ? '取りました。'
              : last ? ''
                : game.wrongSlot ? 'お手つき'
                  : earlyCard !== undefined ? 'まだ早い' : ''}
        </p>
      </div>
      <div class="karuta-board tomofuda-board" ref={boardRef} data-hy-motion-deal="stack" data-dealing={load === 'ready' && game.phase === 'dealing' || undefined} data-loading={load !== 'ready' || undefined} data-clue={stage === 'both' || memorize || undefined}
        data-small-board={board.length < 5 || undefined}
        style={board.length < 5 ? { '--friend-board-size': board.length } : undefined} aria-label="取り札">
        <StudyTutorialHint visible={showTutorial && !inspected} />
        {board.map(card => {
          const no = number(card);
          const marked = finished?.interrupted ? undefined
            : last && card === target ? last.outcome === 'taken' ? 'taken' : 'answer'
              : !last && game.wrongSlot === card.poem.poemId ? 'wrong' : undefined;
          return <div class="karuta-slot" key={no} data-outcome={marked}>
            <button type="button" class="karuta-card" style={{ '--angle': '0deg' }} aria-label={(showCardHint ? card.prefix + '、' + lower(card) : lower(card)) + (marked === 'answer' ? '、正解の札' : '')}
              aria-disabled={load !== 'ready' || !!finished || (game.phase !== 'question' && !preparing)} aria-haspopup={canInspect ? 'dialog' : undefined} data-state={marked}
              onClick={event => { if (canInspect) inspect(card,event.currentTarget); else if (blockedDetail) detailNotice.show(); else if (load === 'ready' && game.phase === 'question') act('tap', card); }}>
              <span class="karuta-card-face">
                <MissionCard card={card} />
                {marked && <span class="karuta-card-mark" aria-hidden="true">
                  {marked !== 'answer' && <span class="karuta-card-mark-glyph">{marked === 'wrong' ? '×' : '✓'}</span>}
                </span>}
              </span>
              {showCardHint && <CardClue text={card.prefix} />}
            </button>
          </div>;
        })}
      </div>
    </div>
    {onStop ? <PauseDialogV03 open={paused && !hold} resumeLabel={game.resume === 'dealing' ? '再開する' : '暗記を再開する'}
      onResume={() => { if (state.current.game.phase === 'paused') act('resume'); }} onStop={onStop} />
      : paused && <button type="button" class="primary" onClick={() => act('resume')}>{game.resume === 'dealing' ? '再開する' : '暗記を再開する'}</button>}
    {blockedDetail && <StudyDetailNotice visible={detailNotice.visible} />}
    {preparing && <MemorizeControls onStart={()=>act('start')} onExtend={()=>act('extend')} canExtend={!exam && countdown!==null && !!game.study && game.study.extensions<maxExtensions} extensions={game.study?.extensions??0} disabled={load!=='ready'||!!inspected}/>}
    <StudyCardDialog card={inspected} full={!!game.study?.full} canReveal={false} images={imageCardsEnabled} origin={reviewOrigin.current?.querySelector('.karuta-card-face')} onReveal={()=>{}} onClose={()=>{act('close-study');reviewOrigin.current?.focus({preventScroll:true});}}/>
    {!finished && load === 'ready' && game.phase === 'question' && <div class="karuta-actions">
      <button class="karuta-lower-button" type="button" aria-label="下の句を読む" disabled={game.readingStage !== 'waiting'} onClick={() => act('hint')}><span class="karuta-play-icon" aria-hidden="true" />下の句</button>
      <button type="button" disabled={shown === 0} onClick={() => act('skip')}>とばす</button>
    </div>}
  </div>;
}
