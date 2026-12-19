import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Card } from './engine.ts';
import { imageCardsEnabled, imageSource, prepareCardSet } from './cards.ts';
import { CardFace } from './CardReview.tsx';
import { ReadingLines } from './ReadingLines.tsx';

// A battle against the computer runs only on this screen; nothing is sent to the battle service.
export type CpuLevel = 'easy' | 'normal' | 'strong' | 'master';
export const cpuLevels: Record<CpuLevel, { label: string; delayMs: number; missRate: number }> = {
  easy: { label: 'やさしい', delayMs: 3000, missRate: 0.25 },
  normal: { label: 'ふつう', delayMs: 1600, missRate: 0.1 },
  strong: { label: 'つよい', delayMs: 800, missRate: 0.04 },
  master: { label: '名人', delayMs: 350, missRate: 0 },
};
export const CPU_DECK_SIZE = 20;
const UNIT_MS = 400;
const AFTER_UPPER_MS = 3000;
const REVIEW_MS = 1500;
const COUNTDOWN_MS = 3000;

type Owner = 'me' | 'cpu' | 'none';
type Phase = 'countdown' | 'reading' | 'review' | 'results';

/** Distinct cards in random order, drawn with crypto randomness. */
export function drawCards(cards: readonly Card[], size = CPU_DECK_SIZE): Card[] {
  const pool = [...cards];
  const random = new Uint32Array(1);
  for (let i = pool.length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    do crypto.getRandomValues(random);
    while (random[0] >= limit);
    const j = random[0] % range;
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(size, pool.length));
}

/** When the computer takes the card, in ms from the start of the reading, or null if it lets it pass. */
export function cpuTakeAt(card: Card, level: CpuLevel, random: () => number = Math.random): number | null {
  const { delayMs, missRate } = cpuLevels[level];
  if (random() < missRate) return null;
  return card.length * UNIT_MS + delayMs * (0.75 + random() * 0.5);
}

