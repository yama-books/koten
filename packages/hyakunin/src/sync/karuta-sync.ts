import { decryptField, encryptField, isCiphertext } from '@koten/shared/sync/crypto';
import { extraSyncKinds, type ExtraSyncKind } from '@koten/shared/sync/codec';
import type { RemoteRecord } from '@koten/shared/sync/client';
import { withRecordLock } from '../domain/record-lock.ts';

/**
 * かるたと決まり字の習得の記録を端末間同期に載せる（2026-12-04 利用者指示）。
 *
 * 暗唱の記録と違い、送信待ちの行列は持たない。記録は書き換えない（作るだけ）ので、
 * **手元と同期先の和をとれば足りる**：同期先に無い手元の記録を送り、手元に無い同期先の記録を足す。
 * 中身は暗唱の記録と同じ合言葉で暗号にし、種類の名前を付加データにする。
 * 同期先の記録を消す操作（暗唱の記録が対象）は、これらを消さない。
 */
export type KarutaStore = { read(): Promise<readonly { id: string }[]>; merge(rows: readonly unknown[]): Promise<number> };
export type KarutaSyncDeps = {
  createRecord(houseId: string, kind: ExtraSyncKind, id: string, payload: { enc: string }): Promise<'created' | 'already-exists' | 'error'>;
  createRecords?(houseId: string, items: readonly { kind: ExtraSyncKind; id: string; payload: { enc: string } }[]): Promise<'ok' | 'error'>;
  watchCollection(houseId: string, kind: ExtraSyncKind, onRecords: (records: RemoteRecord[], fromServer?: boolean) => void, onError: (error: unknown) => void): () => void;
  stores: Record<ExtraSyncKind, KarutaStore>;
  /** 手元の記録が増えた合図を受ける。返り値で外す。 */
  onLocalSaved(listener: () => void): () => void;
};

const BATCH_SIZE = 200;

export async function defaultKarutaSyncDeps(): Promise<KarutaSyncDeps> {
  const [client, records, missions] = await Promise.all([
    import('@koten/shared/sync/client'), import('../karuta/records.ts'), import('../karuta/tomofuda-records.ts'),
  ]);
  return {
    createRecord: client.createRecord, createRecords: client.createRecords, watchCollection: client.watchCollection,
    stores: {
      karutaPractice: { read: async () => (await records.readRecords()).practice, merge: rows => records.mergeSyncedRecords(rows, []) },
      karutaRecall: { read: async () => (await records.readRecords()).recall, merge: rows => records.mergeSyncedRecords([], rows) },
      karutaBattle: { read: async () => { const { battle, room } = await records.readRecords(); return [...battle, ...room]; }, merge: rows => records.mergeSyncedRecords([], [], rows) },
      missionEvents: { read: () => missions.readMissionEvents(), merge: rows => missions.mergeSyncedMissionEvents(rows) },
    },
    onLocalSaved(listener) {
      window.addEventListener('koten:karuta-saved', listener);
      return () => window.removeEventListener('koten:karuta-saved', listener);
    },
  };
}

/** 同期が有効な間だけ動かす。止める手を返す。失敗は `onError` で知らせ、次の合図か 30 秒後にやり直す。 */
export function startKarutaSync(houseId: string, code: string, deps: KarutaSyncDeps, onError: () => void): () => void {
  let stopped = false;
  const remote = new Map<ExtraSyncKind, Set<string>>(extraSyncKinds.map(kind => [kind, new Set<string>()]));
  const serverSeen = new Set<ExtraSyncKind>();
  const queue = new Map<ExtraSyncKind, Promise<unknown>>(extraSyncKinds.map(kind => [kind, Promise.resolve()]));
  const watchers = new Map<ExtraSyncKind, () => void>();
  const failedWatch = new Set<ExtraSyncKind>();
  const fail = () => { if (!stopped) onError(); };
  const serial = (kind: ExtraSyncKind, task: () => Promise<void>) => {
    const next = queue.get(kind)!.then(() => (stopped ? undefined : task())).catch(fail);
    queue.set(kind, next);
    return next;
  };

  async function receive(kind: ExtraSyncKind, records: RemoteRecord[], fromServer: boolean) {
    const known = remote.get(kind)!;
    for (const record of records) known.add(record.id);
    const local = new Set((await deps.stores[kind].read()).map(row => row.id));
    const incoming: unknown[] = [];
    for (const record of records) {
      if (local.has(record.id)) continue;
      const enc = typeof record.payload === 'object' && record.payload !== null ? (record.payload as { enc?: unknown }).enc : undefined;
      if (!isCiphertext(enc)) continue;
      try {
        const value = await decryptField(kind, code, enc);
        if (typeof value === 'object' && value !== null && (value as { id?: unknown }).id === record.id) incoming.push(value);
      } catch { /* 別の合言葉・壊れた記録は取り込まない。 */ }
    }
    // 読み込み・削除の途中には足さない（終わるのを待つ）。
    if (incoming.length && !stopped) await withRecordLock(() => deps.stores[kind].merge(incoming));
    if (fromServer) serverSeen.add(kind);
    if (serverSeen.has(kind)) await send(kind);
  }

  async function send(kind: ExtraSyncKind) {
    if (stopped || !serverSeen.has(kind) || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const known = remote.get(kind)!;
    const missing = (await deps.stores[kind].read()).filter(row => !known.has(row.id));
    for (let start = 0; start < missing.length && !stopped; start += BATCH_SIZE) {
      const chunk = await Promise.all(missing.slice(start, start + BATCH_SIZE).map(async row =>
        ({ kind, id: row.id, payload: { enc: await encryptField(kind, code, row) } })));
      if (deps.createRecords && chunk.length > 1 && await deps.createRecords(houseId, chunk) === 'ok') {
        for (const item of chunk) known.add(item.id);
        continue;
      }
      let failed = false;
      for (const item of chunk) {
        const outcome = await deps.createRecord(houseId, kind, item.id, item.payload);
        if (outcome === 'error') failed = true; else known.add(item.id);
      }
      if (failed) throw new Error('Karuta records were not all sent.');
    }
  }

  function watch(kind: ExtraSyncKind) {
    watchers.get(kind)?.();
    failedWatch.delete(kind);
    watchers.set(kind, deps.watchCollection(houseId, kind,
      (records, fromServer) => { void serial(kind, () => receive(kind, records, fromServer === true)); },
      () => { failedWatch.add(kind); fail(); }));
  }

  for (const kind of extraSyncKinds) watch(kind);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sendAll = () => { for (const kind of extraSyncKinds) void serial(kind, () => send(kind)); };
  const stopListening = deps.onLocalSaved(() => { clearTimeout(timer); timer = setTimeout(sendAll, 300); });
  const retry = setInterval(() => {
    for (const kind of failedWatch) watch(kind);
    sendAll();
  }, 30_000);

  return () => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(retry);
    stopListening();
    for (const stop of watchers.values()) stop();
  };
}
