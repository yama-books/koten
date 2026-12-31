import { NameText, Phrases } from './Phrases.tsx';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NavigationHeaderV03 } from '../ui/components/NavigationV03.tsx';
import type { Poem } from '../data/schema.ts';
import { LOCAL_POEM_IDS, LOCAL_READING_HASH } from '../../../../services/karuta-battle/hyakunin-local.mjs';
import { encodePool, HYAKUNIN_DECK_SIZE, HYAKUNIN_POEM_IDS, HYAKUNIN_READING_HASH, HYAKUNIN_VERSION, LOWER_PAUSE_MS, READING_UNIT_MS } from '../../../../services/karuta-battle/hyakunin-deck.mjs';
import { makeCards, options } from './engine.ts';
import { cardImage, imageCardsEnabled, prepareCardSet } from './cards.ts';
import { BattleScore, CpuBattle, type BattleHistory } from './CpuBattle.tsx';
import { BattleRecords, recordLine } from './BattleRecords.tsx';
import { Choices, LevelSlider, SpeedSlider } from './controls.tsx';
import { readRecords, writeRecord } from './records.ts';
import { recentCharacters, recommendLevel } from './cpu/recommend.ts';
import { CardClue, ClueCat } from './CardClue.tsx';

// Marks the clue as used while memorizing, before the first reading.
const MEMORIZING_ROUND = 'memorizing';
import { CardSample, orientationLabels, randomSampleAngles, roomOrientationLabels, sampleAngles } from './card-sample.tsx';
import { FeedbackMark } from '../ui/components/FeedbackMark.tsx';
import { TakenPile, takenOrder } from './taken-pile.tsx';
import { useRouteArrival } from '../ui/motion/route-arrival.ts';
import { animateDeal } from '../ui/motion/motion-layout.ts';
import { countChoices, cpuLevels, cpuWaits, loadBattleSettings, memorizeChoices, roomOrientations, saveBattleSettings, type BattleSettings } from './battle-settings.ts';
import { MIN_CARDS, rangeContext, rangeNumbers, type BattleRange } from './battle-range.ts';
import { RangePicker } from './range-picker.tsx';
import { characterById, chooseCharacter } from './cpu/character.ts';
import { playerName } from './player-name.ts';
import { MyProfile, ProfileCat } from './ProfileCat.tsx';
import { Banzuke, WeekStars } from './Banzuke.tsx';
import { addBout, addCpuBout, banzukeToken, knownRank, rankIsDue, readBanzuke, weekBouts, type Bout } from './banzuke-store.ts';
import { MIN_CARDS_READ, type ShownTitle } from '../../../../services/karuta-battle/banzuke.mjs';
import { BattleResult } from './BattleResult.tsx';
import { catFor, cpuCats, myCat } from './player-cat.ts';
import type { RoomCpu } from './multiplayer-transport.ts';
import { ReadingLines } from './ReadingLines.tsx';
import { readingMotionMs } from './reading-motion.ts';
import { SeatPicker, seatCounts, type SeatKind } from './seat-picker.tsx';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { roundKey, useBattle, type Snapshot } from './multiplayer-transport.ts';
import './karuta.css';
import './multiplayer.css';

const names = ['A', 'B', 'C', 'D'];

/** The host's device picks distinct characters; the server plays them at the chosen step. */
function pickRoomCpus(count: number, level: BattleSettings['roomLevel'], recent: readonly string[], range?: BattleRange): RoomCpu[] {
  const narrowed = range ? rangeContext(range, Math.random) : {};
  const seated: string[] = [];
  for (let i = 0; i < count; i++) {
    let choice = chooseCharacter({ level, random: Math.random, intrusions: false, recent: [...seated, ...recent], ...narrowed });
    for (let tries = 0; seated.includes(choice.character.id) && tries < 20; tries++) {
      choice = chooseCharacter({ level, random: Math.random, intrusions: false, recent: [...seated, ...recent], ...narrowed });
    }
    if (!seated.includes(choice.character.id)) seated.push(choice.character.id);
  }
  return seated.map((id) => ({ id, level }));
}
const phaseText: Record<Snapshot['payload']['phase'], string> = {
  LOBBY: '全員の準備を待っています',
  COUNTDOWN: '読み札を待っています',
  ROUND_OPEN: '札を1枚選んでください',
  ROUND_REVIEW: 'この問題の取得が決まりました',
  PAUSED: '対戦を一時停止しています',
  RESULTS: '対戦結果',
  CLOSED: 'この部屋の対戦は終了しました',
};
// The private service seats a player by the room's six-digit passphrase; no approval step.
const passphraseErrors: Record<string, string> = {
  BAD_INVITE: '6桁の合言葉を入れてください。',
  ROOM_NOT_FOUND_OR_INVALID_INVITE: 'この合言葉の部屋が見つかりません。数字と、部屋が作られてから15分以内かを確かめてください。',
  RATE_LIMIT: '合言葉の入力が続いたため、少し待ってからもう一度入れてください。',
};
// A random match has no passphrase and no friend to call, so its messages point elsewhere.
const matchErrors: Record<string, string> = {
  RATE_LIMIT: '相手を探す操作が続いたため、少し待ってからもう一度押してください。',
  DAILY_LIMIT: '今日はこれ以上、相手を探せません。CPU との対戦か、合言葉での対戦を選んでください。',
  SERVICE_BUSY: 'いま部屋がいっぱいです。少し待ってからもう一度押してください。',
  REQUEST_CONFLICT: '相手を探せませんでした。もう一度押してください。',
  RECONNECT_REQUIRED: 'この対戦には戻れません。「もう一度相手を探す」を押してください。',
  ROOM_EXPIRED: 'この対戦は終わりました。「もう一度相手を探す」を押してください。',
};
const errors: Record<string, string> = {
  BAD_INVITE: '招待リンクか6桁の番号を入力してください。',
  PENDING_APPROVAL: 'ホストの承認を待っています。承認されたら、もう一度「参加する」を押してください。',
  VERSION_MISMATCH: 'この部屋と教材が一致しません。対戦を始められません。',
  ROOM_NOT_FOUND_OR_INVALID_INVITE: 'この招待では参加できません。',
  ROOM_FULL: 'この部屋は満員です。',
  RECONNECT_REQUIRED: 'この席に戻れませんでした。部屋が終わったか、別の画面からこの席に入り直した可能性があります。「新しく部屋を作る」を押して、部屋を作り直してください。',
  ROOM_EXPIRED: 'この部屋は終わりました。「新しく部屋を作る」を押して、部屋を作り直してください。',
  RATE_LIMIT: '少し待ってから、もう一度お試しください。',
  CLOCK_UNSTABLE: '通信が不安定で、時間を測れませんでした。少し待ってから「時計を合わせ直す」を押してください。',
  REMATCH_LIMIT: 'この部屋での対戦は5回までです。',
  NOT_ENOUGH_TIME: 'この部屋には再戦に必要な時間が残っていません。',
  NOT_READY: '全員が戻るまでお待ちください。',
  NOT_HOST: 'CPU を入れられるのは、部屋を作った人だけです。',
  INVALID_CPUS: 'CPU を入れられませんでした。もう一度押してください。',
  STALE_ROUND: 'この問題の取得は締め切りました。',
};

