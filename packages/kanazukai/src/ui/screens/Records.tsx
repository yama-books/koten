import { useEffect, useState } from 'preact/hooks';
import type { Report } from '@koten/shared/domain/event';
import type { ExportSummary } from '@koten/shared/storage/export';
import type { ImportPlan } from '@koten/shared/storage/import';
import type { ResetCounts } from '@koten/shared/storage/reset';
import type { RecordStore } from '../../storage/records.ts';
import { Header } from '../components/Header.tsx';

type Props = Readonly<{ store: RecordStore; today: string; onChanged: () => Promise<void>; onBack: () => void }>;
const countText = (counts: { events: number; sessions: number; reports: number }) => `解答 ${counts.events}件、練習 ${counts.sessions}回、気になる点 ${counts.reports}件`;

export function Records({ store, today, onChanged, onBack }: Props) {
  const [exported, setExported] = useState<{ text: string; summary: ExportSummary } | null>(null);
  const [plan, setPlan] = useState<ImportPlan>();
  const [reset, setReset] = useState<ResetCounts>();
  const [reports, setReports] = useState<readonly Report[]>([]);
  const [status, setStatus] = useState('');

  const refresh = async () => { setExported(await store.exportRecords(today)); setReports(await store.listReports()); };
  useEffect(() => { void refresh(); }, []);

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
    <section class="panel"><h2>記録を消す</h2>
      <p>消すと元に戻せません。残したいときは、先に書き出してください。</p>
      {reset ? <div class="confirm" role="alert"><p>{countText(reset)}を消しますか。</p>
        <div class="row"><button type="button" class="button button--primary" onClick={() => setReset(undefined)}>やめる</button><button type="button" class="button button--danger" onClick={commitReset}>すべて消す</button></div></div>
        : <button type="button" class="button" onClick={async () => { const counts = await store.previewReset(); if (counts) setReset(counts); else setStatus('記録の件数を確かめられませんでした。'); }}>消す記録を確かめる</button>}
    </section>
  </main>;
}
