import { captureRecallV03, type restoreRecallV03 } from './resume-adapters-v03.ts';
import type { ResumeStartGateV03, ResumeInterruptV03, RegisterInterruptV03 } from '../ui/components/resume-start-gate-v03.ts';
import { MenuIcon } from '../ui/components/MenuIcon.tsx';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { MotionDetails } from '../ui/motion/MotionDetails.tsx';
import { createLocalId } from '../domain/local-id.ts';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useRouteArrival, type RouteDirection } from '../ui/motion/route-arrival.ts';
import type { Card } from './engine.ts';
import { writeRecord, type RecallRecord } from './records.ts';
import { Choices, RangeFields, SettingToggle, fullRange, type NumberRange } from './controls.tsx';
import { KimarijiGuide, StudyFuda, TomofudaGuide } from './CardReview.tsx';
import { imageCardsEnabled } from './cards.ts';
import { PoemDetailContent } from './FriendPoemDialog.tsx';
import { RecallStudyPanelV02, StudyPreviewListV02 } from './StudyPresentationV02.tsx';
import { KimarijiPoemDialog } from './KimarijiPoemDialog.tsx';
import { capturePagePosition, type PagePosition } from '../ui/motion/page-position.ts';
import type { ComponentChildren } from 'preact';
import { HomeRangePickerV02 } from '../ui/components/HomeRangePickerV02.tsx';
import { normalizeRange } from '../domain/range.ts';

/** トップの入口ごとの画面（2026-12-04 利用者指示）。free=自由練習、list=決まり字の一覧、flow=札流し（100首を通しでランダム）。 */
export type KimarijiView = 'free' | 'list' | 'flow';

type Direction = RecallRecord['direction'];
type Rating = RecallRecord['rating'];

export type KimarijiSelection = {
  length: number; first: string; byNumber: boolean; numbers: NumberRange; onlySelected: boolean;
  direction: Direction; showFree: boolean; showList: boolean;
};

type ListOrder = 'number' | 'kana' | 'length';
const LIST_ORDERS: ReadonlyArray<[ListOrder, string]> = [['number', '番号'], ['kana', 'あいうえお'], ['length', '字数']];
/** 一覧の並びだけを変える。絞り込みは上の「字数」「最初の音」をそのまま使う。 */
function sortCards(list: readonly Card[], order: ListOrder): Card[] {
  const byNo = (a: Card, b: Card) => a.poem.cardNo - b.poem.cardNo;
  const kana = (a: Card, b: Card) => a.prefix.localeCompare(b.prefix, 'ja') || byNo(a, b);
  return [...list].sort(order === 'number' ? byNo : order === 'kana' ? kana : (a, b) => a.length - b.length || kana(a, b));
}