// The room keeps a dropped seat this long (RECONNECT_WINDOW in services/karuta-battle/lifecycle.mjs).
const SEAT_HOLD_MS = 20_000;
// A random match: when to offer the CPU, how long a waiting room can still be found, and the memorizing time.
const MATCH_OFFER_MS = 30_000;
const MATCH_FRESH_MS = 120_000;
const MATCH_MEMORIZE_MS = 60_000;
const lateRejoin = '接続が切れてから20秒を過ぎたため、この席には戻れません。「新しく部屋を作る」を押して、部屋を作り直してください。';

/** Whole seconds left until a moment on this screen's clock. */
function SecondsLeft({ until }: { until: number }) {
  const left = () => Math.max(0, Math.ceil((until - performance.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    setSeconds(left());
    const timer = setInterval(() => setSeconds(left()), 250);
    return () => clearInterval(timer);
  }, [until]);
  return <b>{seconds}</b>;
}

/** A verse one letter at a time on the room's clock, so every screen shows each letter at the same moment. */
function RoomReading({ lines, startAt, offset, open, after = 0 }: { lines: readonly (readonly string[])[]; startAt: number | null; offset: number | null; open: boolean; /** Milliseconds from the round's start to its first letter. */ after?: number }) {
  const units = lines.flat().length;
  const timed = open && startAt !== null && offset !== null;
  const count = () => timed ? Math.max(0, Math.min(units, Math.floor((performance.now() + offset! - startAt! - after) / READING_UNIT_MS) + 1)) : units;
  const [shown, setShown] = useState(count);
  useEffect(() => {
    setShown(count());
    if (!timed) return;
    const tick = setInterval(() => setShown(count()), 40);
    return () => clearInterval(tick);
  }, [timed, startAt, offset, units, after]);
  return <ReadingLines lines={lines} shown={shown} settled={Math.max(0, shown - 1)} showAnswer={!timed} animate={timed} />;
}

function Countdown({ starts, offset }: { starts: number; offset: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    let frame = 0;
    function draw() {
      const remaining = Math.max(0, Math.ceil((starts - performance.now() - offset) / 1000));
      setSeconds(remaining);
      if (remaining) frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [starts, offset]);
  return seconds ? <span aria-hidden="true"> {seconds}</span> : null;
}

export function Multiplayer({ endpoint, poems, initialInvite, onBack, onPractice, deck, fullDeck = false, roomCapacity = 4, loadTitles }: {
  /** The learning titles to show on the own row of the ranking. */ loadTitles?: () => Promise<readonly ShownTitle[] | undefined>;
  endpoint: string; poems: Poem[]; initialInvite: string; onBack?: () => void; onPractice?: (ids: string[]) => void; roomCapacity?: 2 | 4; fullDeck?: boolean; deck?: { ids: readonly string[]; version: string; cardIdForPrompt: (prompt: string) => string };
}) {
  const battle = useBattle(endpoint, fullDeck ? HYAKUNIN_VERSION : deck?.version, roomCapacity);
  // The full deck lists every poem a room may draw; a room's board holds a subset of it.
  const ids = fullDeck ? HYAKUNIN_POEM_IDS : deck?.ids ?? LOCAL_POEM_IDS;
  const [invite, setInvite] = useState(initialInvite);
  const [settings, setSettings] = useState<BattleSettings>(() => {
    // An invitation link opens straight on the friend side.
    const saved = loadBattleSettings();
    return initialInvite ? { ...saved, opponent: 'friend' } : saved;
  });
  const setupRoot = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [cpuPlaying, setCpuPlaying] = useState(false);
  // Seats beside the player: one to three friends, CPUs in the seats left (2026-12-21 利用者指示).
  const [cpuSeats, setCpuSeats] = useState<SeatKind[]>(() => [0, 1, 2].map((i) => i < settings.cpuCount ? 'cpu' : 'empty'));
  const [roomSeats, setRoomSeats] = useState<SeatKind[]>(() => [0, 1, 2].map((i) =>
    i < settings.roomFriends ? 'friend' : i < settings.roomFriends + settings.roomCpus ? 'cpu' : 'empty'));
  // The host may put off the offer to fill empty seats until someone else comes or leaves.
  const [fillDeferred, setFillDeferred] = useState(-1);
  // The friend side opens on two choices; an invitation link opens straight on joining.
  const [shelf, setShelf] = useState<'records' | 'banzuke' | null>(null);
  const [friendMode, setFriendMode] = useState<'create' | 'join' | 'match' | null>(initialInvite ? 'join' : null);
  // Past CPU games and practice, for the suggested step and for characters that know the player's cards.
  const [history, setHistory] = useState<BattleHistory>({ battle: [], practice: [] });
  const [historyKey, setHistoryKey] = useState(0);
  useEffect(() => {
    let live = true;
    void readRecords().then(({ battle, practice, room }) => { if (live) setHistory({ battle, practice, room }); }, () => undefined);
    return () => { live = false; };
  }, [historyKey]);
  const recommendation = useMemo(() => recommendLevel(history.battle, history.practice), [history]);
  const [deckState, setDeckState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [pendingTap, setPendingTap] = useState('');
  const tapRef = useRef('');
  const acknowledged = useRef('');
  const cards = useMemo(() => new Map(makeCards(poems).map((card) => [card.poem.poemId, card])), [poems]);
  // One array for the CPU game, so a re-render here (a saved record, say) does not deal a new board.
  // The range applies to the full deck; the small preview decks are always played whole.
  const chosen = useMemo(() => fullDeck ? rangeNumbers(settings) : [], [fullDeck, settings.scope, settings.rangeFrom, settings.rangeTo, settings.theme]);
  const cpuCards = useMemo(() => {
    const all = ids.map((id: string) => cards.get(id)!);
    return fullDeck ? all.filter((card) => chosen.includes(card.poem.cardNo)) : all;
  }, [ids, cards, fullDeck, chosen]);
  const tooFew = fullDeck && chosen.length < MIN_CARDS;
  const rangePicker = (boardSize: number) => fullDeck && <RangePicker value={settings} boardSize={boardSize}
    onChange={(value) => setSettings((current) => { const next = { ...current, ...value }; saveBattleSettings(next); return next; })} />;

  useEffect(() => {
    let active = true;
    async function prepare() {
      const selected = ids.map((id: string) => cards.get(id));
      if (selected.some((card) => !card)) throw new Error('Missing preview card');
      const available = selected.filter((card) => card !== undefined);
      if (!deck) {
        const rows = available.map(({ poem }) => [poem.poemId, poem.reading.modern.ku, poem.reading.historical.ku]);
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows)));
        const hash = Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, '0')).join('');
        if (hash !== (fullDeck ? HYAKUNIN_READING_HASH : LOCAL_READING_HASH)) throw new Error('Preview readings changed');
      }
      await prepareCardSet(available, false);
    }
    void prepare().then(() => { if (active) setDeckState('ready'); }, () => { if (active) setDeckState('failed'); });
    return () => { active = false; };
  }, [cards, deck, ids, fullDeck]);

  const view = battle.snapshot;
  const phase = view?.payload.phase;
  const capacity = view?.payload.capacity ?? roomCapacity;
  const bots = view?.payload.bots ?? [];
  const botAt = (seat: number) => bots.find((bot) => bot.seat === seat);
  // A person shows the name their device was given, or a seat letter without one; a CPU seat shows its character.
  const name = (seat: number) => {
    const bot = botAt(seat);
    if (bot) return characterById.get(bot.id)?.n ?? 'CPU';
    const given = view?.payload.names;
    const own = playerName(given?.[seat]);
    // Two people with one name are told apart by their seat letters.
    return !own ? names[seat - 1] : Object.values(given!).filter((code) => code === given![seat]).length > 1 ? `${own}（${names[seat - 1]}）` : own;
  };
  // The player's own cat comes from this device; others send a number, and older apps send none.
  const cat = (seat: number) => seat === battle.seat?.seat ? myCat() : botAt(seat) ? cpuCats(bots.map(({ id }) => id), myCat())[bots.indexOf(botAt(seat)!)]
    : view?.payload.cats?.[seat] ?? catFor(view?.payload.names?.[seat] ?? names[seat - 1]);
  const round = view ? roundKey(view) : '';
  // The clues can be seen once a game, for the card being read; the choice stays on this screen.
  const [clueUsed, setClueUsed] = useState({ match: '', round: '' });
  const connected = battle.status === 'live';
  const seat = battle.seat?.seat;
  const me = view?.payload.players.find((player) => player.seat === seat);
  const random = !!battle.seat?.random;
  const ready = connected && battle.clock !== null && deckState === 'ready';
  const boardSize = view?.payload.slots.length ?? 0;
  const validBoard = !!view && (fullDeck ? boardSize >= 1 && boardSize <= HYAKUNIN_DECK_SIZE : boardSize === ids.length) &&
    new Set(view.payload.slots.map(({ id }) => id)).size === boardSize &&
    view.payload.slots.every(({ id }) => ids.includes(id) && cards.has(id));
  useEffect(() => {
    if (!connected) acknowledged.current = '';
    if (view && phase === 'COUNTDOWN' && ready && validBoard && acknowledged.current !== round) {
      if (battle.send('ROUND_ACK', {}, view)) acknowledged.current = round;
    }
  }, [round, phase, ready, validBoard, connected]);
  useEffect(() => {
    if (round !== tapRef.current) setPendingTap('');
  }, [round]);
  // Fetch the room's card images once the board is known, so both screens show them before play.
  const boardKey = view?.payload.slots.map(({ id }) => id).join(',') ?? '';
  useEffect(() => {
    if (!imageCardsEnabled || !validBoard || !boardKey) return;
    void prepareCardSet(boardKey.split(',').map((id) => cards.get(id)!), true).catch(() => { /* Text faces remain. */ });
  }, [boardKey, validBoard, cards]);

  // Everyone starts on the ranking, so the screens before a match say so.
  const [ranked, setRanked] = useState(() => fullDeck && !!banzukeToken());
  const rankedNote = '勝敗と称号は、猫と名前と一緒に今週のランキングに載ります。';

  function configure<K extends keyof BattleSettings>(key: K, value: BattleSettings[K]) {
    setSettings((current) => { const next = { ...current, [key]: value }; saveBattleSettings(next); return next; });
  }

  // This week's random matches, kept on this device. The service judges the banzuke by the same rules.
  const readCount = view?.payload.slots.filter(({ owner, missed }) => owner !== null || missed).length ?? 0;
  const underway = random && !!phase && ['COUNTDOWN', 'ROUND_OPEN', 'ROUND_REVIEW', 'PAUSED'].includes(phase) && readCount >= MIN_CARDS_READ;
  function forfeit() {
    if (underway) addBout(view!.matchId, 'L');
  }

  function leave(ids?: string[]) {
    forfeit();
    battle.leave();
    if (ids && onPractice) onPractice(ids);
    else onBack?.();
  }

  function tap(poemId: string) {
    if (!view || !canTap || tapRef.current === round) return;
    if (battle.send('TAP', { poemId }, view)) {
      tapRef.current = round;
      setPendingTap(round);
    }
  }

  const promptId = view?.payload.prompt;
  const prompt = promptId ? cards.get(deck?.cardIdForPrompt(promptId) ?? promptId) : undefined;
  const canTap = phase === 'ROUND_OPEN' && validBoard && connected && !!prompt && !me?.attempted && pendingTap !== round;
  const review = phase === 'RESULTS' && validBoard && view ?
    view.payload.slots.filter(({ owner }) => owner !== seat).map(({ id }) => id) : [];
  // 終わった対戦で自分が取った札を残す（2026-12-22 利用者指示）。席に入り直しても、ID が同じなので二重に数えない。
  const finished = phase === 'RESULTS' && validBoard && !!view && !!seat ? view.matchId : '';
  const [savedId, setSavedId] = useState('');
  useEffect(() => {
    setSavedId('');
    if (!finished || !view || !seat) return;
    const id = 'room-' + finished.replace(/[^a-zA-Z0-9-]/g, '-') + '-' + seat;
    const taken = view.payload.slots.filter(({ owner }) => owner === seat).map(({ id }) => cards.get(id)!.poem.poemId);
    const scores = view.payload.players.map(({ score }) => score);
    const best = Math.max(...scores);
    const mine = view.payload.players.find((player) => player.seat === seat)?.score ?? 0;
    const result = mine < best ? 'lose' : scores.filter((score) => score === best).length > 1 ? 'draw' : 'win';
    void writeRecord('battle', { id, date: new Date().toISOString(), kind: 'room',
      people: capacity - bots.length, cpus: bots.length, total: boardSize, cards: taken, result })
      .then(() => { setSavedId(id); setHistoryKey((n) => n + 1); }, () => { /* The result still shows. */ });
  }, [finished]);
  // When the connection dropped, so a refused rejoin can say whether the seat timed out.
  const [stars, setStars] = useState<Bout[]>([]);
  useEffect(() => {
    if (!random || !view || !seat || !validBoard) return;
    if (phase === 'RESULTS') {
      const best = Math.max(...view.payload.players.map(({ score }) => score));
      addBout(view.matchId, me!.score < best ? 'L' : view.payload.players.every(({ score }) => score === best) ? 'D' : 'W');
    } else if (phase === 'CLOSED' && readCount >= MIN_CARDS_READ && view.payload.connectedSeats.length === 1 && view.payload.connectedSeats[0] === seat) addBout(view.matchId, 'W');
    else return;
    setStars(weekBouts());
  }, [random, phase, view?.matchId]);
  const offlineAt = useRef<number | null>(null);
  if (battle.status === 'offline') offlineAt.current ??= performance.now();
  else if (battle.status === 'live' || battle.status === 'idle') offlineAt.current = null;
  const seatLost = battle.error === 'RECONNECT_REQUIRED' || battle.error === 'ROOM_EXPIRED';
  useEffect(() => { if (seatLost) forfeit(); }, [seatLost]);
  const socketNotice = battle.status === 'connecting' ? '部屋につないでいます' :
    battle.status === 'offline' && phase !== 'CLOSED' && !seatLost ? '接続が切れました。同じ席に戻るか、練習へ進めます。' : '';
  const errorText = random || (!battle.seat && friendMode === 'match') ? { ...errors, ...matchErrors } : fullDeck ? { ...errors, ...passphraseErrors } : errors;
  const displayedError = !battle.error ? '' :
    battle.error === 'RECONNECT_REQUIRED' && !random && offlineAt.current !== null && performance.now() - offlineAt.current >= SEAT_HOLD_MS ? lateRejoin :
    errorText[battle.error] ?? '対戦サービスにつながりません。';
  const invitation = battle.host ? location.origin + location.pathname + '#karuta-invite=' + battle.host.invitation : '';
  const enter = connected && validBoard && (phase === 'LOBBY' || phase === 'PAUSED');

  const sampleCards = useMemo(() => ids.slice(0, 4).map((id: string) => cards.get(id)).filter((card): card is NonNullable<typeof card> => !!card), [ids, cards]);
  // The room settles the angles, so every screen shows the same board.
  const layout = view?.payload.layout;
  const angleOf = (id: string) => layout?.angles[id] ?? 0;
  const inRoom = !!battle.seat;
  // The own office on the ranking's button. Only someone who played this week has one, so nobody else asks for it.
  const [ownRank, setOwnRank] = useState(() => knownRank());
  const atSetup = !inRoom && !cpuPlaying;
  useEffect(() => {
    if (!fullDeck || !ranked || !atSetup) return;
    setOwnRank(knownRank());
    if (!rankIsDue()) return;
    let live = true;
    readBanzuke(endpoint).then(() => { if (live) setOwnRank(knownRank()); }, () => { /* What was read before stays. */ });
    return () => { live = false; };
  }, [endpoint, fullDeck, ranked, atSetup]);
  // In a random match the cards stay hidden until the opponent sits down, so nobody memorizes longer.
  const alone = random && (view?.payload.players.length ?? 0) < 2;
  const searching = alone && phase === 'LOBBY' && connected;
  const searchedAt = useRef(-Infinity);
  const [offerCpu, setOfferCpu] = useState(false);
  const [offerRound, setOfferRound] = useState(0);
  useEffect(() => {
    setOfferCpu(false);
    if (!searching) return;
    const timer = setTimeout(() => setOfferCpu(true), MATCH_OFFER_MS);
    return () => clearTimeout(timer);
  }, [searching, offerRound]);
  function search() {
    battle.restart();
    searchedAt.current = performance.now();
    void battle.match(banzukeToken());
  }
  function keepSearching() {
    // A room that has waited long is no longer offered to newcomers, so start a new search.
    if (performance.now() - searchedAt.current > MATCH_FRESH_MS) search();
    else setOfferRound((n) => n + 1);
  }
  // A failed clock check must not leave a stranger waiting for a button press.
  useEffect(() => {
    if (!random || !connected || battle.clock !== null || battle.clockChecking) return;
    const timer = setTimeout(battle.syncClock, 1500);
    return () => clearTimeout(timer);
  }, [random, connected, battle.clock, battle.clockChecking]);
  // Strangers cannot urge each other on: once both are here, a shared limit ends the memorizing.
  const memorizing = random && ready && validBoard && phase === 'LOBBY' && view?.payload.connectedSeats.length === 2;
  const [memorizeUntil, setMemorizeUntil] = useState<number | null>(null);
  const readyRef = useRef(false);
  readyRef.current = !!me?.ready;
  useEffect(() => {
    if (!memorizing) { setMemorizeUntil(null); return; }
    setMemorizeUntil(performance.now() + MATCH_MEMORIZE_MS);
    const timer = setTimeout(() => { if (!readyRef.current) battle.send('READY'); }, MATCH_MEMORIZE_MS);
    return () => clearTimeout(timer);
  }, [memorizing]);
  // Deal the cards once when a board first appears on this screen, as practice does.
  useLayoutEffect(() => {
    if (boardKey && validBoard && phase === 'LOBBY' && !alone) return animateDeal(boardRef.current, performance.now() + 1000);
  }, [boardKey, validBoard, alone]);
  useRouteArrival(setupRoot, !inRoom && !cpuPlaying ? 'setup' : null, 'forward', ':scope > *');
  const orientationChoice = <Choices label="札の向き" value={settings.orientation} values={options.orientation} illustrated format={(value) => <>
    <CardSample cards={sampleCards} images={imageCardsEnabled} angles={sampleAngles[value]} />
    <span class="karuta-choice-caption">{orientationLabels[value]}</span>
  </>} onChange={(value) => configure('orientation', value)} />;
  const roomOrientationChoice = <Choices label="札の向き" value={settings.roomOrientation} values={roomOrientations} illustrated format={(value) => <>
    <CardSample cards={sampleCards} images={imageCardsEnabled} angles={value === 'random' ? randomSampleAngles : sampleAngles[value]} />
    <span class="karuta-choice-caption">{roomOrientationLabels[value]}</span>
  </>} onChange={(value) => configure('roomOrientation', value)} />;
  // The matches this room has finished, the one on screen included. A room with one match has nothing to compare yet.
  const top = Math.max(0, ...view?.payload.players.map(({ score }) => score) ?? []);
  const series = random || !view?.payload.series ? [] : [...view.payload.series, view.payload.players.filter(({ score }) => score === top).map((player) => player.seat)];
  const mine = (owner: number | null) => owner !== null && owner === seat;
  const takenRef = useRef<string[]>([]);
  takenRef.current = takenOrder(takenRef.current, view?.payload.slots.filter(({ owner }) => owner !== null).map(({ id }) => id) ?? []);
  const takenIds = takenRef.current;
  const opponentSeat = capacity === 2 && seat ? (seat === 1 ? 2 : 1) : null;
  const opponent = opponentSeat && (botAt(opponentSeat) || playerName(view?.payload.names?.[opponentSeat])) ? name(opponentSeat) : '相手';
  // The person in the lowest seat leads the room; the server checks the same before filling seats.
  const people = view?.payload.players.filter((player) => !botAt(player.seat)) ?? [];
  const seated = view?.payload.players.length ?? 0;
  const missingSeats = capacity - seated;
  const peopleReady = people.every((player) => player.ready);
  const fillOffer = !random && phase === 'LOBBY' && !!me?.ready && people[0]?.seat === seat && missingSeats > 0;
  function fillWithCpus() {
    // CPUs already in the room set the strength; otherwise the host's chosen strength.
    const level = bots[0]?.level ?? settings.roomLevel;
    battle.send('FILL_CPUS', { cpus: pickRoomCpus(missingSeats, level as BattleSettings['roomLevel'],
      [...bots.map(({ id }) => id), ...recentCharacters(history.battle)]) });
  }
  const decided = phase === 'ROUND_REVIEW' && prompt ? view?.payload.slots.find(({ id }) => id === prompt.poem.poemId) : undefined;

  return <main class="karuta-screen karuta-invite">
    <NavigationHeaderV03 title="かるた対戦" onBack={onBack && (() => leave())} />
    {deckState === 'loading' && <p class="karuta-battle-note" role="status"><Phrases>札を準備しています</Phrases></p>}
    {(deckState === 'failed' || (view && !validBoard)) && <p role="alert"><Phrases>教材を確認できません。通常の練習へ進んでください。</Phrases></p>}
    {socketNotice && <p class="karuta-battle-note" role="status">{socketNotice}</p>}
    {displayedError && <p class="karuta-battle-alert" role="alert">{displayedError}</p>}
    {!inRoom && deckState === 'ready' && cpuPlaying && <CpuBattle settings={settings} history={history}
      onSaved={() => setHistoryKey((n) => n + 1)} onFinished={fullDeck ? (result, level) => void addCpuBout(endpoint, result, level) : undefined}
      cards={cpuCards} onSetup={() => setCpuPlaying(false)}
      onPractice={onPractice && ((practice) => leave(practice))} />}
    {!inRoom && !cpuPlaying && <section class="karuta-setup karuta-battle-setup" ref={setupRoot}>
      <div class="karuta-quick">
        <MyProfile shown={settings.opponent === 'friend'} />
        <div>
        <div class="karuta-shelf">
          <button id="karuta-records-trigger" type="button" aria-expanded={shelf === 'records'} aria-controls="karuta-records"
            onClick={() => setShelf((open) => open === 'records' ? null : 'records')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.5H4c0 3 1 4.8 3.4 5M17 5.5h3c0 3-1 4.8-3.4 5M12 14v3.5M8.5 20h7M10 17.5h4V20h-4z" /></svg>
            <b>戦績</b><small><Phrases>{recordLine(history.battle, history.room)}</Phrases></small></button>
          {fullDeck && <button id="karuta-banzuke-trigger" type="button" aria-expanded={shelf === 'banzuke'} aria-controls="karuta-banzuke"
            onClick={() => setShelf((open) => open === 'banzuke' ? null : 'banzuke')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20v-6h5v6M9 20V9h6v11M15 20v-8h5v8M3 20h18M12 3l.9 1.7 1.9.3-1.4 1.3.3 1.9-1.7-.9-1.7.9.3-1.9L9.2 5l1.9-.3z" /></svg>
            <b><Phrases>ランキング</Phrases></b><small><Phrases>{ranked ? ownRank ?? '参加中' : '今週の顔ぶれ'}</Phrases></small></button>}
        </div>
        <MotionDisclosure open={shelf === 'records'} id="karuta-records" triggerId="karuta-records-trigger" lazy unmountOnClose>
          <section class="karuta-battle-step" aria-label="戦績"><BattleRecords battles={history.battle} rooms={history.room} /></section>
        </MotionDisclosure>
        {fullDeck && <MotionDisclosure open={shelf === 'banzuke'} id="karuta-banzuke" triggerId="karuta-banzuke-trigger" lazy unmountOnClose>
          <section class="karuta-battle-step" aria-label="ランキング"><Banzuke endpoint={endpoint} loadTitles={loadTitles} onJoined={() => { setRanked(!!banzukeToken()); setOwnRank(knownRank()); }} onRead={() => setOwnRank(knownRank())} onMatch={() => { setShelf(null); configure('opponent', 'friend'); setFriendMode('match'); }} /></section>
        </MotionDisclosure>}
        </div>
        <Choices label="だれと対戦しますか" value={settings.opponent} values={['cpu', 'friend'] as const} oneLine
          format={(value) => value === 'cpu' ? 'CPU と対戦' : '人間と対戦'} onChange={(value) => configure('opponent', value)} />
        {settings.opponent === 'cpu' ? <div class="karuta-battle-panel" key="cpu">
          <SeatPicker seats={cpuSeats} kinds={['cpu', 'empty']} valid={(seats) => seatCounts(seats).cpus > 0}
            onChange={(seats) => { setCpuSeats(seats); configure('cpuCount', seatCounts(seats).cpus); }} />
          <section class="karuta-level-panel" aria-labelledby="karuta-cpu-title">
            <div class="karuta-level-category"><h2 id="karuta-cpu-title">CPU の強さ</h2></div>
            <LevelSlider level={settings.level} recommended={recommendation.basis === 'none' ? undefined : recommendation.level}
              onChange={(value) => configure('level', value)} />
            <p class="karuta-level-note karuta-level-note--center" key={settings.level}><Phrases>{cpuWaits[settings.level]?.note ?? cpuLevels[settings.level].note}</Phrases></p>
            <p class="karuta-cpu-recommend">
              {recommendation.basis === 'none' ? <Phrases>対戦や練習をすると、おすすめの強さが出ます。</Phrases>
                : <Phrases>おすすめは<b>Lv{recommendation.level}</b>です（{recommendation.basis === 'battle' ? '最近の対戦から' : '練習の記録から'}）。</Phrases>}
              {recommendation.basis !== 'none' && recommendation.level !== settings.level &&
                <button type="button" class="karuta-cpu-recommend-use" onClick={() => configure('level', recommendation.level)}><Phrases>おすすめにする</Phrases></button>}
            </p>
            <Choices label="乱入" value={settings.intrusions ? 'on' : 'off'} values={['on', 'off'] as const} oneLine
              format={(value) => value === 'on' ? '乱入あり' : '乱入なし'} onChange={(value) => configure('intrusions', value === 'on')} />
          </section>
          <div class="karuta-setting-panel">
            {rangePicker(settings.count)}
            <Choices label="札の枚数" value={settings.count} values={countChoices} illustrated format={(n) => <>
              <CardSample cards={sampleCards} images={imageCardsEnabled} angles={Array.from({ length: n / 5 }, () => 0)} stack />
              <span class="karuta-choice-caption">{n}枚</span>
            </>} onChange={(value) => configure('count', value)} />
            {orientationChoice}
            <Choices label="札を覚える時間" value={settings.memorize} values={memorizeChoices} oneLine
              format={(n) => n ? `${n}秒` : 'なし'} onChange={(value) => configure('memorize', value)} />
            <SpeedSlider speed={settings.speed} onChange={(value) => configure('speed', value)} />
          </div>
          <button class="primary" type="button" disabled={deckState !== 'ready' || tooFew} onClick={() => setCpuPlaying(true)}><Phrases>CPU と対戦する</Phrases></button>
          <p class="karuta-level-note"><Phrases>{ranked ? rankedNote : 'CPU との対戦は、この端末の中だけで進みます。'}</Phrases></p>
        </div> : <div class="karuta-battle-panel" key="friend">
          <div>
          <div class="karuta-battle-modes">
            <button id="karuta-room-create-trigger" type="button" class="karuta-battle-mode" aria-expanded={friendMode === 'create'} aria-controls="karuta-room-create"
              onClick={() => setFriendMode((mode) => mode === 'create' ? null : 'create')}><b><Phrases>部屋を作る</Phrases></b><small><Phrases>合言葉を相手に伝えます</Phrases></small></button>
            <button id="karuta-room-join-trigger" type="button" class="karuta-battle-mode" aria-expanded={friendMode === 'join'} aria-controls="karuta-room-join"
              onClick={() => setFriendMode((mode) => mode === 'join' ? null : 'join')}><b><Phrases>部屋に入る</Phrases></b><small><Phrases>相手の合言葉を入れます</Phrases></small></button>
            {fullDeck && <button id="karuta-room-match-trigger" type="button" class="karuta-battle-mode karuta-battle-mode--wide" aria-expanded={friendMode === 'match'} aria-controls="karuta-room-match"
              onClick={() => setFriendMode((mode) => mode === 'match' ? null : 'match')}><b><Phrases>相手を探す</Phrases></b><small><Phrases>知らない人と1対1で対戦します</Phrases></small></button>}
          </div>
          <MotionDisclosure open={friendMode === 'create'} id="karuta-room-create" triggerId="karuta-room-create-trigger" lazy>
          <section class="karuta-battle-step" aria-label="部屋を作る">
            <SeatPicker seats={roomSeats} kinds={['friend', 'cpu', 'empty']}
              valid={(seats) => seatCounts(seats).friends >= 1}
              note="友だちは1〜3人まで呼べます。友だちがそろわなかった席には、始めるときに CPU を入れられます。"
              onChange={(seats) => {
                setRoomSeats(seats);
                const { friends, cpus } = seatCounts(seats);
                setSettings((current) => { const next = { ...current, roomFriends: friends, roomCpus: cpus }; saveBattleSettings(next); return next; });
              }} />
            {rangePicker(HYAKUNIN_DECK_SIZE)}
            {roomOrientationChoice}
            {settings.roomCpus > 0 && <section class="karuta-level-panel" aria-labelledby="karuta-room-cpu-title">
              <div class="karuta-level-category"><h2 id="karuta-room-cpu-title">CPU の強さ</h2></div>
              <LevelSlider level={settings.roomLevel} onChange={(value) => configure('roomLevel', value)} />
              <p class="karuta-level-note karuta-level-note--center" key={settings.roomLevel}>{(fullDeck && cpuWaits[settings.roomLevel]?.note) || cpuLevels[settings.roomLevel].note}</p>
            </section>}
            <button class="primary" type="button" disabled={battle.busy || deckState !== 'ready' || tooFew}
              onClick={() => battle.create(settings.roomOrientation,
                pickRoomCpus(settings.roomCpus, settings.roomLevel, recentCharacters(history.battle), fullDeck ? settings : undefined), settings.roomFriends + 1,
                fullDeck && chosen.length < 100 ? encodePool(chosen) : undefined)}><Phrases>部屋を作る</Phrases></button>
            <p class="karuta-level-note"><Phrases>札が並んだら、全員が「準備できました」を押すまで札を覚えられます。{settings.roomCpus > 0 && 'CPU は、部屋を作った人が選んだ強さで札を取りに来ます。'}</Phrases></p>
          </section>
          </MotionDisclosure>
          <MotionDisclosure open={friendMode === 'join'} id="karuta-room-join" triggerId="karuta-room-join-trigger" lazy>
          <section class="karuta-battle-step" aria-label="部屋に入る">
            <form class="karuta-battle-join" onSubmit={(event) => {
              event.preventDefault();
              const text = invite.trim();
              let token = '';
              try { token = new URL(text).hash.match(/^#karuta-invite=([0-9a-f]{64})$/)?.[1] ?? ''; } catch { /* A code or token can be entered directly. */ }
              const digits = text.normalize('NFKC').replace(/[\s-]/g, '');
              void battle.join(token || (/^\d{6}$/.test(digits) ? digits : text));
            }}>
              {fullDeck ? <label><Phrases>合言葉（6桁の数字）</Phrases>
                <input class="karuta-battle-code" value={invite} maxLength={240} autoComplete="off" inputMode="numeric" enterKeyHint="go" placeholder="123 456"
                  onInput={(event) => setInvite(event.currentTarget.value)} />
              </label> : <label>招待リンクまたは6桁の番号
                <input value={invite} maxLength={240} autoComplete="off" onInput={(event) => setInvite(event.currentTarget.value)} />
              </label>}
              <button type="submit" disabled={battle.busy || deckState !== 'ready' || !invite.trim()}><Phrases>参加する</Phrases></button>
            </form>
          </section>
          </MotionDisclosure>
          {fullDeck && <MotionDisclosure open={friendMode === 'match'} id="karuta-room-match" triggerId="karuta-room-match-trigger" lazy>
          <section class="karuta-battle-step" aria-label="相手を探す">
            <button class="primary" type="button" disabled={battle.busy || deckState !== 'ready'} onClick={search}><Phrases>相手を探し始める</Phrases></button>
            <p class="karuta-level-note"><Phrases>百首から選ばれた20枚で対戦します。相手が見つからないときは、CPU と対戦できます。{ranked && rankedNote}</Phrases></p>
          </section>
          </MotionDisclosure>}
          </div>
        </div>}
        {onPractice && <button class="karuta-settings-toggle" type="button" onClick={() => leave([])}><Phrases>通常の練習へ</Phrases></button>}
      </div>
    </section>}
    {random && (phase === 'CLOSED' || seatLost) && <div class="karuta-battle-resume">
      {phase === 'CLOSED' && alone && <p role="status"><Phrases>相手が見つからないまま、待ち時間が終わりました。</Phrases></p>}
      <button class="primary" type="button" disabled={battle.busy} onClick={search}><Phrases>もう一度相手を探す</Phrases></button>
      <button type="button" onClick={battle.restart}><Phrases>対戦の設定に戻る</Phrases></button>
    </div>}
    {searching && <section class="karuta-fill" aria-label="相手探し">
      <p role="status"><Phrases>{offerCpu ? 'まだ相手が見つかりません。CPU と対戦しますか？' : '相手を探しています'}</Phrases></p>
      <p class="karuta-fill__note"><Phrases>相手が来ると、札が並びます。</Phrases></p>
      <div class="karuta-fill__actions">
        {offerCpu && <button class="primary" type="button" disabled={tooFew} onClick={() => { battle.restart(); setCpuPlaying(true); }}><Phrases>CPU と対戦する</Phrases></button>}
        {offerCpu && <button type="button" onClick={keepSearching}><Phrases>もう少し待つ</Phrases></button>}
        <button type="button" onClick={battle.restart}><Phrases>探すのをやめる</Phrases></button>
      </div>
    </section>}
    {inRoom && !connected && !(random && seatLost) && phase !== 'CLOSED' && battle.status !== 'connecting' &&
      <div class="karuta-battle-resume">
        {seatLost ? <button class="primary" type="button" onClick={battle.restart}><Phrases>新しく部屋を作る</Phrases></button>
          : <button class="primary" type="button" disabled={battle.busy || deckState !== 'ready'} onClick={battle.resume}><Phrases>同じ席に戻る</Phrases></button>}
      </div>}
    {battle.host && phase === 'LOBBY' && (fullDeck ? <section aria-label="合言葉" class="karuta-invite__passphrase">
      <p class="karuta-battle-code-label">合言葉</p>
      <strong class="karuta-battle-code-display">{battle.host.code.slice(0, 3)} {battle.host.code.slice(3)}</strong>
      <ol class="karuta-invite__steps">
        <li><Phrases>相手にこの数字を伝えます。</Phrases></li>
        <li><Phrases>相手は「かるた対戦」で「人間と対戦」の「部屋に入る」を選びます。</Phrases></li>
        <li><Phrases>相手は合言葉を入れて「参加する」を押します。</Phrases></li>
      </ol>
      <p><Phrases>合言葉は15分間使えます。</Phrases></p>
    </section> : <section aria-label="招待">
      <p>部屋番号 <strong>{battle.host.code}</strong></p>
      <label>招待リンク <input type="text" value={invitation} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
    </section>)}
    {!fullDeck && seat === 1 && phase === 'LOBBY' && connected && <section aria-label="参加申請">
      <button type="button" disabled={battle.busy} onClick={battle.reviewRequests}><Phrases>参加申請を確認する</Phrases></button>
      <ul>{battle.pending.map(({ id }, index) => <li key={id}>申請 {index + 1}{' '}
        <button type="button" disabled={battle.busy} onClick={() => battle.approve(id)}><Phrases>承認する</Phrases></button>
      </li>)}</ul>
      {battle.pending.length === 0 && <p><Phrases>表示できる申請はありません。</Phrases></p>}
    </section>}
    {view && validBoard && phase !== 'RESULTS' && !alone && <section class="karuta-game karuta-battle-game" aria-label="対戦の盤面">
      {opponentSeat ? <BattleScore
        left={{ name: 'あなた', cat: cat(seat!), score: me?.score ?? 0, status: playerStatus(seat!) }}
        right={{ name: opponent, cat: cat(opponentSeat), score: view.payload.players.find((item) => item.seat === opponentSeat)?.score ?? 0, status: playerStatus(opponentSeat) }} />
        : <ul class="karuta-invite__players" aria-label="参加者と取得枚数">{names.slice(0, capacity).map((key, i) => {
          const player = view.payload.players.find((item) => item.seat === i + 1);
          // One line a player: name, then a status badge and the count in fixed columns, so rows line up.
          return <li key={key} data-me={i + 1 === seat || undefined} data-cpu={botAt(i + 1) ? 'true' : undefined}>
            <ProfileCat cat={cat(i + 1)} />
            <strong class="karuta-player-name"><NameText>{name(i + 1)}</NameText>{i + 1 === seat ? '（あなた）' : ''}</strong>
            <span class="karuta-player-status">{playerStatus(i + 1)}</span>
            <span class="karuta-player-score">{player?.score ?? 0}<small>枚</small></span>
          </li>;
        })}</ul>}
      {fillOffer && (fillDeferred === seated ? <p class="karuta-fill-reopen"><button type="button" onClick={() => setFillDeferred(-1)}><Phrases>CPU を入れて始める</Phrases></button></p>
        : <section class="karuta-fill" aria-label="空いた席">
          <p>友だちがまだ{missingSeats}人来ていません。CPU を入れて始めますか？</p>
          {!peopleReady && <p class="karuta-fill__note"><Phrases>来ている人が全員「準備できました」を押すと選べます。</Phrases></p>}
          <div class="karuta-fill__actions">
            <button class="primary" type="button" disabled={!peopleReady} onClick={fillWithCpus}><Phrases>CPU を入れて始める</Phrases></button>
            <button type="button" onClick={() => setFillDeferred(seated)}><Phrases>もう少し待つ</Phrases></button>
          </div>
        </section>)}
      <div class="karuta-progress">
        <span role="status">{phaseText[view.payload.phase]}
          {phase === 'COUNTDOWN' && view.payload.startAt !== null && battle.clock !== null &&
            <Countdown starts={view.payload.startAt} offset={battle.clock} />}
        </span>
        <span>{layout && <>札の向き {orientationLabels[layout.orientation]}・</>}残り {view.payload.slots.filter(({ owner, missed }) => owner === null && !missed).length}枚</span>
      </div>
      <div class="karuta-play">
        <div class="karuta-reader">
          <div class="karuta-reading karuta-reading-layout" role="group" aria-label="読み札" key={round}
            data-full-poem={fullDeck || undefined} data-memorizing={enter || undefined} data-feedback={phase === 'ROUND_REVIEW' || undefined}
            style={{ '--karuta-character-fade': `${readingMotionMs(READING_UNIT_MS)}ms` }}>
            <div class="karuta-reader-verse" data-part="upper">
              {prompt && <RoomReading key={round} lines={prompt.lines} startAt={view.payload.startAt} offset={battle.clock} open={phase === 'ROUND_OPEN'} />}
            </div>
            {fullDeck && <div class="karuta-reader-verse" data-part="lower">
              {prompt && <RoomReading key={round} lines={prompt.lowerLines} startAt={view.payload.startAt} offset={battle.clock} open={phase === 'ROUND_OPEN'}
                after={prompt.lines.flat().length * READING_UNIT_MS + LOWER_PAUSE_MS} />}
            </div>}
            {enter && <div class="karuta-memorize-inline karuta-room-ready">
              <p class="karuta-memorize-label"><Phrases>暗記時間</Phrases></p>
              {battle.clockChecking ? <p class="karuta-memorize-guide" role="status"><Phrases>相手と同じ時刻に歌を出すため、通信にかかる時間を測っています。数秒お待ちください。</Phrases></p>
                : battle.clock === null ? <>
                  <p class="karuta-memorize-guide"><Phrases>通信にかかる時間を測れませんでした。「時計を合わせ直す」を押してください。</Phrases></p>
                  <button class="primary karuta-begin" type="button" onClick={battle.syncClock}><Phrases>時計を合わせ直す</Phrases></button>
                </> : <>
                  <p class="karuta-memorize-guide"><Phrases>{me?.ready ? '全員がそろうと始まります' : '札の位置を覚えたら「準備できました」を押します'}</Phrases></p>
                  {memorizeUntil !== null && !me?.ready && <p class="karuta-memorize-guide">あと<SecondsLeft until={memorizeUntil} /><Phrases>秒で始まります</Phrases></p>}
                  <button class="primary karuta-begin" type="button" disabled={!ready || !!me?.ready ||
                    (phase === 'PAUSED' && view.payload.connectedSeats.length !== capacity)}
                    onClick={() => battle.send('READY')}>{me?.ready ? opponentSeat ? '相手を待っています' : 'ほかの人を待っています' : '準備できました'}</button>
                </>}
            </div>}
          </div>
          <div class="karuta-message" role="status">
            {pendingTap === round && phase === 'ROUND_OPEN' && !me?.attempted && '取得を判定しています。'}
            {me?.attempted && phase === 'ROUND_OPEN' && '次の問題をお待ちください。'}
            {decided && (mine(decided.owner) ? <FeedbackMark kind="correct" label="取りました" />
              : decided.owner !== null ? (opponentSeat ? opponent + 'が取りました。' : name(decided.owner) + ' が取りました。') : 'だれも取りませんでした。')}
          </div>
          {(phase !== 'LOBBY' || (enter && !alone)) && <ClueCat cat={cat(seat!)} used={clueUsed.match === view.matchId} open={phase === 'ROUND_OPEN' || phase === 'LOBBY'}
            memorizing={phase === 'LOBBY'} onUse={() => setClueUsed({ match: view.matchId, round: phase === 'LOBBY' ? MEMORIZING_ROUND : round })} />}
        </div>
        <div class="karuta-board" ref={boardRef} data-hy-motion-deal="stack" data-turned={layout && layout.orientation !== 'upright' ? 'true' : undefined} aria-label="取り札">
          {view.payload.slots.map(({ id, owner, missed }, slot) => {
            const card = cards.get(id)!;
            const taken = owner !== null || missed;
            const state = mine(owner) ? 'taken' : taken ? 'answer' : undefined;
            const label = owner === null ? '未取得' : mine(owner) ? 'あなたが取得' : opponentSeat ? opponent + 'が取得' : name(owner) + ' が取得';
            return <div class="karuta-slot" data-outcome={state} key={id} style={{ '--delay': `${slot * 40}ms` }}>
              {taken ? <span class="karuta-battle-taken" data-poem-id={id} data-mine={mine(owner) || undefined}><span class="sr-only">{label}</span></span>
                : <button type="button" class="karuta-card" data-poem-id={id} aria-disabled={!canTap} style={{ '--angle': `${angleOf(id)}deg` }}
                  aria-label={card.fudaLines.join('')} onClick={() => tap(id)}>
                  <span class="karuta-card-face">
                    {imageCardsEnabled ? <img class="karuta-card-image" src={cardImage(card)} alt="" draggable={false} />
                      : <span class="karuta-card-lines" aria-hidden="true">{card.fudaLines.map((line, i) => <span key={i}>{line}</span>)}</span>}
                  </span>
                  {((clueUsed.round === round && phase === 'ROUND_OPEN') || (clueUsed.match === view.matchId && clueUsed.round === MEMORIZING_ROUND && phase === 'LOBBY')) && <CardClue text={card.prefix} />}
                </button>}
            </div>;
          })}
        </div>
      </div>
      {phase !== 'LOBBY' && <TakenPile rows={(opponentSeat ? [seat!, opponentSeat] : names.slice(0, capacity).map((_, i) => i + 1)).map((who) => ({
        key: String(who), mine: mine(who),
        label: mine(who) ? 'あなたが取った札' : opponentSeat ? opponent + 'が取った札' : name(who) + ' が取った札',
        cards: takenIds.filter((id) => view.payload.slots.find((slot) => slot.id === id)?.owner === who).map((id) => cards.get(id)!),
      }))} />}
      <div class="karuta-actions karuta-game-actions">
        {!enter && connected && battle.clockChecking && <span class="karuta-battle-note" role="status">通信にかかる時間を測っています</span>}
        {!enter && connected && battle.clock === null && !battle.clockChecking &&
          <button class="primary" type="button" onClick={battle.syncClock}><Phrases>時計を合わせ直す</Phrases></button>}
        {onPractice && <button type="button" onClick={() => leave([])}><Phrases>対戦をやめる</Phrases></button>}
      </div>
    </section>}
    {view && validBoard && phase === 'RESULTS' && <BattleResult badge={capacity === 2 ? '1対1' : capacity + '人'} savedId={savedId}
      players={[...view.payload.players].sort((a, b) => Number(mine(b.seat)) - Number(mine(a.seat))).map((player) => ({ key: String(player.seat), me: mine(player.seat),
        name: mine(player.seat) ? 'あなた' : opponentSeat ? opponent : name(player.seat), cat: cat(player.seat), score: player.score, stars: series.map((won) => !won.includes(player.seat) ? 'lose' as const : won.length > 1 ? 'draw' as const : 'win' as const),
        badge: botAt(player.seat) && `Lv${botAt(player.seat)!.level}` }))}
      taken={takenIds.filter((id) => mine(view.payload.slots.find((slot) => slot.id === id)?.owner ?? null)).map((id) => cards.get(id)!)}>
        {random && <WeekStars bouts={stars} />}
        {random && <button type="button" disabled={battle.busy} onClick={search}><Phrases>別の相手を探す</Phrases></button>}
        {!random && view.payload.rematchReadySeats && <button class="primary" type="button" disabled={!ready || view.payload.connectedSeats.length !== capacity ||
          view.payload.rematchReadySeats.includes(seat ?? 0)}
          onClick={() => battle.send('REMATCH_READY', {}, view)}>{view.payload.rematchReadySeats.includes(seat ?? 0) ? '相手を待っています' : '再戦する'}</button>}
        {onPractice && <button type="button" disabled={!review.length} onClick={() => leave(review)}><Phrases>取れなかった札を復習する</Phrases></button>}
        {onPractice && <button type="button" onClick={() => leave([])}><Phrases>通常の練習へ</Phrases></button>}
    </BattleResult>}
  </main>;

  function playerStatus(target: number) {
    if (!view) return '';
    const player = view.payload.players.find((item) => item.seat === target);
    const bot = botAt(target);
    if (bot) return `CPU・Lv${bot.level}`;
    const live = view.payload.connectedSeats.includes(target);
    if (!live) return player ? '切断中' : '空席';
    if (view.payload.rematchReadySeats?.includes(target)) return '再戦を希望';
    return phase === 'LOBBY' || phase === 'PAUSED' ? player?.ready ? '準備完了' : '暗記中' : '接続中';
  }
}
