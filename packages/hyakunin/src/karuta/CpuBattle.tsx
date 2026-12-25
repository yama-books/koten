import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LOWER_PAUSE_MS, type Card } from './engine.ts';
import { cardImage, imageCardsEnabled, prepareCardSet } from './cards.ts';
import { ReadingLines } from './ReadingLines.tsx';
import { StudyCountdown } from './TimingDisplay.tsx';
import { MemorizeControls } from './StudyCardDialog.tsx';
import { FeedbackMark } from '../ui/components/FeedbackMark.tsx';
import { TakenPile } from './taken-pile.tsx';
import { BattleResult } from './BattleResult.tsx';
import { CardClue, ClueCat, MEMORIZE_CLUE } from './CardClue.tsx';
import { NameText, Phrases } from './Phrases.tsx';
import { ProfileCat } from './ProfileCat.tsx';
import { cpuCats, myCat } from './player-cat.ts';
import { animateDeal } from '../ui/motion/motion-layout.ts';
import { useRouteArrival } from '../ui/motion/route-arrival.ts';
import { readingMotionMs } from './reading-motion.ts';
import { boardAngles, cpuLevels, drawCards, type BattleSettings } from './battle-settings.ts';
import { rangeContext } from './battle-range.ts';
import { calibrate, chooseCharacter, CpuMind, lowerSpan, CHARACTER_VERSION, type Choice, type CardPlan } from './cpu/character.ts';
import { playerStrongCards, recentCharacters } from './cpu/recommend.ts';
import { writeRecord, type BattleCard, type BattleRecord, type BattleRival, type PracticeRecord, type RoomRecord } from './records.ts';

// A battle against the computer runs only on this screen; its caller may tell the ranking who won.
// The lower verse follows the upper one after a breath; a card nobody takes ends a little after it.
const AFTER_READING_MS = 3000;
const REVIEW_MS = 1600;
const DEAL_MS = 1200;
const MAX_EXTENSIONS = 3;

/** 'me', 'none', or the seat of the CPU that took the card (0 is the first CPU). */
type Owner = 'me' | 'none' | number;
type Opponent = { choice: Choice; mind: CpuMind };
type Phase = 'dealing' | 'memorize' | 'reading' | 'review' | 'results';

