import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Card } from './engine.ts';
import { cardImage, imageCardsEnabled, prepareCardSet } from './cards.ts';
import { ReadingLines } from './ReadingLines.tsx';
import { StudyCountdown } from './TimingDisplay.tsx';
import { MemorizeControls } from './StudyCardDialog.tsx';
import { FeedbackMark } from '../ui/components/FeedbackMark.tsx';
import { TakenPile } from './taken-pile.tsx';
import { animateDeal } from '../ui/motion/motion-layout.ts';
import { useRouteArrival } from '../ui/motion/route-arrival.ts';
import { readingMotionMs } from './reading-motion.ts';
import { boardAngles, cpuLevels, cpuTakeAt, drawCards, type BattleSettings } from './battle-settings.ts';

// A battle against the computer runs only on this screen; nothing is sent to the battle service.
const AFTER_UPPER_MS = 3000;
const REVIEW_MS = 1600;
const DEAL_MS = 1200;
const MAX_EXTENSIONS = 3;

type Owner = 'me' | 'cpu' | 'none';
type Phase = 'dealing' | 'memorize' | 'reading' | 'review' | 'results';

export function CpuBattle({ cards, settings, onSetup, onPractice }: {
  cards: readonly Card[]; settings: BattleSettings; onSetup: () => void; onPractice?: (ids: string[]) => void;
}) {
  const { level, count, orientation, memorize, speed } = settings;
  const [game, setGame] = useState(0);
  const board = useMemo(() => drawCards(cards, count), [cards, count, game]);
  const order = useMemo(() => drawCards(board, board.length), [board]);
  const angles = useMemo(() => boardAngles(board.map((card) => card.poem.poemId), orientation), [board, orientation]);
  const [owners, setOwners] = useState<Record<string, Owner>>({});
  const [takenIds, setTakenIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('dealing');
  const [shown, setShown] = useState(0);
  const [wrong, setWrong] = useState('');
  const [mistakes, setMistakes] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [due, setDue] = useState<number | null>(null);
  const [extensions, setExtensions] = useState(0);
  const started = useRef(0);
  const decided = useRef(-1);
  const boardRef = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const current = order[index];
  const units = current ? current.lines.flat().length : 0;
  useRouteArrival(root, phase === 'results' ? 'result' : 'game', 'forward', ':scope > *');

  function begin() {
    started.current = performance.now();
    setShown(0); setWrong('');
    setPhase('reading');
  }

  // Deal the cards (pictures first), then memorize, then read.
  useEffect(() => {
    decided.current = -1;
    setOwners({}); setTakenIds([]); setIndex(0); setShown(0); setWrong(''); setMistakes(0); setTimes([]); setExtensions(0);
    setPhase('dealing');
    let active = true;
    setDue(performance.now() + DEAL_MS);
    const loaded = imageCardsEnabled ? prepareCardSet(board, true).catch(() => { /* Text faces remain. */ }) : Promise.resolve();
    const wait = new Promise((resolve) => setTimeout(resolve, DEAL_MS));
    void Promise.all([loaded, wait]).then(() => {
      if (!active) return;
      if (memorize > 0) { setDue(performance.now() + memorize * 1000); setPhase('memorize'); }
      else begin();
    });
    return () => { active = false; };
  }, [board]);

  useLayoutEffect(() => {
    if (phase === 'dealing') return animateDeal(boardRef.current, due);
  }, [phase, board]);

  useEffect(() => {
    if (phase !== 'memorize' || due === null) return;
    const timer = setTimeout(begin, Math.max(0, due - performance.now()));
    return () => clearTimeout(timer);
  }, [phase, due]);

  useEffect(() => {
    if (phase !== 'reading' || !current) return;
    const takeAt = cpuTakeAt(current, level, speed);
    const tick = setInterval(() => {
      const elapsed = performance.now() - started.current;
      setShown(Math.min(units, Math.floor(elapsed / speed) + 1));
      if (takeAt !== null && elapsed >= takeAt) finish('cpu');
      else if (elapsed >= units * speed + AFTER_UPPER_MS) finish('none');
    }, 40);
    return () => clearInterval(tick);
  }, [phase, index, current]);

  useEffect(() => {
    if (phase !== 'review') return;
    const timer = setTimeout(() => {
      if (index + 1 >= order.length) { setPhase('results'); return; }
      setIndex(index + 1);
      begin();
    }, REVIEW_MS);
    return () => clearTimeout(timer);
  }, [phase, index]);

  function finish(owner: Owner) {
    // A tap and the computer can land in the same tick; the first one decides the card.
    if (!current || decided.current === index) return;
    decided.current = index;
    if (owner === 'me') setTimes((all) => [...all, performance.now() - started.current]);
    setOwners((all) => ({ ...all, [current.poem.poemId]: owner }));
    setTakenIds((all) => [...all, current.poem.poemId]);
    setShown(units);
    setPhase('review');
  }

  function tap(card: Card) {
    if (phase !== 'reading' || wrong || owners[card.poem.poemId]) return;
    if (card.poem.poemId === current?.poem.poemId) finish('me');
    else { setWrong(card.poem.poemId); setMistakes((n) => n + 1); }
  }

  const values = Object.values(owners);
  const mine = values.filter((o) => o === 'me').length;
  const theirs = values.filter((o) => o === 'cpu').length;
  const strength = cpuLevels[level].label;

  if (phase === 'results') {
    const missed = board.filter((card) => owners[card.poem.poemId] !== 'me').map((card) => card.poem.poemId);
    const sorted = [...times].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
    const result = mine > theirs ? 'win' : mine < theirs ? 'lose' : 'draw';
    return <section class="karuta-result karuta-battle-result" ref={root}>
      <div class="karuta-level-heading"><h2>対戦の結果</h2><span class="karuta-level-badge">CPU {strength}</span></div>
      <p class="karuta-battle-verdict" data-result={result}>{result === 'win' ? 'あなたの勝ち' : result === 'lose' ? 'CPU の勝ち' : '引き分け'}</p>
      <dl class="karuta-stats">
        <div><dt>あなた</dt><dd>{mine}枚</dd></div>
        <div><dt>CPU</dt><dd>{theirs}枚</dd></div>
        <div><dt>お手つき</dt><dd>{mistakes}回</dd></div>
        <div><dt>反応の中央値</dt><dd>{median === null ? '—' : `${(median / 1000).toFixed(2)}秒`}</dd></div>
      </dl>
      <div class="karuta-actions">
        <button class="primary" type="button" onClick={() => setGame(game + 1)}>もう一度対戦する</button>
        <button type="button" onClick={onSetup}>設定を変える</button>
        {onPractice && missed.length > 0 && <button type="button" onClick={() => onPractice(missed)}>取れなかった札を練習する</button>}
      </div>
    </section>;
  }

  const memorizing = phase === 'memorize';
  const after = phase === 'review';
  const decidedOwner = after && current ? owners[current.poem.poemId] : undefined;
  return <section class="karuta-game karuta-battle-game" ref={root} aria-label="CPU との対戦">
    <BattleScore left={{ name: 'あなた', score: mine }} right={{ name: 'CPU', score: theirs, badge: strength }} />
    <div class="karuta-progress"><span>出題 {Math.min(index + 1, order.length)} / {order.length}</span><span>お手つき {mistakes}回</span></div>
    <div class="karuta-play">
      <div class="karuta-reader">
        <div class="karuta-reading karuta-reading-layout" role="group" aria-label={memorizing ? '札を覚える時間' : '読み札'} key={index}
          data-memorizing={memorizing || undefined} data-feedback={after || undefined} style={{ '--karuta-character-fade': `${readingMotionMs(speed)}ms` }}>
          <div class="karuta-reader-verse" data-part="upper" aria-hidden={memorizing || phase === 'dealing' || undefined}>
            {current && (phase === 'reading' || after) && <ReadingLines lines={current.lines} shown={shown} settled={Math.max(0, shown - 1)}
              showAnswer={after} animate={phase === 'reading'} />}
          </div>
          {memorizing && <div class="karuta-memorize-inline">
            <p class="karuta-memorize-label">暗記時間</p>
            <StudyCountdown deadline={due} totalMs={(memorize + extensions * 10) * 1000} />
            <p class="karuta-memorize-guide">札の位置を覚える</p>
          </div>}
        </div>
        <div class="karuta-message" role="status">
          {phase === 'dealing' && '札を並べています。'}
          {phase === 'reading' && wrong && <FeedbackMark kind="incorrect" label="お手つき" />}
          {decidedOwner === 'me' && <FeedbackMark kind="correct" label="取りました" />}
          {decidedOwner === 'cpu' && 'CPU が取りました。'}
          {decidedOwner === 'none' && '時間切れです。'}
        </div>
      </div>
      <div class="karuta-board" ref={boardRef} data-hy-motion-deal="stack" data-turned={orientation !== 'upright' ? 'true' : undefined}
        data-dealing={phase === 'dealing' ? 'true' : undefined} aria-label="取り札">
        {board.map((card, slot) => {
          const id = card.poem.poemId;
          const owner = owners[id];
          const showing = !owner || (after && current?.poem.poemId === id);
          const state = owner === 'me' ? 'taken' : owner ? 'answer' : wrong === id && phase === 'reading' ? 'wrong' : undefined;
          return <div class="karuta-slot" data-outcome={state} key={id} style={{ '--delay': `${slot * 50}ms` }}>
            {showing && <button type="button" class="karuta-card" disabled={phase !== 'reading'} data-state={state} data-poem-id={id}
              style={{ '--angle': `${angles.get(id) ?? 0}deg` }}
              aria-label={card.poem.reading.historical.ku.slice(3).join('、') + (owner === 'cpu' ? '、CPU が取得' : owner === 'me' ? '、あなたが取得' : '')}
              onClick={() => tap(card)}>
              <span class="karuta-card-face" key={state === 'wrong' ? mistakes : 'card'}>
                {imageCardsEnabled
                  ? <img class="karuta-card-image" src={cardImage(card)} alt="" draggable={false} />
                  : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
                {state && <span class="karuta-card-mark" aria-hidden="true">
                  {state !== 'answer' && <span class="karuta-card-mark-glyph">{state === 'wrong' ? '×' : '✓'}</span>}
                </span>}
              </span>
              {owner === 'cpu' && <small class="karuta-card-clue karuta-battle-owner" aria-hidden="true">CPU</small>}
            </button>}
          </div>;
        })}
      </div>
    </div>
    {!memorizing && phase !== 'dealing' && <TakenPile rows={(['me', 'cpu'] as const).map((who) => ({
      key: who, mine: who === 'me', label: who === 'me' ? 'あなたが取った札' : 'CPU が取った札',
      cards: takenIds.filter((id) => owners[id] === who).map((id) => board.find((card) => card.poem.poemId === id)!),
    }))} />}
    {memorizing && <MemorizeControls onStart={begin} canExtend={extensions < MAX_EXTENSIONS} extensions={extensions}
      onExtend={() => { setExtensions((n) => n + 1); setDue((at) => (at ?? performance.now()) + 10_000); }} />}
    <div class="karuta-actions karuta-game-actions">
      <button type="button" onClick={onSetup}>対戦をやめる</button>
    </div>
  </section>;
}

/** Two players side by side with their card counts; used by both kinds of battle. */
export function BattleScore({ left, right }: {
  left: { name: string; score: number; badge?: string; status?: string };
  right: { name: string; score: number; badge?: string; status?: string };
}) {
  const side = (player: typeof left, place: string) => <div class="karuta-battle-player" data-side={place}>
    <span class="karuta-battle-name">{player.name}{player.badge && <span class="karuta-level-badge">{player.badge}</span>}</span>
    <b class="karuta-battle-count" key={player.score}>{player.score}<small>枚</small></b>
    {player.status && <small class="karuta-battle-status">{player.status}</small>}
  </div>;
  return <div class="karuta-battle-score" role="group" aria-label="取った札の枚数">
    {side(left, 'left')}<span class="karuta-battle-vs" aria-hidden="true">対</span>{side(right, 'right')}
  </div>;
}
