import { useEffect, useRef, useState } from 'preact/hooks';
import type { Word } from '../../data/schema.ts';
import { KANA_APP_VERSION } from '../../domain/practice.ts';

export type ReportInput = Readonly<{ word: Word; comment: string }>;
type Props = Readonly<{ word: Word; dataVersion: number; onSave: (input: ReportInput) => Promise<boolean>; onClose: () => void }>;

export function ReportDialog({ word, dataVersion, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState('');
  const summary = `語 ${word.id}「${word.historical}→${word.modern}」／語の版 ${dataVersion}／アプリの版 ${KANA_APP_VERSION}`;
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal?.(); }, []);

  async function save() {
    const saved = await onSave({ word, comment: comment.trim() });
    if (!saved) { setStatus('保存できませんでした。もう一度押してください。'); return; }
    try { await navigator.clipboard.writeText(`${summary}\n${comment.trim()}`); setStatus('この端末に保存し、内容をコピーしました。先生などに貼り付けて送れます。'); }
    catch { setStatus('この端末に保存しました。「記録」の画面で内容を確かめられます。'); }
  }

  return <dialog ref={dialog} class="dialog" aria-labelledby="report-title" onClose={onClose}>
    <h2 id="report-title">気になる点を残す</h2>
    <p class="muted">{summary}</p>
    <label class="field">気づいたこと（書かなくてもかまいません）
      <textarea rows={3} maxLength={500} value={comment} onInput={(event) => setComment(event.currentTarget.value)} />
    </label>
    <p class="muted">名前や連絡先は書かないでください。</p>
    <p role="status">{status}</p>
    <div class="row">
      <button type="button" class="button" onClick={() => dialog.current?.close()}>閉じる</button>
      <button type="button" class="button button--primary" onClick={save}>保存する</button>
    </div>
  </dialog>;
}