export function Kimariji({ startGate, restored, interrupt, registerInterrupt, cards, selected, onPractice, missionLaunch, remembered, onRemember, onRecallState, routeMotion = null, returnPosition, view, initialRange, onDone }: {
  view?: KimarijiView; initialRange?: NumberRange; onDone?: () => void;
  startGate?: ResumeStartGateV03; restored?: ReturnType<typeof restoreRecallV03>; interrupt?: ResumeInterruptV03; registerInterrupt?: RegisterInterruptV03;
  routeMotion?: RouteDirection | null;
  returnPosition?: PagePosition | null;
  cards: Card[]; selected: string[]; onPractice: (cards: Card[]) => void; missionLaunch?: ComponentChildren;
  remembered?: KimarijiSelection; onRemember?: (value: KimarijiSelection) => void; onRecallState?: (active: boolean) => void;
}) {
  const [length, setLength] = useState(remembered?.length ?? 0);
  const [first, setFirst] = useState(remembered?.first ?? '');
  // 自由練習と一覧は、上の範囲のバーでいつも歌番号を絞る。トップで決めた範囲から始める。
  const [byNumber, setByNumber] = useState(remembered?.byNumber ?? (view === 'free' || view === 'list'));
  const [numbers, setNumbers] = useState(remembered?.numbers ?? initialRange ?? fullRange);
  const numberRange = byNumber ? normalizeRange(numbers.from, numbers.to) : fullRange;
  const [onlySelected, setOnlySelected] = useState(remembered?.onlySelected ?? (selected.length > 0));
  const [compare, setCompare] = useState<Card | null>(null);
  const compareOrigin = useRef<HTMLButtonElement>(null);
  const menuPosition = useRef<PagePosition>();
  const [direction, setDirection] = useState<Direction>(remembered?.direction ?? 'prefix');
  const [batchSize, setBatchSize] = useState(5);
  const [previewFirst, setPreviewFirst] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [batch, setBatch] = useState({ cards: [] as Card[], end: 0 });
  const recallHeading = useRef<HTMLHeadingElement>(null);
  const [deck, setDeck] = useState<Card[]>([]);
  const [finished, setFinished] = useState(false);
  const routeRoot = useRef<HTMLElement>(null);
  useRouteArrival(routeRoot, deck.length || finished ? null : 'menu', routeMotion, ':scope > *', 'menu', menuPosition.current ?? returnPosition);
  const [position, setPosition] = useState(0);
  const [originalCount, setOriginalCount] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const writing = useRef(false);
  const [rating, setRating] = useState<RecallRecord | null>(null);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(0);
  const [showFree, setShowFree] = useState(remembered?.showFree ?? (!missionLaunch || selected.length > 0));
  const [interruptError, setInterruptError] = useState(false);
  const restoredOnce = useRef(false);
  const [showList, setShowList] = useState(remembered?.showList ?? (!missionLaunch || selected.length > 0));
  // Remember only transient menu/filter choices while navigating inside Karuta.
  // Never resume an unfinished question or write these choices into learning records.
  useLayoutEffect(() => {
    onRemember?.({ length, first, byNumber, numbers, onlySelected, direction, showFree, showList });
  }, [length, first, byNumber, numbers, onlySelected, direction, showFree, showList, onRemember]);
  const groups = [...new Set(cards.map(card => card.reading[0]))].sort((a, b) => a.localeCompare(b, 'ja'));
  const [listOrder, setListOrder] = useState<ListOrder>('number');
  const matching = cards.filter(card => (!length || card.length === length) && (!first || card.reading[0] === first) &&
    (!onlySelected || selected.includes(card.poem.poemId)) &&
    card.poem.cardNo >= numberRange.from && card.poem.cardNo <= numberRange.to);

  useLayoutEffect(() => {
    if (deck.length || finished) recallHeading.current?.focus({ preventScroll: true });
  }, [deck.length > 0, previewing, finished]);

  useLayoutEffect(() => {
    if (!restored || restoredOnce.current) return;
    restoredOnce.current = true;
    setBatch(restored.batch); setDeck(restored.deck); setOriginalCount(restored.originalCount);
    setPosition(restored.position); setBatchSize(restored.batchSize); setDirection(restored.direction);
    setPreviewFirst(restored.previewFirst); setPreviewing(restored.previewing); setSaved(restored.saved);
    setRevealed(false); setFinished(false); onRecallState?.(true);
  }, [restored]);
  function requestExit() {
    if (!interrupt) { if (!writing.current) { setRating(null); leave(); } return; }
    if (writing.current || rating) { setInterruptError(true); return; }
    if (!deck.length) { leave(); return; }
    const guard = () => { if (writing.current || rating) throw new Error('Save the current rating first.'); };
    setInterruptError(false);
    interrupt({ canResume: true, endGuard: guard, capture: () => {
      guard(); return captureRecallV03({ pool: batch.cards, deck, end: batch.end, originalCount, position,
        batchSize, direction, previewFirst, previewing, writing: writing.current, hasUnsavedRating: !!rating });
    }, lossNote: '未評価の回答は保存せず、同じ札から再開します。' });
  }
  useLayoutEffect(() => {
    if (!registerInterrupt) return;
    registerInterrupt(deck.length || finished ? requestExit : undefined);
    return () => registerInterrupt(undefined);
  });
  function start(pool: Card[], offset: number, size = batchSize) {
    const cards = pool.slice(offset, size ? offset + size : undefined);
    if (!cards.length) return;
    const apply = () => {
    if (!offset) menuPosition.current = capturePagePosition();
    onRecallState?.(true);
    setBatch({ cards: pool, end: offset + cards.length });
    setDeck(cards);
    setOriginalCount(cards.length);
    setPosition(0);
    setRevealed(false);
    setPreviewing(previewFirst);
    setSaved(0);
    setFinished(false);
    };
    if (!offset && startGate) void startGate(async () => apply).catch(() => {}); else apply();
  }

  function leave() {
    setDeck([]);
    setPreviewing(false);
    setFinished(false);
    onRecallState?.(false);
    if (view === 'flow') onDone?.();
  }
  // 札流しは開いたらすぐ始める。範囲は使わず、100首を通しでランダムに出す。再開のときは復元に任せる。
  const flowStarted = useRef(false);
  useLayoutEffect(() => {
    if (view !== 'flow' || restored || flowStarted.current) return;
    flowStarted.current = true;
    const pool = [...cards];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    // 札流しは「下の句 → 決まり字」（2026-12-04 利用者訂正）。
    setDirection('shimo'); setBatchSize(0); setPreviewFirst(false);
    start(pool, 0, 0);
  }, [view]);

  function record(next: Rating) {
    if (writing.current) return;
    writing.current = true;
    const entry = rating ?? { id: createLocalId(), poemId: deck[position].poem.poemId, direction, rating: next, date: new Date().toISOString() };
    setRating(entry);
    setError(false);
    void writeRecord('recall', entry).then(() => {
      setRating(null);
      setRevealed(false);
      setSaved(total => total + 1);
      const repeat = entry.rating === 'again' && position < originalCount;
      if (repeat) setDeck(previous => [...previous, deck[position]]);
      if (!repeat && position + 1 >= deck.length) {
        setFinished(true);
        setDeck([]);
      } else setPosition(position + 1);
    }, () => setError(true)).finally(() => { writing.current = false; });
  }

  if (previewing && deck.length) return <section class="karuta-recall friend-study-preview">
    <h2 ref={recallHeading} tabIndex={-1}>これから練習する{originalCount}首</h2>
    <StudyPreviewListV02 entries={deck.map(card => ({
      id: card.poem.poemId, number: card.poem.cardNo, prefix: card.prefix,
      lower: card.poem.ku.slice(3).join('　'),
      detail: <PoemDetailContent selected={card} face={<StudyFuda card={card} images={imageCardsEnabled} />} comparisonExamples={[]} />,
    }))} />
    <div class="friend-actions">
      <button class="primary" type="button" onClick={() => setPreviewing(false)}>練習を始める</button>
      {!interrupt && <button type="button" onClick={leave}>戻る</button>}
      {interruptError && <p role="alert">先に自己評価を保存してください。</p>}
    </div>
  </section>;

  if (deck.length) {
    const card = deck[position];
    const firstPass = position < originalCount;
    return <>{interruptError && <p role="alert">先に自己評価を保存してください。</p>}<RecallStudyPanelV02 sharedHeader={Boolean(interrupt)} title={view === 'flow' ? '札流し' : undefined} dial={view === 'flow'} direction={direction} prefix={card.prefix}
      face={<StudyFuda card={card} images={imageCardsEnabled} />}
      revealed={revealed} position={firstPass ? position + 1 : position - originalCount + 1}
      count={firstPass ? originalCount : deck.length - originalCount}
      repeating={!firstPass} canRepeat={firstPass}
      state={rating ? error ? 'error' : 'saving' : 'idle'} savedCount={saved}
      headingRef={recallHeading} onReveal={() => setRevealed(true)} onRate={record}
      onRetry={() => { if (rating) record(rating.rating); }}
      onExit={requestExit} /></>;
  }

  if (finished) return <section class="karuta-recall">
    <h2 ref={recallHeading} tabIndex={-1}>練習完了</h2>
    <p role="status">{saved}回の自己評価を記録しました。</p>
    <div class="friend-actions">
      {batch.end < batch.cards.length && <button class="primary" type="button" onClick={() => start(batch.cards, batch.end)}>次の組へ</button>}
      <button type="button" onClick={leave}>練習を終える</button>
    </div>
  </section>;

  const freeContent = <>
    <div class="karuta-fields">
      <Choices label="出題方向" value={direction} values={['prefix', 'shimo']} oneLine format={value =>
        value === 'prefix' ? '決まり字 → 下の句' : <span class="kimariji-direction">下の句 → 決まり字<small>（札流し）</small></span>} onChange={setDirection} />
      <Choices label="決まり字の長さ" value={length} values={[0, 1, 2, 3, 4, 5, 6]} oneLine
        format={n => n ? `${n}字` : '全部'} onChange={setLength} />
      <MotionDetails class="karuta-options" summary={<>最初の音{first ? `（${first}）` : ''}</>}>
          <Choices label="最初の音で絞る" value={first} values={['', ...groups]} compact
            format={value => value || 'すべて'} onChange={setFirst} />
      </MotionDetails>
      {(!view || selected.length > 0) && <div class="karuta-setting-panel">
        {!view && <SettingToggle checked={byNumber} onChange={setByNumber}>歌番号で絞る</SettingToggle>}
        {!view && byNumber && <RangeFields value={numbers} onChange={setNumbers} />}
        {selected.length > 0 && <SettingToggle checked={onlySelected} onChange={setOnlySelected}>復習する歌だけを表示</SettingToggle>}
      </div>}
      <Choices label="1組の首数" value={batchSize} values={[5, 10, 20, 0]} oneLine
        format={size => size ? `${size}首` : '全部'} onChange={setBatchSize} />
      <SettingToggle checked={previewFirst} onChange={setPreviewFirst}>予習する</SettingToggle>
    </div>
    <div class="friend-actions">
      <button class="primary" type="button" disabled={!matching.length} onClick={() => start(matching, 0)}>暗記する</button>
      <button type="button" disabled={!matching.length} onClick={() => onPractice(matching)}>札を取る</button>
    </div></>;
  const listContent = <>
    <div class="kimariji-sort" role="group" aria-label="並び順">
      {LIST_ORDERS.map(([value, label]) => <button key={value} type="button" aria-pressed={listOrder === value} onClick={() => setListOrder(value)}>{label}</button>)}
    </div>
    <ul class="karuta-list kimariji-poem-list">
      {sortCards(matching, listOrder).map(card => <li key={card.poem.poemId}>
        <button type="button" class="kimariji-poem-row" aria-haspopup="dialog" aria-label={card.poem.cardNo + '番の歌・友札を確認する'}
          onClick={event => { compareOrigin.current = event.currentTarget; setCompare(card); }}>
          <strong>{card.prefix}</strong><small>{card.poem.cardNo}番</small><span>{card.poem.ku.slice(3).join('　')}</span><span aria-hidden="true">›</span>
        </button>
      </li>)}
    </ul></>;
  const rangeBar = <HomeRangePickerV02 from={numbers.from} to={numbers.to} onChange={next => setNumbers({ from: next.from, to: next.to })}
    help={<p>ここで選んだ歌番号の範囲で練習・一覧を出します。トップの出題範囲から始まります。</p>}>{null}</HomeRangePickerV02>;
  if (view === 'flow') return <section class="karuta-kimariji" ref={routeRoot}>
    <p role="status">札流しを始めます。</p>
    <div class="friend-actions"><button class="primary" type="button" onClick={() => { flowStarted.current = false; setDirection('shimo'); const pool = [...cards].sort(() => Math.random() - .5); start(pool, 0, 0); }}>札流しを始める</button>
      <button type="button" onClick={() => onDone?.()}>戻る</button></div>
  </section>;
  if (view === 'free' || view === 'list') return <section class="karuta-kimariji kimariji-view" data-view={view} ref={routeRoot}>
    {rangeBar}
    <p class="kimariji-view-count">条件に合う歌 <strong>{matching.length}</strong>首</p>
    <div class="kimariji-free-content">{view === 'free' ? freeContent : listContent}</div>
    <KimarijiPoemDialog selected={compare} origin={compareOrigin.current} onClose={() => setCompare(null)} onPractice={onPractice} />
    {view === 'list' && <div class="karuta-actions friend-guides">
      <KimarijiGuide cards={cards} images={imageCardsEnabled} />
      <TomofudaGuide cards={cards} images={imageCardsEnabled} />
    </div>}
  </section>;
  return <section class="karuta-kimariji" ref={routeRoot}>
    {missionLaunch}
    <section class="kimariji-free" aria-labelledby="kimariji-free-heading">
      <h2 id="kimariji-free-heading">自由練習</h2>
      <div class="friend-menu-list">
        <button type="button" class="friend-menu-row" id="kimariji-free-trigger" aria-controls="kimariji-free-panel" aria-expanded={showFree} onClick={() => setShowFree(value => !value)}>
          <MenuIcon name="poem" />
          <span class="friend-copy"><strong>暗記練習</strong></span>
          <span class="friend-chevron" aria-hidden="true" data-open={showFree || undefined}>›</span>
        </button>
        <MotionDisclosure open={showFree} id="kimariji-free-panel" triggerId="kimariji-free-trigger" lazy><div class="kimariji-free-content">{freeContent}
    </div></MotionDisclosure>
    <button type="button" class="friend-menu-row" id="kimariji-list-trigger" aria-controls="kimariji-list-panel" aria-expanded={showList} onClick={() => setShowList(value => !value)}>
      <MenuIcon name="kimariji" />
      <span class="friend-copy"><strong>決まり字一覧</strong><small>決まり字と友札を調べる <span class="friend-count">{matching.length}首</span></small></span>
      <span class="friend-chevron" aria-hidden="true" data-open={showList || undefined}>›</span>
    </button>
    <MotionDisclosure open={showList} id="kimariji-list-panel" triggerId="kimariji-list-trigger" lazy><div class="kimariji-free-content">{listContent}
    </div></MotionDisclosure>
    </div>
    </section>
    <KimarijiPoemDialog selected={compare} origin={compareOrigin.current} onClose={() => setCompare(null)} onPractice={onPractice} />
    <div class="karuta-actions friend-guides">
      <KimarijiGuide cards={cards} images={imageCardsEnabled} />
      <TomofudaGuide cards={cards} images={imageCardsEnabled} />
    </div>
  </section>;
}

