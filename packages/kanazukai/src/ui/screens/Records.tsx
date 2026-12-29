import { useEffect, useRef, useState } from 'preact/hooks';
import type { Report } from '@koten/shared/domain/event';
import type { ExportSummary } from '@koten/shared/storage/export';
import type { ImportPlan } from '@koten/shared/storage/import';
import type { ResetCounts } from '@koten/shared/storage/reset';
import { computePoints } from '@koten/shared/domain/points/compute';
import { POINTS_APPS_WITH_KANAZUKAI } from '@koten/shared/sync/points-state';
import { mountPoints } from '@koten/shared/sync/points-view';
import type { RecordStore } from '../../storage/records.ts';
import { adoptSyncCode, clearSyncCode, createSyncGroup, discoveredSyncCode, joinSyncGroup, newSyncCode, parseSyncInvite, runSync, savedSyncCode, SYNC_CHANGED_MESSAGE, syncInviteUrl, verifySyncGroup, watchSyncSelectionChange } from '../../storage/sync.ts';
import { Header } from '../components/Header.tsx';

type Props = Readonly<{ store: RecordStore; today: string; invite?: string; onChanged: () => Promise<void>; onBack: () => void }>;
/** 「やめる」を押した招待は、「記録」を開き直しても再び出さない。 */
let dismissedInvite: string | undefined;
const countText = (counts: { events: number; sessions: number; reports: number }) => `解答 ${counts.events}件、練習 ${counts.sessions}回、気になる点 ${counts.reports}件`;

