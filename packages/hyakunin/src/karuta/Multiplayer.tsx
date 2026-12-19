import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NavigationHeaderV03 } from '../ui/components/NavigationV03.tsx';
import type { Poem } from '../data/schema.ts';
import { LOCAL_POEM_IDS, LOCAL_READING_HASH } from '../../../../services/karuta-battle/hyakunin-local.mjs';
import { HYAKUNIN_DECK_SIZE, HYAKUNIN_POEM_IDS, HYAKUNIN_READING_HASH, HYAKUNIN_VERSION } from '../../../../services/karuta-battle/hyakunin-deck.mjs';
import { makeCards } from './engine.ts';
import { imageCardsEnabled, imageSource, prepareCardSet } from './cards.ts';
import { CardFace } from './CardReview.tsx';
import { CpuBattle, cpuLevels, type CpuLevel } from './CpuBattle.tsx';
import { ReadingLines } from './ReadingLines.tsx';
import { roundKey, useBattle, type Snapshot } from './multiplayer-transport.ts';
import './karuta.css';
import './multiplayer.css';

const names = ['A', 'B', 'C', 'D'];
const name = (seat: number) => names[seat - 1];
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
const errors: Record<string, string> = {
  BAD_INVITE: '招待リンクか6桁の番号を入力してください。',
  PENDING_APPROVAL: 'ホストの承認を待っています。承認されたら、もう一度「参加する」を押してください。',
  VERSION_MISMATCH: 'この部屋と教材が一致しません。対戦を始められません。',
  ROOM_NOT_FOUND_OR_INVALID_INVITE: 'この招待では参加できません。',
  ROOM_FULL: 'この部屋は満員です。',
  RECONNECT_REQUIRED: 'この席に戻れませんでした。',
  RATE_LIMIT: '少し待ってから、もう一度お試しください。',
  CLOCK_UNSTABLE: '通信が安定してから、時計を合わせ直してください。',
  REMATCH_LIMIT: 'この部屋では2試合までです。',
  NOT_ENOUGH_TIME: 'この部屋には再戦に必要な時間が残っていません。',
  NOT_READY: '全員が戻るまでお待ちください。',
  STALE_ROUND: 'この問題の取得は締め切りました。',
};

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