export function CpuBattle({ cards, level, onExit, onPractice }: {
  cards: readonly Card[]; level: CpuLevel; onExit: () => void; onPractice?: (ids: string[]) => void;
}) {
  const [game, setGame] = useState(0);
  const board = useMemo(() => drawCards(cards), [cards, game]);
  const order = useMemo(() => drawCards(board, board.length), [board]);
  const [owners, setOwners] = useState<Record<string, Owner>>({});
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('countdown');
  const [shown, setShown] = useState(0);
  const [fault, setFault] = useState(false);
  const [note, setNote] = useState('');
  const [imagesReady, setImagesReady] = useState(!imageCardsEnabled);
  const started = useRef(0);
  // The round whose card is already decided; a tap and the computer can land in the same tick.
  const decided = useRef(-1);
  const current = order[index];
  const units = current ? current.lines.flat().length : 0;

  useEffect(() => {
    decided.current = -1; setOwners({}); setIndex(0); setPhase('countdown'); setShown(0); setFault(false); setNote('');
    if (imageCardsEnabled) {
      setImagesReady(false);
      void prepareCardSet(board, true).catch(() => { /* Text faces remain. */ }).finally(() => setImagesReady(true));
    }
  }, [board]);

  // Countdown, then each round reveals the upper verse one unit at a time.
  useEffect(() => {
    if (phase !== 'countdown' || !imagesReady) return;
    const timer = setTimeout(() => { started.current = performance.now(); setShown(0); setPhase('reading'); }, COUNTDOWN_MS);
    return () => clearTimeout(timer);
  }, [phase, imagesReady, game]);

  useEffect(() => {
    if (phase !== 'reading' || !current) return;
    const takeAt = cpuTakeAt(current, level);
    const tick = setInterval(() => {
      const elapsed = performance.now() - started.current;
      setShown(Math.min(units, Math.floor(elapsed / UNIT_MS) + 1));
      if (takeAt !== null && elapsed >= takeAt) finish('cpu');
      else if (elapsed >= units * UNIT_MS + AFTER_UPPER_MS) finish('none');
    }, 50);
    return () => clearInterval(tick);
  }, [phase, index, current]);

  useEffect(() => {
    if (phase !== 'review') return;
    const timer = setTimeout(() => {
      if (index + 1 >= order.length) { setPhase('results'); return; }
      setIndex(index + 1); setFault(false); setNote(''); setShown(0);
      started.current = performance.now();
      setPhase('reading');
    }, REVIEW_MS);
    return () => clearTimeout(timer);
  }, [phase, index]);

  function finish(owner: Owner) {
    if (!current || decided.current === index) return;
    decided.current = index;
    setOwners((all) => ({ ...all, [current.poem.poemId]: owner }));
    setNote(owner === 'me' ? 'あなたが取りました' : owner === 'cpu' ? 'CPU が取りました' : '時間切れです');
    setPhase('review');
  }

  function tap(card: Card) {
    if (phase !== 'reading' || fault || owners[card.poem.poemId]) return;
    if (card.poem.poemId === current?.poem.poemId) finish('me');
    else { setFault(true); setNote('お手つきです。この札は取れません'); }
  }

  const mine = Object.values(owners).filter((o) => o === 'me').length;
  const theirs = Object.values(owners).filter((o) => o === 'cpu').length;
  const missed = board.filter((card) => owners[card.poem.poemId] !== 'me').map((card) => card.poem.poemId);
  const status = phase === 'countdown' ? (imagesReady ? 'まもなく始まります' : '札を準備しています') :
    phase === 'results' ? '対戦結果' : `${index + 1} / ${order.length} 首目`;

  return <section class="karuta-cpu" aria-label="CPU との対戦">
    <p role="status">{status}</p>
    <p>強さ: {cpuLevels[level].label}</p>
    <ul class="karuta-invite__players" aria-label="取得枚数">
      <li>あなた {mine} 枚</li><li>CPU {theirs} 枚</li>
    </ul>
    <div class="karuta-invite__reading">
      {current && (phase === 'reading' || phase === 'review') && <div class="karuta-reading karuta-reading-layout" role="group" aria-label="読み札">
        <div class="karuta-reader-verse"><ReadingLines lines={current.lines} shown={phase === 'review' ? units : shown} showAnswer={phase === 'review'} /></div>
      </div>}
    </div>
    {note && <p role="status">{note}</p>}
    {phase === 'results' && <section aria-label="対戦結果と次の操作">
      <h2>対戦結果</h2>
      <p>{mine > theirs ? 'あなたの勝ち' : mine < theirs ? 'CPU の勝ち' : '引き分け'}</p>
      <div class="karuta-invite__actions">
        <button type="button" onClick={() => setGame(game + 1)}>もう一度</button>
        {onPractice && <button type="button" disabled={!missed.length} onClick={() => onPractice(missed)}>取れなかった札を復習する</button>}
        <button type="button" onClick={onExit}>強さを選び直す</button>
      </div>
    </section>}
    <div class="karuta-invite__board">{board.map((card) => {
      const owner = owners[card.poem.poemId];
      const label = owner === 'me' ? 'あなたが取得' : owner === 'cpu' ? 'CPU が取得' : owner === 'none' ? '未取得' : '';
      return <button class="karuta-invite__card" data-poem-id={card.poem.poemId} type="button" key={card.poem.poemId}
        aria-disabled={phase !== 'reading' || fault || !!owner} onClick={() => tap(card)}
        aria-label={label || card.fudaLines.join('')}>
        {label || <CardFace card={card} images={imageCardsEnabled} />}
      </button>;
    })}</div>
    {imageCardsEnabled && <p class="karuta-invite__credit">札画像の出典 <a href={imageSource} target="_blank" rel="noreferrer">百人一首工房（2020年版）</a></p>}
  </section>;
}