export function Records({ store, today, invite, onChanged, onBack }: Props) {
  const [exported, setExported] = useState<{ text: string; summary: ExportSummary } | null>(null);
  const [plan, setPlan] = useState<ImportPlan>();
  const [reset, setReset] = useState<ResetCounts>();
  const [reports, setReports] = useState<readonly Report[]>([]);
  const [status, setStatus] = useState('');
  const [syncCode, setSyncCode] = useState<string | null>(() => savedSyncCode());
  const [discovered, setDiscovered] = useState<string | null>(() => discoveredSyncCode());
  const [syncStatus, setSyncStatus] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [proposed, setProposed] = useState<string>();
  const [confirmCreate, setConfirmCreate] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const pointsRef = useRef<HTMLDivElement>(null);

  const refresh = async () => { setExported(await store.exportRecords(today)); setReports(await store.listReports()); };
  useEffect(() => { void refresh(); }, []);
  // 開き直したときは保存済みの同期先を使う。開いたまま別のタブで
  // 切り替えられた・止められたときは、同期を止めて知らせる。
  useEffect(() => {
    const saved = savedSyncCode();
    if (saved) adoptSyncCode(saved);
    return watchSyncSelectionChange(() => {
      // 「見つかった同期グループを使う」が古い同期先のまま残らないよう読み直す。
      setSyncCode(null); setShowShare(false); setProposed(undefined);
      setDiscovered(discoveredSyncCode()); setConfirmCreate(false);
      setSyncStatus(SYNC_CHANGED_MESSAGE);
    });
  }, []);
  useEffect(() => { if (invite && invite !== syncCode && invite !== dismissedInvite) void propose(invite); }, []);
  useEffect(() => {
    if (!showShare || !syncCode) return;
    const url = syncInviteUrl(syncCode);
    if (!url) return;
    void import('qrcode').then(({ default: QRCode }) => {
      if (qrRef.current) return QRCode.toCanvas(qrRef.current, url, { width: 256, margin: 4 });
    }).catch(() => {});
  }, [showShare, syncCode]);
  // ポイントは4アプリ合算で示します（案A）。仮名遣いは端末内の解答から数えます。
  useEffect(() => {
    if (!pointsRef.current || !syncCode) return;
    const view = mountPoints(pointsRef.current, 'kanazukai',
      async () => computePoints([...await store.listEvents()]).total,
      async () => savedSyncCode() === syncCode,
      POINTS_APPS_WITH_KANAZUKAI);
    view.select(syncCode);
    return () => view.dispose();
  }, [syncCode]);

  async function syncNow(code: string) {
    setSyncBusy(true); setSyncStatus('記録を同期しています。');
    try {
      await runSync(store, code, () => { void refresh(); void onChanged(); }, { force: true });
      // 同期の途中で止めた・切り替えたときは、その表示を上書きしない。
      if (savedSyncCode() === code) setSyncStatus('端末間同期が有効です。');
    } catch {
      if (savedSyncCode() === code) setSyncStatus('同期できませんでした。記録は端末に残っています。');
    } finally { setSyncBusy(false); }
  }
  async function propose(value: string) {
    const code = parseSyncInvite(value);
    if (!code) { setSyncStatus('この招待リンク・共有コードは使えません。'); return; }
    if (code === syncCode) { setProposed(undefined); setSyncStatus('今の同期先と同じです。'); return; }
    setSyncBusy(true); setSyncStatus('同期先を確認しています。');
    try {
      if (!await verifySyncGroup(code)) throw new Error();
      setProposed(code); setSyncStatus('同期先を確認できました。');
    } catch {
      setSyncStatus('同期先を確認できませんでした。コードと通信を確かめてください。');
    } finally { setSyncBusy(false); }
  }
  async function accept(code: string, isNew: boolean) {
    setSyncBusy(true);
    try {
      if (isNew) await createSyncGroup(code); else await joinSyncGroup(code);
      setSyncCode(code); setProposed(undefined); setConfirmCreate(false); setJoinInput('');
      await syncNow(code);
    } catch {
      setSyncStatus('接続できませんでした。記録は端末に残っています。');
      setSyncBusy(false);
    }
  }
  function stopSync() {
    clearSyncCode(); setSyncCode(null); setShowShare(false);
    setSyncStatus('同期を止めました。この端末の記録は残ります。');
  }

  async function readFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const result = store.previewImport(await file.text());
    input.value = '';
    setPlan(result.ok ? result.plan : undefined);
    setStatus(result.ok ? '' : result.message);
  }
  async function commitImport() {
    if (!plan) return;
    const added = await store.commitImport(plan);
    setPlan(undefined);
    setStatus(added === null ? '読み込めませんでした。今ある記録は変わっていません。' : `読み込みました。解答が${added}件増えました。`);
    await refresh(); await onChanged();
  }
  async function commitReset() {
    if (!reset) return;
    const removed = await store.commitReset(reset);
    setReset(undefined);
    setStatus(removed ? `消しました（${countText(removed)}）。` : '消せませんでした。もう一度押してください。');
    await refresh(); await onChanged();
  }

  return <main class="page">
    <Header title="記録" onBack={onBack} />
    <p class="message" role="status">{status}</p>
    <section class="panel"><h2>端末間同期</h2>
      <p>送るのは解答だけです。気になる点は送りません。</p>
      <p>クラウドの記録は消せません。端末で消しても、同期すると戻ります。</p>
      <p class="muted" role="status">{syncStatus || (syncCode ? `接続しています。共有コードの末尾は ${syncCode.slice(-4)} です。` : '接続していません。')}</p>
      {syncCode ? <>
        <div class="row">
          <button type="button" class="button button--primary" disabled={syncBusy} onClick={() => void syncNow(syncCode)}>今すぐ同期する</button>
          <button type="button" class="button" onClick={() => setShowShare(!showShare)}>{showShare ? '共有QRを閉じる' : '別の端末にも共有する'}</button>
          <button type="button" class="button" onClick={stopSync}>同期を止める</button>
        </div>
        <div ref={pointsRef} data-koten-points hidden />
        {showShare && <div class="confirm">
          <p>共有する端末で読み取ってください。QRや招待リンクは、共有する相手だけに渡してください。</p>
          {syncInviteUrl(syncCode)
            ? <><canvas ref={qrRef} aria-label="同期用のQR" />
              <label>招待リンク<input class="sync-input" readOnly value={syncInviteUrl(syncCode) ?? ''} onFocus={(event) => event.currentTarget.select()} /></label></>
            : null}
          <p>共有コード <code>{syncCode}</code></p>
        </div>}
      </> : <>
        {discovered && <button type="button" class="button button--primary" disabled={syncBusy} onClick={() => void propose(discovered)}>見つかった同期グループを使う（末尾 {discovered.slice(-4)}）</button>}
        {confirmCreate
          ? <div class="confirm" role="alert"><p>今とは別の同期先を作ります。この端末の解答を追加します。</p>
            <div class="row"><button type="button" class="button" onClick={() => setConfirmCreate(false)}>やめる</button>
            <button type="button" class="button button--primary" disabled={syncBusy} onClick={() => void accept(newSyncCode(), true)}>確認して作る</button></div></div>
          : <button type="button" class="button" disabled={syncBusy} onClick={() => discovered ? setConfirmCreate(true) : void accept(newSyncCode(), true)}>新しい同期グループを作る</button>}
        <label>招待リンク・共有コード
          <input class="sync-input" value={joinInput} autocomplete="off" spellcheck={false} onInput={(event) => setJoinInput(event.currentTarget.value)} /></label>
        <button type="button" class="button" disabled={syncBusy || !joinInput.trim()} onClick={() => void propose(joinInput)}>同期先を確認</button>
        <p class="muted">百人一首練習帳・変体仮名メーカー・古典文法活用ノートで同期を設定済みの場合も、同じQR・招待リンクを使えます。</p>
      </>}
      {proposed && proposed !== syncCode && <div class="confirm" role="alert">
        <p>{syncCode ? '今と異なる同期先です。この端末の解答を追加します。' : 'この端末の解答を共有します。'}共有コードの末尾は {proposed.slice(-4)} です。</p>
        <div class="row"><button type="button" class="button" onClick={() => { dismissedInvite = proposed; setProposed(undefined); }}>やめる</button>
        <button type="button" class="button button--primary" disabled={syncBusy} onClick={() => void accept(proposed, false)}>確認して参加する</button></div></div>}
    </section>
    <section class="panel"><h2>書き出す</h2>
      <p>機種変更の前や、ほかの端末で続けるときに使います。</p>
      {exported && <><p class="muted">{countText(exported.summary.counts)}</p>
        <a class="button" download={`kanazukai-${today}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(exported.text)}`}>ファイルに保存する</a></>}
    </section>
    <section class="panel"><h2>読み込む</h2>
      <p>今ある記録は残したまま、足りない分だけを加えます。</p>
      <label class="button file-button">ファイルを選ぶ<input type="file" accept="application/json,.json" onChange={(event) => readFile(event.currentTarget)} /></label>
      {plan && <div class="confirm" role="alert"><p>{countText(plan.preview.counts)}を読み込みますか。</p>
        <div class="row"><button type="button" class="button" onClick={() => setPlan(undefined)}>やめる</button><button type="button" class="button button--primary" onClick={commitImport}>読み込む</button></div></div>}
    </section>
    {reports.length > 0 && <section class="panel"><h2>気になる点</h2>
      <ul class="reports">{reports.map((report) => <li key={report.reportId}>{report.comment}</li>)}</ul></section>}
    <section class="panel"><h2>この端末の記録を消す</h2>
      <p>消すと元に戻せません。同期している場合、クラウドの記録は消えず、次に同期すると戻ります。残したいときは、先に書き出してください。</p>
      {reset ? <div class="confirm" role="alert"><p>{countText(reset)}を消しますか。</p>
        <div class="row"><button type="button" class="button button--primary" onClick={() => setReset(undefined)}>やめる</button><button type="button" class="button button--danger" onClick={commitReset}>すべて消す</button></div></div>
        : <button type="button" class="button" onClick={async () => { const counts = await store.previewReset(); if (counts) setReset(counts); else setStatus('記録の件数を確かめられませんでした。'); }}>消す記録を確かめる</button>}
    </section>
  </main>;
}
