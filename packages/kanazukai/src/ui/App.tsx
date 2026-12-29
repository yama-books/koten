import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Event, Session } from '@koten/shared/domain/event';
import { computePoints } from '@koten/shared/domain/points/compute';
import type { Word } from '../data/schema.ts';
import { buildEvent, eventIdFor, KANA_APP_VERSION, localDateOf, QUESTIONS_PER_SESSION } from '../domain/practice.ts';
import { chooseWords, ruleStates, wordStates, type Selection, type WordState } from '../domain/recommend.ts';
import type { RecordStore } from '../storage/records.ts';
import { runSync, savedSyncCode, watchSyncSelectionChange } from '../storage/sync.ts';
import { ReportDialog, type ReportInput } from './components/ReportDialog.tsx';
import { CATEGORIES, Choose } from './screens/Choose.tsx';
import { Home } from './screens/Home.tsx';
import { Practice, type AnswerRecord } from './screens/Practice.tsx';
import { Records } from './screens/Records.tsx';
import { Result, type ResultRow } from './screens/Result.tsx';
import { Words } from './screens/Words.tsx';
import { RULE_ORDER } from './rule-copy.ts';

type Props = Readonly<{ store: RecordStore; words: readonly Word[]; dataVersion: number; search?: string; random?: () => number; today?: () => string }>;
type Run = Readonly<{ sessionId: string; queue: readonly WordState[]; selection: Selection; firstTime: boolean }>;
type Screen = 'home' | 'choose' | 'words' | 'records' | 'practice' | 'result';

const token = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (value) => value.toString(16).padStart(2, '0')).join('');

/** 先生などが配るリンク（?rule=L3、?set=日常語）を読む。知らない値は無視してホームを出す。 */
export function selectionFrom(search: string): Selection | undefined {
  const query = new URLSearchParams(search);
  const rule = RULE_ORDER.find((ruleId) => ruleId === query.get('rule'));
  const category = CATEGORIES.find((name) => name === query.get('set'));
  return rule || category ? { ...(rule ? { rule } : {}), ...(category ? { category } : {}) } : undefined;
}

