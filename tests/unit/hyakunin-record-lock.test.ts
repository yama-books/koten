import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tryRecordLock, withRecordLock, recordLockBusy } from '../../packages/hyakunin/src/domain/record-lock.ts';

test('record lock: a second UI operation is refused while one runs; sync waits behind it', async () => {
  let release!: () => void;
  const order: string[] = [];
  const first = tryRecordLock(() => new Promise<void>(resolve => { release = () => { order.push('import'); resolve(); }; }));
  await Promise.resolve();
  assert.ok(first);
  assert.equal(recordLockBusy(), true);
  assert.equal(tryRecordLock(async () => { order.push('delete'); }), undefined);
  const sync = withRecordLock(async () => { order.push('sync'); });
  release();
  await first; await sync;
  assert.deepEqual(order, ['import', 'sync']);
  assert.equal(recordLockBusy(), false);
});