export function Multiplayer({ endpoint, poems, initialInvite, onBack, onPractice, deck, fullDeck = false, roomCapacity = 4 }: {
  endpoint: string; poems: Poem[]; initialInvite: string; onBack?: () => void; onPractice?: (ids: string[]) => void; roomCapacity?: 2 | 4; fullDeck?: boolean; deck?: { ids: readonly string[]; version: string; cardIdForPrompt: (prompt: string) => string };
}) {
  const battle = useBattle(endpoint, fullDeck ? HYAKUNIN_VERSION : deck?.version, roomCapacity);
  // The full deck lists every poem a room may draw; a room's board holds a subset of it.
  const ids = fullDeck ? HYAKUNIN_POEM_IDS : deck?.ids ?? LOCAL_POEM_IDS;
  const [invite, setInvite] = useState(initialInvite);
  const [cpuLevel, setCpuLevel] = useState<CpuLevel>('normal');
  const [cpuPlaying, setCpuPlaying] = useState(false);
  const [deckState, setDeckState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [pendingTap, setPendingTap] = useState('');
  const tapRef = useRef('');
  const acknowledged = useRef('');
  const cards = useMemo(() => new Map(makeCards(poems).map((card) => [card.poem.poemId, card])), [poems]);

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
  const round = view ? roundKey(view) : '';
  const connected = battle.status === 'live';
  const seat = battle.seat?.seat;
  const me = view?.payload.players.find((player) => player.seat === seat);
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

  function leave(ids?: string[]) {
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
  const top = view ? Math.max(...view.payload.players.map(({ score }) => score), 0) : 0;
  const leaders = view?.payload.players.filter(({ score }) => score === top) ?? [];
  const socketNotice = battle.status === 'connecting' ? '部屋につないでいます' :
    battle.status === 'offline' && phase !== 'CLOSED' ? '接続が切れました。同じ席に戻るか、練習へ進めます。' : '';
  const errorText = fullDeck ? { ...errors, ...passphraseErrors } : errors;
  const displayedError = battle.error ? errorText[battle.error] ?? '対戦サービスにつながりません。' : '';
  const invitation = battle.host ? location.origin + location.pathname + '#karuta-invite=' + battle.host.invitation : '';
  const enter = connected && validBoard && (phase === 'LOBBY' || phase === 'PAUSED');

  return <main class="karuta-screen karuta-invite">
    <NavigationHeaderV03 title="招待対戦" onBack={onBack && (() => leave())} />
    {deckState === 'loading' && <p role="status">札を準備しています</p>}
    {(deckState === 'failed' || (view && !validBoard)) && <p role="alert">教材を確認できません。通常の練習へ進んでください。</p>}
    {socketNotice && <p role="status">{socketNotice}</p>}
    {displayedError && <p role="alert">{displayedError}</p>}
    {!battle.seat && deckState === 'ready' && cpuPlaying && <CpuBattle level={cpuLevel}
      cards={ids.map((id: string) => cards.get(id)!)} onExit={() => setCpuPlaying(false)}
      onPractice={onPractice && ((practice) => leave(practice))} />}
    {!battle.seat && !cpuPlaying && <section aria-label="CPU と対戦" class="karuta-invite__cpu">
      <h2>CPU と対戦</h2>
      <fieldset><legend>強さ</legend>
        {(Object.keys(cpuLevels) as CpuLevel[]).map((level) => <label key={level}>
          <input type="radio" name="cpu-level" value={level} checked={cpuLevel === level} onChange={() => setCpuLevel(level)} />
          {cpuLevels[level].label}
        </label>)}
      </fieldset>
      <button type="button" disabled={deckState !== 'ready'} onClick={() => setCpuPlaying(true)}>CPU と対戦する</button>
    </section>}
    {!battle.seat && !cpuPlaying && <section aria-label="部屋の作成と参加">
      <h2>人と対戦</h2>
      <button type="button" disabled={battle.busy || deckState !== 'ready'} onClick={battle.create}>{roomCapacity === 2 ? '1対1の部屋を作る' : '4人の部屋を作る'}</button>
      <form onSubmit={(event) => {
        event.preventDefault();
        const text = invite.trim();
        let token = '';
        try { token = new URL(text).hash.match(/^#karuta-invite=([0-9a-f]{64})$/)?.[1] ?? ''; } catch { /* A code or token can be entered directly. */ }
        const digits = text.normalize('NFKC').replace(/[\s-]/g, '');
        void battle.join(token || (/^\d{6}$/.test(digits) ? digits : text));
      }}>
        {fullDeck ? <label>合言葉（6桁の数字）
          <input value={invite} maxLength={240} autoComplete="off" inputMode="numeric" enterKeyHint="go"
            onInput={(event) => setInvite(event.currentTarget.value)} />
        </label> : <label>招待リンクまたは6桁の番号
          <input value={invite} maxLength={240} autoComplete="off" onInput={(event) => setInvite(event.currentTarget.value)} />
        </label>}
        <button type="submit" disabled={battle.busy || deckState !== 'ready' || !invite.trim()}>参加する</button>
      </form>
    </section>}
    {battle.seat && !connected && phase !== 'CLOSED' && battle.status !== 'connecting' &&
      <button type="button" disabled={battle.busy || deckState !== 'ready'} onClick={battle.resume}>同じ席に戻る</button>}
    {battle.host && phase === 'LOBBY' && (fullDeck ? <section aria-label="合言葉" class="karuta-invite__passphrase">
      <p>合言葉 <strong>{battle.host.code.slice(0, 3)} {battle.host.code.slice(3)}</strong></p>
      <p>相手にこの数字を伝えてください。相手は「招待対戦」を開いて合言葉を入れ、「参加する」を押します。合言葉は15分間使えます。</p>
    </section> : <section aria-label="招待">
      <p>部屋番号 <strong>{battle.host.code}</strong></p>
      <label>招待リンク <input type="text" value={invitation} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
    </section>)}
    {!fullDeck && seat === 1 && phase === 'LOBBY' && connected && <section aria-label="参加申請">
      <button type="button" disabled={battle.busy} onClick={battle.reviewRequests}>参加申請を確認する</button>
      <ul>{battle.pending.map(({ id }, index) => <li key={id}>申請 {index + 1}{' '}
        <button type="button" disabled={battle.busy} onClick={() => battle.approve(id)}>承認する</button>
      </li>)}</ul>
      {battle.pending.length === 0 && <p>表示できる申請はありません。</p>}
    </section>}
    {view && validBoard && <section aria-label="対戦の盤面">
      <p role="status">{phaseText[view.payload.phase]}
        {phase === 'COUNTDOWN' && view.payload.startAt !== null && battle.clock !== null &&
          <Countdown starts={view.payload.startAt} offset={battle.clock} />}
      </p>
      <p>あなたは {seat ? name(seat) : '—'} です。</p>
      <ul class="karuta-invite__players" aria-label="参加者と取得枚数">{names.slice(0, capacity).map((label, i) => {
        const player = view.payload.players.find((item) => item.seat === i + 1);
        const live = view.payload.connectedSeats.includes(i + 1);
        const consent = view.payload.rematchReadySeats?.includes(i + 1);
        return <li key={label}><strong>{label}</strong> {player?.score ?? 0} 枚<br />
          {live ? consent ? '再戦を希望' : player?.ready ? '準備完了' : '接続中' : player ? '切断中' : '空席'}
        </li>;
      })}</ul>
      <div class="karuta-invite__actions">
        {connected && battle.clockChecking && <span role="status">時計を合わせています</span>}
        {connected && battle.clock === null && !battle.clockChecking &&
          <button type="button" onClick={battle.syncClock}>時計を合わせ直す</button>}
        {enter && <button type="button" disabled={!ready || !!me?.ready ||
          (phase === 'PAUSED' && view.payload.connectedSeats.length !== capacity)}
          onClick={() => battle.send('READY')}>準備できました</button>}
      </div>
      <div class="karuta-invite__reading">
        {prompt && <div class="karuta-reading karuta-reading-layout" role="group" aria-label="読み札">
          <div class="karuta-reader-verse"><ReadingLines lines={prompt.lines} shown={prompt.reading.length} showAnswer /></div>
        </div>}
      </div>
      {pendingTap === round && phase === 'ROUND_OPEN' && !me?.attempted && <p role="status">取得を判定しています</p>}
      {me?.attempted && phase === 'ROUND_OPEN' && <p>次の問題をお待ちください。</p>}
      <div class="karuta-invite__board">{view.payload.slots.map(({ id, owner, missed }) => {
        const card = cards.get(id)!;
        const taken = owner !== null || missed;
        return <button class="karuta-invite__card" data-poem-id={id} type="button" key={id} aria-disabled={!canTap || taken}
          onClick={() => { if (!taken) tap(id); }}
          aria-label={taken ? owner === null ? '未取得' : name(owner) + ' が取得' : card.fudaLines.join('')}>
          {taken ? owner === null ? '未取得' : name(owner) + ' が取得' : <CardFace card={card} images={imageCardsEnabled} />}
        </button>;
      })}</div>
      {phase === 'RESULTS' && <section aria-label="対戦結果と次の操作">
        <h2>対戦結果</h2>
        <p>{leaders.length === 1 ? name(leaders[0].seat) + ' の勝ち' : '引き分け'}</p>
        <div class="karuta-invite__actions">
          {view.payload.rematchReadySeats && <button type="button" disabled={!ready || view.payload.connectedSeats.length !== capacity ||
            view.payload.rematchReadySeats.includes(seat ?? 0)}
            onClick={() => battle.send('REMATCH_READY', {}, view)}>再戦する</button>}
          {onPractice && <button type="button" disabled={!review.length} onClick={() => leave(review)}>取れなかった札を復習する</button>}
        </div>
      </section>}
    </section>}
    {onPractice && <p><button type="button" onClick={() => leave([])}>通常の練習へ</button></p>}
    {imageCardsEnabled && view && validBoard && <p class="karuta-invite__credit">札画像の出典 <a href={imageSource} target="_blank" rel="noreferrer">百人一首工房（2020年版）</a></p>}
  </main>;
}