export function App({ store, words, dataVersion, search = '', random = Math.random, today = () => localDateOf(new Date()) }: Props) {
  const [events, setEvents] = useState<readonly Event[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [screen, setScreen] = useState<Screen>('home');
  const [run, setRun] = useState<Run>();
  const [reporting, setReporting] = useState<Word>();
  /** 保存を待つ間に次の答えが来ても、番号が重ならないようにする。 */
  const latest = useRef<readonly Event[]>([]);
  const screenRef = useRef<Screen>('home');
  const runRef = useRef<Run>();

  async function reload() {
    try { latest.current = await store.listEvents(); setEvents(latest.current); setLoadFailed(false); return latest.current; }
    catch { setLoadFailed(true); return undefined; }
  }
  const invite = new URLSearchParams(search).get('join') ?? undefined;
  /** 接続済みなら、解答だけを同期する。失敗しても練習は止めない。 */
  function syncInBackground(force = false) {
    const code = savedSyncCode();
    if (code) void runSync(store, code, () => { void reload(); }, { force }).catch(() => {});
  }
  useEffect(() => {
    void reload().then((loaded) => {
      const selection = selectionFrom(search);
      if (loaded && invite) {
        show('records');
        // 招待コードをURLに残さない（参加の確認は記録画面で行う）。
        try { const url = new URL(location.href); url.searchParams.delete('join'); url.searchParams.delete('r'); history.replaceState(null, '', url.href); } catch { /* 表示だけの問題なので続ける */ }
      }
      else if (loaded && selection) start(selection);
      syncInBackground();
    });
    // 端末の「戻る」では、アプリを閉じずにホームへ戻す。
    const onPop = () => { leavePractice(); show('home'); };
    window.addEventListener('popstate', onPop);
    // 通信が戻ったら、失敗の間隔を待たずに同期する。
    const onOnline = () => syncInBackground(true);
    window.addEventListener('online', onOnline);
    // 別のタブで同期先が変わったら、誤送信を避けるため同期を止める。
    const unwatchSync = watchSyncSelectionChange(() => {});
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('online', onOnline); unwatchSync(); };
  }, []);
  useEffect(() => {
    if (screen === 'practice') return;
    window.scrollTo?.(0, 0);
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    if (screen !== 'home') heading?.focus({ preventScroll: true });
  }, [screen]);

  const states = useMemo(() => wordStates(words, events ?? [], today()), [words, events]);
  const points = useMemo(() => computePoints(events ?? []), [events]);
  const troubled = states.filter((state) => state.troubled).length;

  function show(next: Screen) { screenRef.current = next; setScreen(next); }
  function go(next: Screen) {
    if (screenRef.current === 'home' && next !== 'home') history.pushState({ koten: 'kana' }, '');
    show(next);
  }
  /** ホームへ戻るときは、積んだ履歴も1つ戻す。 */
  function goHome() {
    if ((history.state as { koten?: string } | null)?.koten === 'kana') history.back();
    else { leavePractice(); show('home'); }
  }

  function start(selection: Selection) {
    const current = wordStates(words, latest.current, today());
    const queue = chooseWords(current, selection, QUESTIONS_PER_SESSION, random);
    if (queue.length === 0) return;
    const next: Run = { sessionId: token(), queue, selection, firstTime: latest.current.length === 0 };
    runRef.current = next;
    setRun(next);
    go('practice');
  }

  function saveRun(completed: boolean) {
    const current = runRef.current;
    if (!current || !latest.current.some(({ sessionId }) => sessionId === current.sessionId)) return;
    const entry: Session['entry'] = current.selection.troubledOnly ? 'review' : current.selection.rule || current.selection.category ? 'learn' : 'quick';
    void store.saveSession({ sessionId: current.sessionId, product: 'kanazukai', from: 0, to: 0, entry, order: 'random', startedOn: today(), completed, questionCount: current.queue.length });
  }
  function leavePractice() { if (screenRef.current === 'practice') saveRun(false); }

  async function answer(record: AnswerRecord): Promise<boolean> {
    const localDate = today();
    const event = buildEvent({ ...record, sessionId: runRef.current!.sessionId, eventId: eventIdFor(localDate, latest.current, token()), localDate, dataVersion });
    latest.current = [...latest.current, event];
    setEvents(latest.current);
    const saved = await store.appendEvent(event);
    if (saved) syncInBackground();
    return saved;
  }

  function saveReport({ word, comment }: ReportInput) {
    const tag = `[${word.id} ${word.historical}／語の版 ${dataVersion}／アプリの版 ${KANA_APP_VERSION}]`;
    return store.saveReport({ reportId: token(), product: 'kanazukai', poemId: word.id, kind: 'other', comment: comment ? `${tag} ${comment}` : tag, createdOn: today(), status: 'local' });
  }

  if (loadFailed) return <main class="page"><h1>記録を読み込めませんでした</h1><p>これまでの記録は消していません。もう一度試してください。</p><button type="button" class="button button--primary" onClick={() => { void reload(); }}>もう一度読み込む</button></main>;
  if (!events) return <main class="page" aria-busy="true"><p class="muted">読み込んでいます。</p></main>;

  const rows: ResultRow[] = !run ? [] : run.queue.map(({ word }) => {
    const answers = events.filter((event) => event.sessionId === run.sessionId && event.itemKey === word.id);
    return { word, score: states.find((state) => state.word.id === word.id)?.score ?? 0, smooth: answers.length === 1 && answers[0]!.outcome === 'correct' && !answers[0]!.hintUsed };
  });

  return <>
    {screen === 'home' && <Home average={states.reduce((sum, { score }) => sum + score, 0) / states.length} points={points.total} seen={states.filter(({ seen }) => seen).length} total={words.length}
      troubled={troubled} confirmed={words.filter(({ status }) => status === '照合済み').length} persistent={store.persistent} onStart={() => start({})} onReview={() => start({ troubledOnly: true })} onGo={go} />}
    {screen === 'choose' && <Choose rules={ruleStates(words, events)} onStart={start} onBack={goHome} />}
    {screen === 'words' && <Words states={states} onReport={setReporting} onBack={goHome} />}
    {screen === 'records' && <Records store={store} today={today()} invite={invite} onChanged={async () => { await reload(); }} onBack={goHome} />}
    {screen === 'practice' && run && <Practice key={run.sessionId} queue={run.queue} firstTime={run.firstTime} onAnswer={answer} onFinish={() => { saveRun(true); show('result'); }} onQuit={goHome} onReport={setReporting} />}
    {screen === 'result' && run && <Result rows={rows} points={points.bySession[run.sessionId] ?? 0} troubled={troubled}
      onAgain={() => start(run.selection.troubledOnly ? {} : run.selection)} onReview={() => start({ troubledOnly: true })} onHome={goHome} />}
    {reporting && <ReportDialog word={reporting} dataVersion={dataVersion} onSave={saveReport} onClose={() => setReporting(undefined)} />}
  </>;
}