export type BattleHistory = { battle: readonly BattleRecord[]; practice: readonly PracticeRecord[]; room?: readonly RoomRecord[] };
const localDay = () => { const now = new Date(); return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`; };

/** Picks this game's characters, all different, and tunes each to its step; the plain CPU stays the reference for strength. */
function meetOpponents(board: readonly Card[], settings: BattleSettings, history: BattleHistory, played: readonly string[]): Opponent[] {
  const recent = [...played, ...recentCharacters(history.battle)].slice(0, 5);
  const narrowed = rangeContext(settings, Math.random);
  const opts = { restricted: narrowed.range !== undefined, unitMs: settings.speed, lowerPauseMs: LOWER_PAUSE_MS, seats: settings.cpuCount, memorize: settings.memorize, hour: new Date().getHours(), day: localDay(),
    playerStrong: playerStrongCards(history.battle, history.practice) };
  const opponents: Opponent[] = [];
  const seated = new Set<string>();
  for (let seat = 0; seat < settings.cpuCount; seat++) {
    let choice = chooseCharacter({ level: settings.level, random: Math.random, intrusions: settings.intrusions,
      recent: [...seated, ...recent], hasRecords: history.battle.length >= 5, ...narrowed });
    for (let tries = 0; seated.has(choice.character.id) && tries < 20; tries++) {
      choice = chooseCharacter({ level: settings.level, random: Math.random, intrusions: settings.intrusions, recent: [...seated, ...recent], hasRecords: history.battle.length >= 5, ...narrowed });
    }
    seated.add(choice.character.id);
    const k = calibrate(choice.character, choice.level, board, opts);
    opponents.push({ choice, mind: new CpuMind(choice.character, choice.level, board, Math.floor(Math.random() * 2 ** 31), opts, k) });
  }
  return opponents;
}

export function CpuBattle({ cards, settings, history = { battle: [], practice: [] }, onSetup, onPractice, onSaved, onFinished }: {
  cards: readonly Card[]; settings: BattleSettings; history?: BattleHistory; onSetup: () => void; onPractice?: (ids: string[]) => void;
  onSaved?: () => void;
  /** Told once a finished game, with the player's cards against the best CPU's and the strongest step at the table. */
  onFinished?: (result: 'W' | 'L' | 'D', level: number) => void;
}) {
  const { count, orientation, memorize, speed } = settings;
  const [game, setGame] = useState(0);
  const board = useMemo(() => drawCards(cards, count), [cards, count, game]);
  const met = useRef<string[]>([]);
  const opponents = useMemo(() => meetOpponents(board, settings, history, met.current), [board]);
  const { choice } = opponents[0];
  const [cat] = useState(myCat);
  const cats = useMemo(() => cpuCats(opponents.map(({ choice: c }) => c.character.id), cat), [opponents, cat]);
  const [savedId, setSavedId] = useState('');
  /** The question at which this game's one look at the clues was used. */
  // The reading the clue was used on, or MEMORIZE_CLUE when it was used while memorizing.
  const [clueAt, setClueAt] = useState<number | null>(null);
  const level = choice.level;
  const plans = useRef<CardPlan[]>([]);
  const results = useRef<BattleCard[]>([]);
  const cardMistakes = useRef(0);
  const [cpuFault, setCpuFault] = useState<number | null>(null);
  const saved = useRef(-1);
  const order = useMemo(() => drawCards(board, board.length), [board]);
  const angles = useMemo(() => boardAngles(board.map((card) => card.poem.poemId), orientation), [board, orientation]);
  const [owners, setOwners] = useState<Record<string, Owner>>({});
  const [takenIds, setTakenIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('dealing');
  const [shown, setShown] = useState(0);
  const [lowerShown, setLowerShown] = useState(0);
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
    cardMistakes.current = 0;
    setShown(0); setLowerShown(0); setWrong(''); setCpuFault(null);
    setPhase('reading');
  }

  // Deal the cards (pictures first), then memorize, then read.
  useEffect(() => {
    decided.current = -1;
    results.current = [];
    setOwners({}); setTakenIds([]); setIndex(0); setShown(0); setLowerShown(0); setWrong(''); setMistakes(0); setTimes([]); setExtensions(0);
    setCpuFault(null); setSavedId(''); setClueAt(null);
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
    const values = Object.values(owners);
    const mine = values.filter((o) => o === 'me').length;
    // Each CPU plays its own game against the player: it counts its own cards, not the other CPUs'.
    plans.current = opponents.map(({ mind }, seat) => mind.plan(current, { index, total: order.length,
      mine, theirs: values.filter((o) => o === seat).length }));
    const shownFault = new Set<number>();
    const lower = lowerSpan(current, speed, LOWER_PAUSE_MS);
    const tick = setInterval(() => {
      const elapsed = performance.now() - started.current;
      setShown(Math.min(units, Math.floor(elapsed / speed) + 1));
      if (elapsed >= lower.start) setLowerShown(Math.min(current.lowerLength, Math.floor((elapsed - lower.start) / speed) + 1));
      plans.current.forEach(({ faultAt }, seat) => {
        if (faultAt !== null && !shownFault.has(seat) && elapsed >= faultAt) { shownFault.add(seat); setCpuFault(seat); }
      });
      // The quickest CPU that has reached its moment takes the card.
      let taker = -1;
      plans.current.forEach(({ takeAt }, seat) => {
        if (takeAt !== null && elapsed >= takeAt && (taker < 0 || takeAt < plans.current[taker].takeAt!)) taker = seat;
      });
      if (taker >= 0) finish(taker);
      else if (elapsed >= lower.end + AFTER_READING_MS) finish('none');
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
    const elapsed = performance.now() - started.current;
    const after = Math.max(0, Math.round(elapsed - current.length * speed));
    const faults = plans.current.map(({ faultAt }) => faultAt !== null && elapsed >= faultAt);
    if (results.current.some((card) => card.poemId === current.poem.poemId)) return;
    results.current = [...results.current, { poemId: current.poem.poemId, owner: typeof owner === 'number' ? 'cpu' : owner,
      ms: owner === 'me' ? after : null,
      ...(faults.some(Boolean) && { cpuFault: true as const }), ...(cardMistakes.current > 0 && { mistakes: cardMistakes.current }),
      ...(typeof owner === 'number' && owner > 0 && { by: owner }) }];
    opponents.forEach(({ mind }, seat) => mind.observe(owner === seat ? 'cpu' : owner === 'me' ? 'me' : 'none', faults[seat], owner === 'me' ? after : null));
    if (owner === 'me') setTimes((all) => [...all, elapsed]);
    setOwners((all) => ({ ...all, [current.poem.poemId]: owner }));
    setTakenIds((all) => all.includes(current.poem.poemId) ? all : [...all, current.poem.poemId]);
    setShown(units);
    setPhase('review');
  }

  function tap(card: Card) {
    if (phase !== 'reading' || wrong || owners[card.poem.poemId] !== undefined) return;
    if (card.poem.poemId === current?.poem.poemId) finish('me');
    else { setWrong(card.poem.poemId); setMistakes((n) => n + 1); cardMistakes.current++; }
  }

  const values = Object.values(owners);
  const mine = values.filter((o) => o === 'me').length;
  const takes = opponents.map((_, seat) => values.filter((o) => o === seat).length);
  const nameOf = (seat: number) => opponents[seat].choice.character.n;
  const wordOf = (seat: number) => opponents[seat].choice.character.w || '？';
  const several = opponents.length > 1;

  // Keep each finished game once, for the recommendation and the records.
  useEffect(() => {
    if (phase !== 'results' || saved.current === game || results.current.length !== order.length) return;
    saved.current = game;
    const best = Math.max(...takes);
    onFinished?.(mine > best ? 'W' : mine < best ? 'L' : 'D', Math.max(...opponents.map(({ choice: c }) => c.level)));
    met.current = [...opponents.map(({ choice: c }) => c.character.id), ...met.current].slice(0, 5);
    const cardsPlayed = results.current;
    const others: BattleRival[] = opponents.slice(1).map(({ choice: c }) => ({ id: c.character.id, v: CHARACTER_VERSION,
      fightLevel: c.level, ...(c.intrusion && { intrusion: c.intrusion }) }));
    const record: BattleRecord = {
      id: crypto.randomUUID(), date: new Date().toISOString(), kind: 'cpu',
      level: settings.level, fightLevel: level, ...(choice.intrusion && { intrusion: choice.intrusion }),
      cpu: { id: choice.character.id, v: CHARACTER_VERSION }, ...(others.length > 0 && { others }),
      mine: cardsPlayed.filter((card) => card.owner === 'me').length, theirs: cardsPlayed.filter((card) => card.owner === 'cpu').length,
      mistakes, cpuFaults: cardsPlayed.filter((card) => card.cpuFault).length, memorize, cards: cardsPlayed,
    };
    void writeRecord('battle', record).then(() => { setSavedId(record.id); onSaved?.(); }, () => { /* The game still shows its result. */ });
  }, [phase]);

  if (phase === 'results') {
    const missed = board.filter((card) => owners[card.poem.poemId] !== 'me').map((card) => card.poem.poemId);
    const sorted = [...times].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
    return <BattleResult rootRef={root} badge={`Lv${settings.level} ${cpuLevels[settings.level].label}`} savedId={savedId} stats={{ medianMs: median, mistakes }}
      players={[{ key: 'me', name: 'あなた', cat, score: mine, me: true }, ...opponents.map(({ choice: c }, seat) => ({ key: c.character.id, name: c.character.n,
        cat: cats[seat], score: takes[seat], badge: `Lv${c.level}`, word: wordOf(seat), intrusion: c.intrusion }))]}
      taken={takenIds.filter((id) => owners[id] === 'me').map((id) => board.find((card) => card.poem.poemId === id)!)}>
        <button class="primary" type="button" onClick={() => setGame(game + 1)}><Phrases>もう一度対戦する</Phrases></button>
        <button type="button" onClick={onSetup}><Phrases>設定を変える</Phrases></button>
        {onPractice && missed.length > 0 && <button type="button" onClick={() => onPractice(missed)}><Phrases>取れなかった札を練習</Phrases></button>}
    </BattleResult>;
  }

  const memorizing = phase === 'memorize';
  const after = phase === 'review';
  const decidedOwner = after && current ? owners[current.poem.poemId] : undefined;
  return <section class="karuta-game karuta-battle-game" ref={root} aria-label="CPU との対戦">
    {several ? <BattleTable players={[{ name: 'あなた', cat, score: mine, me: true },
      ...opponents.map(({ choice: c }, seat) => ({ name: c.character.n, cat: cats[seat], score: takes[seat], badge: `Lv${c.level}` }))]} />
      : <BattleScore left={{ name: 'あなた', cat, score: mine }} right={{ name: nameOf(0), cat: cats[0], score: takes[0], badge: `Lv${level}` }} />}
    {(phase === 'dealing' || memorizing) && <p class="karuta-cpu-meet" role="status">
      {opponents.some(({ choice: c }) => c.intrusion) && <span class="karuta-cpu-intrusion">乱入！</span>}
      今日の相手は{opponents.map(({ choice: c }, seat) => <span key={c.character.id}>{seat > 0 && '、'}<b>{c.character.n}</b>（{wordOf(seat)}）</span>)}
      {opponents.some(({ choice: c }) => c.intrusion) && `。乱入した CPU は${opponents.filter(({ choice: c }) => c.intrusion).map(({ choice: c }) => `Lv${c.level}`).join('と')}の強さで戦います`}
    </p>}
    <div class="karuta-progress"><span>出題 {Math.min(index + 1, order.length)} / {order.length}</span><span>お手つき {mistakes}回</span></div>
    <div class="karuta-play">
      <div class="karuta-reader">
        <div class="karuta-reading karuta-reading-layout" role="group" aria-label={memorizing ? '札を覚える時間' : '読み札'} key={index}
          data-memorizing={memorizing || undefined} data-feedback={after || undefined} data-full-poem style={{ '--karuta-character-fade': `${readingMotionMs(speed)}ms` }}>
          <div class="karuta-reader-verse" data-part="upper" aria-hidden={memorizing || phase === 'dealing' || undefined}>
            {current && (phase === 'reading' || after) && <ReadingLines lines={current.lines} shown={shown} settled={Math.max(0, shown - 1)}
              showAnswer={after} animate={phase === 'reading'} />}
          </div>
          <div class="karuta-reader-verse" data-part="lower" aria-hidden={memorizing || phase === 'dealing' || undefined}>
            {current && (phase === 'reading' || after) && <ReadingLines lines={current.lowerLines} shown={lowerShown} settled={Math.max(0, lowerShown - 1)}
              showAnswer={after} animate={phase === 'reading'} />}
          </div>
          {memorizing && <div class="karuta-memorize-inline">
            <p class="karuta-memorize-label"><Phrases>暗記時間</Phrases></p>
            <StudyCountdown deadline={due} totalMs={(memorize + extensions * 10) * 1000} />
            <p class="karuta-memorize-guide"><Phrases>札の位置を覚える</Phrases></p>
          </div>}
        </div>
        <div class="karuta-message" role="status">
          {phase === 'dealing' && '札を並べています。'}
          {phase === 'reading' && wrong && <FeedbackMark kind="incorrect" label="お手つき" />}
          {phase === 'reading' && !wrong && cpuFault !== null && (several ? `${nameOf(cpuFault)}がお手つきしました。` : 'CPU がお手つきしました。')}
          {decidedOwner === 'me' && <FeedbackMark kind="correct" label="取りました" />}
          {typeof decidedOwner === 'number' && `${nameOf(decidedOwner)}が取りました。`}
          {decidedOwner === 'none' && '時間切れです。'}
        </div>
        {phase !== 'dealing' && <ClueCat cat={cat} used={clueAt !== null} open={memorizing || phase === 'reading'} memorizing={memorizing}
          onUse={() => setClueAt(memorizing ? MEMORIZE_CLUE : index)} />}
      </div>
      <div class="karuta-board karuta-battle-board" ref={boardRef} data-hy-motion-deal="stack" data-turned={orientation !== 'upright' ? 'true' : undefined}
        data-dealing={phase === 'dealing' ? 'true' : undefined} aria-label="取り札">
        {board.map((card, slot) => {
          const id = card.poem.poemId;
          const owner = owners[id];
          const showing = owner === undefined || (after && current?.poem.poemId === id);
          const state = owner === 'me' ? 'taken' : owner !== undefined ? 'answer' : wrong === id && phase === 'reading' ? 'wrong' : undefined;
          return <div class="karuta-slot" data-outcome={state} key={id} style={{ '--delay': `${slot * 50}ms` }}>
            {showing && <button type="button" class="karuta-card" disabled={phase !== 'reading'} data-state={state} data-poem-id={id}
              style={{ '--angle': `${angles.get(id) ?? 0}deg` }}
              aria-label={card.poem.reading.historical.ku.slice(3).join('、') + (typeof owner === 'number' ? `、${several ? nameOf(owner) : 'CPU'} が取得` : owner === 'me' ? '、あなたが取得' : '')}
              onClick={() => tap(card)}>
              <span class="karuta-card-face" key={state === 'wrong' ? mistakes : 'card'}>
                {imageCardsEnabled
                  ? <img class="karuta-card-image" src={cardImage(card)} alt="" draggable={false} />
                  : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
                {state && <span class="karuta-card-mark" aria-hidden="true">
                  {state !== 'answer' && <span class="karuta-card-mark-glyph">{state === 'wrong' ? '×' : '✓'}</span>}
                </span>}
              </span>
              {((clueAt === index && phase === 'reading') || (clueAt === MEMORIZE_CLUE && memorizing)) && <CardClue text={card.prefix} />}
            </button>}
            {showing && typeof owner === 'number' && <small class="karuta-battle-owner" aria-hidden="true">{several ? nameOf(owner) : 'CPU'}</small>}
          </div>;
        })}
      </div>
    </div>
    {!memorizing && phase !== 'dealing' && <TakenPile rows={(['me', ...opponents.map((_, seat) => seat)] as Owner[]).map((who) => ({
      key: String(who), mine: who === 'me',
      label: who === 'me' ? 'あなたが取った札' : several ? `${nameOf(who as number)}が取った札` : 'CPU が取った札',
      cards: takenIds.filter((id) => owners[id] === who).map((id) => board.find((card) => card.poem.poemId === id)!),
    }))} />}
    {memorizing && <MemorizeControls onStart={begin} canExtend={extensions < MAX_EXTENSIONS} extensions={extensions}
      onExtend={() => { setExtensions((n) => n + 1); setDue((at) => (at ?? performance.now()) + 10_000); }} />}
    <div class="karuta-actions karuta-game-actions">
      <button type="button" onClick={onSetup}><Phrases>対戦をやめる</Phrases></button>
    </div>
  </section>;
}

/** The player and two or three CPUs with their card counts. */
export function BattleTable({ players }: { players: { name: string; cat: number; score: number; badge?: string; me?: boolean }[] }) {
  return <div class="karuta-battle-score karuta-battle-table" role="group" aria-label="取った札の枚数" style={{ '--players': players.length }}>
    {players.map((player, seat) => <div class="karuta-battle-player" data-side={player.me ? 'left' : undefined} key={seat}>
      <ProfileCat cat={player.cat} />
      <span class="karuta-battle-name"><NameText>{player.name}</NameText>{player.badge && <span class="karuta-level-badge">{player.badge}</span>}</span>
      <b class="karuta-battle-count" key={player.score}>{player.score}<small>枚</small></b>
    </div>)}
  </div>;
}

/** Two players side by side with their card counts; used by both kinds of battle. */
export function BattleScore({ left, right }: {
  left: { name: string; cat: number; score: number; badge?: string; status?: string };
  right: { name: string; cat: number; score: number; badge?: string; status?: string };
}) {
  const side = (player: typeof left, place: string) => <div class="karuta-battle-player" data-side={place}>
    <ProfileCat cat={player.cat} />
    <span class="karuta-battle-name"><NameText>{player.name}</NameText>{player.badge && <span class="karuta-level-badge">{player.badge}</span>}</span>
    <b class="karuta-battle-count" key={player.score}>{player.score}<small>枚</small></b>
    {player.status && <small class="karuta-battle-status">{player.status}</small>}
  </div>;
  return <div class="karuta-battle-score" role="group" aria-label="取った札の枚数">
    {side(left, 'left')}<span class="karuta-battle-vs" aria-hidden="true">対</span>{side(right, 'right')}
  </div>;
}
