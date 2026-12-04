import { useRef, useState } from 'preact/hooks';
import { tryRecordLock } from '../../domain/record-lock.ts';
import { useRecordLockBusy } from '../use-record-lock.ts';
import { BACKUP_MAX_BYTES_V03, exportBackupV03, previewBackupV03, commitBackupV03,
  type BackupAdaptersV03, type BackupPlanV03, type BackupSectionV03 } from '../../domain/record-backup-v03.ts';

const names: Record<BackupSectionV03, string> = { learning: '通常学習', karuta: 'かるた・暗記', mission: '決まり字の習得' };
const describe = (sections: BackupSectionV03[]) => sections.map(section => names[section]).join('・');
export function RecordBackupV03({ adapters, onChanged }: { adapters: BackupAdaptersV03; onChanged?: () => void }) {
  const locked = useRef(false);
  const [ownBusy, setBusy] = useState(false);
  const busy = useRecordLockBusy() || ownBusy;
  const [plan, setPlan] = useState<BackupPlanV03>();
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    const started = tryRecordLock(async () => {
      locked.current = true; setBusy(true); setFailed(false); setMessage('');
      try { await task(); }
      catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : '記録を処理できませんでした。'); }
      finally { locked.current = false; setBusy(false); }
    });
    if (!started) { setFailed(true); setMessage('ほかの記録の操作が終わってから、もう一度お試しください。'); return; }
    await started;
  }
  function exportFile() {
    void run(async () => {
      setPlan(undefined);
      const date = new Date().toISOString().slice(0, 10);
      const text = await exportBackupV03(adapters, date);
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      try {
        const a = document.createElement('a');
        a.href = url; a.download = '百人一首練習帳_記録_' + date + '.json';
        document.body.append(a); a.click(); a.remove();
      } finally { URL.revokeObjectURL(url); }
      setMessage('記録を書き出しました。');
    });
  }
  function selectFile(file: File) {
    void run(async () => {
      setPlan(undefined);
      if (file.size > BACKUP_MAX_BYTES_V03) throw new Error('ファイルが大きすぎます。');
      setPlan(await previewBackupV03(await file.text(), adapters));
    });
  }
  function confirm() {
    if (!plan) return;
    void run(async () => {
      const receipt = await commitBackupV03(plan);
      setPlan(undefined); onChanged?.();
      if (receipt.ok) setMessage('記録を読み込みました。');
      else {
        setFailed(true);
        setMessage((receipt.completed.length ? '読み込み済み：' + describe(receipt.completed) + '。' : '') +
          '失敗：' + names[receipt.failed] + '。' +
          (receipt.remaining.length ? '未実行：' + describe(receipt.remaining) + '。' : '') +
          '既存の記録を消さずに、同じファイルを再度読み込めます。');
      }
    });
  }
  return <section class="record-transfer" aria-label="ファイルで保存・移動">
    <h2>ファイルで保存・移動</h2>
    <div class="transfer-actions">
      <button type="button" disabled={busy} onClick={exportFile}>記録を書き出す</button>
      <label class="transfer-file">記録を読み込む<input class="sr-only" type="file" accept=".json,application/json"
        disabled={busy} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) selectFile(file); }}/></label>
    </div>
    {plan && <div class="transfer-preview" role="group" aria-label="読み込む内容の確認">
      <p>読み込む内容：{plan.map(row => names[row.section] + ' ' + row.prepared.count + '件').join('、')}</p>
      <p>同じ記録は重ねません。</p>
      <div class="transfer-actions">
        <button class="primary" type="button" disabled={busy} onClick={confirm}>この内容で読み込む</button>
        <button type="button" disabled={busy} onClick={() => setPlan(undefined)}>やめる</button>
      </div>
    </div>}
    {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
  </section>;
}
