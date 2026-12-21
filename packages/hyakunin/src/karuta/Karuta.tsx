import type { PreparedKarutaResumeV03 } from './prepare-resume-v03.ts';
import type { ResumeStartGateV03, ResumeInterruptV03 } from '../ui/components/resume-start-gate-v03.ts';
import { NavigationHeaderV03 } from '../ui/components/NavigationV03.tsx';
import { useMemo, useRef, useState } from 'preact/hooks';
import { PoemEventsContext, PoemMasteryContext, usePoemMasterySnapshot } from './poem-mastery.tsx';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import { capturePagePosition, type PagePosition } from '../ui/motion/page-position.ts';
import type { RouteDirection } from '../ui/motion/route-arrival.ts';
import type { Poem } from '../data/schema.ts';
import { makeCards, type Card } from './engine.ts';
import { Kimariji, type KimarijiView, type KimarijiSelection } from './Kimariji.tsx';
import { Practice } from './Practice.tsx';
import { Tomofuda } from './Tomofuda.tsx';
import { imageCardsEnabled, imageSource } from './cards.ts';
import './karuta.css';

export type KarutaMode = 'practice' | 'kimariji' | 'tomofuda';

export function Karuta({ startGate, interrupt, restored, poems, initialMode, initialView, initialRange, initialPracticeIds, initialStartMission = false, preview, listEvents, onBack, onOpenDataManagement, routeMotion = null }: {
  /** トップの「自由練習」「決まり字の一覧」「札流し」から開いたとき（2026-12-04 利用者指示）。 */
  initialView?: KimarijiView | 'album';
  /** v0.3a: 記録のファイル操作は記録画面「データ管理」の統合バックアップへ寄せる。 */
  onOpenDataManagement?: () => void;
  routeMotion?: RouteDirection | null;
  startGate?: ResumeStartGateV03; interrupt?: ResumeInterruptV03; restored?: PreparedKarutaResumeV03;
  poems: Poem[]; initialMode: KarutaMode; initialPracticeIds?: readonly string[]; initialRange?: { from: number; to: number }; initialStartMission?: boolean; preview: boolean; listEvents?: ApplicationPort['listEvents']; onBack: () => void;
}) {
  const cards = useMemo(() => makeCards(poems), [poems]);
  const mastery = usePoemMasterySnapshot(listEvents);
  const [mode, setMode] = useState(initialMode);
  const [view, setView] = useState<KimarijiView | undefined>(initialView === 'album' ? undefined : initialView);
  const [modeMotion, setModeMotion] = useState<RouteDirection | null>(routeMotion);
  const [review, setReview] = useState<string[]>([]);
  const [scope, setScope] = useState<Card[]>(() => cards.filter(({ poem }) => initialPracticeIds?.includes(poem.poemId)));
  const [initialResume, setInitialResume] = useState(restored);
  const activeExit = useRef<() => void>();
  const [inPractice, setInPractice] = useState(restored?.kind === 'practice');
  const [startMission, setStartMission] = useState(initialStartMission);
  const [inRecall, setInRecall] = useState(restored?.kind === 'recall');
  const remembered = useRef<KimarijiSelection>();
  const [returnPosition, setReturnPosition] = useState<PagePosition | null>(null);
  const trail = useRef<{ mode: KarutaMode; view?: KimarijiView; review: string[]; scope: Card[]; startMission: boolean; selection?: KimarijiSelection; position: PagePosition }[]>([]);
  function navigate(next: KarutaMode) {
    setInitialResume(undefined);
    setModeMotion('forward');
    trail.current.push({ mode, view, review, scope, startMission, selection: remembered.current, position: capturePagePosition() });
    setReturnPosition(null);
    setInPractice(false);
    setInRecall(false);
    setMode(next);
  }
  function goBack() {
    setInitialResume(undefined);
    const previous = trail.current.pop();
    if (!previous) { onBack(); return; }
    setModeMotion('back');
    setReturnPosition(previous.position);
    remembered.current = previous.selection;
    setReview(previous.review);
    setScope(previous.scope);
    setStartMission(previous.startMission);
    setInPractice(false);
    setInRecall(false);
    setMode(previous.mode);
    setView(previous.view);
  }
  function openReview(ids: string[]) {
    navigate('kimariji');
    setView(undefined);
    remembered.current = undefined;
    setReview(ids);
  }
  function openPractice(chosen: Card[]) {
    navigate('practice');
    setScope(chosen);
  }
  return <PoemEventsContext.Provider value={listEvents}><PoemMasteryContext.Provider value={mastery}><main class="karuta-screen">
    {(mode !== 'tomofuda' || !preview) && <NavigationHeaderV03 title={mode === 'tomofuda' ? '決まり字を習得する' : mode === 'practice' ? 'かるた練習'
        : mode === 'kimariji' ? (view === 'flow' ? '札流し' : view === 'list' ? '決まり字の一覧' : preview ? '自由練習' : '決まり字を覚える') : '決まり字を覚える'}
      onBack={inPractice || inRecall ? (interrupt ? () => activeExit.current?.() : undefined) : goBack}
      onInterrupt={interrupt && (inPractice || inRecall) ? () => activeExit.current?.() : undefined} />}
    {mode === 'practice' && <Practice restored={initialResume?.kind === 'practice' ? initialResume : undefined} interrupt={interrupt} registerInterrupt={handler => { activeExit.current = handler; }} startGate={startGate} routeMotion={modeMotion} returnPosition={returnPosition} cards={cards} scope={scope} initialRange={initialRange}
      onReview={openReview} onPracticeState={setInPractice} />}
    {mode === 'practice' && !inPractice && imageCardsEnabled &&
      <footer class="karuta-preview-note karuta-practice-footer">
        {imageCardsEnabled && <p>札画像の出典 <a href={imageSource} target="_blank" rel="noreferrer">百人一首工房（2020年版）</a></p>}
      </footer>}
    {mode === 'kimariji' && <Kimariji restored={initialResume?.kind === 'recall' ? initialResume.recall : undefined} interrupt={interrupt} registerInterrupt={handler => { activeExit.current = handler; }} startGate={startGate} routeMotion={modeMotion} returnPosition={returnPosition} cards={cards} selected={review} onPractice={openPractice}
      remembered={remembered.current} onRemember={value => { remembered.current = value; }} onRecallState={setInRecall}
      key={view ?? 'menu'} view={initialResume?.kind === 'recall' ? undefined : view} initialRange={initialRange} onDone={goBack} />}
    {mode === 'tomofuda' && preview && <Tomofuda restored={initialResume?.kind === 'mission' ? initialResume : undefined} interrupt={interrupt} startGate={startGate} routeMotion={modeMotion} returnPosition={returnPosition} cards={cards} startOnOpen={startMission} startView={initialView === 'album' ? 'album' : undefined} onBack={goBack} onOpenDataManagement={onOpenDataManagement} />}
  </main></PoemMasteryContext.Provider></PoemEventsContext.Provider>;
}
