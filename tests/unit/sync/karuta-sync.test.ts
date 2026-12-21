import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startKarutaSync, type KarutaSyncDeps } from '../../../packages/hyakunin/src/sync/karuta-sync.ts';
import { encryptField } from '../../../packages/shared/src/sync/crypto.ts';
import type { ExtraSyncKind } from '../../../packages/shared/src/sync/codec.ts';

/*
 * かるた・決まり字の習得の記録の同期（2026-12-04）。手元と同期先の和をとる：
 * 同期先に無い手元の記録を送り、手元に無い同期先の記録を足す。別の合言葉の記録は足さない。
 */
const code = 'test-sync-code-0123456789';
const settle = () => new Promise(resolve => setTimeout(resolve, 600));

function fakes(local: Record<ExtraSyncKind, { id: string }[]>) {
  const sent: { kind: ExtraSyncKind; id: string }[] = [];
  const merged: Record<string, unknown[]> = {};
  const listeners = new Map<ExtraSyncKind, (records: { id: string; payload: unknown }[], fromServer?: boolean) => void>();
  const stores = Object.fromEntries((Object.keys(local) as ExtraSyncKind[]).map(kind => [kind, {
    read: async () => local[kind],
    merge: async (rows: readonly unknown[]) => { (merged[kind] ??= []).push(...rows); local[kind].push(...rows as { id: string }[]); return rows.length; },
  }])) as KarutaSyncDeps['stores'];
  const deps: KarutaSyncDeps = {
    stores,
    createRecord: async (_house, kind, id) => { sent.push({ kind, id }); return 'created'; },
    createRecords: async (_house, items) => { for (const item of items) sent.push({ kind: item.kind, id: item.id }); return 'ok'; },
    watchCollection: (_house, kind, onRecords) => { listeners.set(kind, onRecords); return () => listeners.delete(kind); },
    onLocalSaved: () => () => {},
  };
  return { deps, sent, merged, listeners };
}

test('同期先に無い手元の記録だけを送り、手元に無い同期先の記録を足す', async () => {
  const local = { karutaPractice: [{ id: 'r1:0' }, { id: 'r1:1' }], karutaRecall: [], missionEvents: [{ id: 'm-local' }], karutaBattle: [] };
  const { deps, sent, merged, listeners } = fakes(local);
  const stop = startKarutaSync('house', code, deps, () => assert.fail('no error expected'));
  const remoteMission = { id: 'm-remote', target: 3 };
  listeners.get('karutaPractice')!([{ id: 'r1:1', payload: { enc: await encryptField('karutaPractice', code, { id: 'r1:1' }) } }], true);
  listeners.get('karutaRecall')!([], true);
  listeners.get('missionEvents')!([{ id: 'm-remote', payload: { enc: await encryptField('missionEvents', code, remoteMission) } }], true);
  await settle();
  stop();
  assert.deepEqual(sent.map(row => `${row.kind}/${row.id}`).sort(), ['karutaPractice/r1:0', 'missionEvents/m-local']);
  assert.deepEqual(merged.missionEvents, [remoteMission]);
  assert.equal(merged.karutaPractice, undefined);
});

test('同期先を読み終えるまでは送らない。別の合言葉・別の種類で暗号にした記録は足さない', async () => {
  const local = { karutaPractice: [{ id: 'a:0' }], karutaRecall: [], missionEvents: [], karutaBattle: [] };
  const { deps, sent, merged, listeners } = fakes(local);
  const stop = startKarutaSync('house', code, deps, () => {});
  listeners.get('karutaPractice')!([
    { id: 'x:0', payload: { enc: await encryptField('karutaPractice', 'another-code-9876543210', { id: 'x:0' }) } },
    { id: 'y:0', payload: { enc: await encryptField('karutaRecall', code, { id: 'y:0' }) } },
  ], false);
  await settle();
  assert.deepEqual(sent, []);
  assert.equal(merged.karutaPractice, undefined);
  listeners.get('karutaPractice')!([], true);
  await settle();
  stop();
  assert.deepEqual(sent.map(row => row.id), ['a:0']);
});
