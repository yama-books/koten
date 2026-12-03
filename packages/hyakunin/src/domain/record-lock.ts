/**
 * 記録を書き換える操作（ファイルの読み込み・削除・同期の取り込み）を 1 本に並べる。
 * 画面の操作は、ほかの操作が走っている間は始めずに断る（`tryRecordLock`）。
 * 同期の取り込みは待ってから走る（`withRecordLock`）。
 */
let tail: Promise<unknown> = Promise.resolve();
let held = false;
const listeners = new Set<(busy: boolean) => void>();
const notify = () => listeners.forEach(fn => fn(held));

export function recordLockBusy(): boolean { return held; }
export function watchRecordLock(fn: (busy: boolean) => void): () => void {
  listeners.add(fn); return () => { listeners.delete(fn); };
}
export function withRecordLock<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(async () => {
    held = true; notify();
    try { return await task(); } finally { held = false; notify(); }
  });
  tail = run.catch(() => undefined);
  return run;
}
/** 走っている操作があれば `undefined` を返し、何もしない。 */
export function tryRecordLock<T>(task: () => Promise<T>): Promise<T> | undefined {
  return held ? undefined : withRecordLock(task);
}
