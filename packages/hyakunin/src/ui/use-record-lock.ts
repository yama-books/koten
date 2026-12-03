import { useEffect, useState } from 'preact/hooks';
import { recordLockBusy, watchRecordLock } from '../domain/record-lock.ts';
/** ほかの画面部品が記録を書き換えている間 true。 */
export function useRecordLockBusy(): boolean {
  const [busy, setBusy] = useState(recordLockBusy());
  useEffect(() => watchRecordLock(setBusy), []);
  return busy;
}
