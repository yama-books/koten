import { mergeSameEvent, missionEventLimit, parseMissionEvents, type MissionEvent } from './tomofuda-model.ts';

const databaseName = 'koten-hyakunin-tomofuda';
export const missionArchiveLimit = 32 * 1024 * 1024;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('events', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Mission records are blocked.'));
  });
}

async function withEvents<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => () => T): Promise<T> {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('events', mode);
      const result = run(transaction.objectStore('events'));
      transaction.oncomplete = () => {
        try { resolve(result()); } catch (error) { reject(error); }
      };
      transaction.onabort = () => reject(transaction.error ?? new Error('Conflicting mission records.'));
    });
  } finally {
    database.close();
  }
}

export function readMissionEvents(): Promise<MissionEvent[]> {
  return withEvents('readonly', store => {
    const request = store.getAll();
    return () => parseMissionEvents(request.result);
  });
}

/** 保存できたら知らせる。歌の習熟度（かるたの補助を含む）を読み直すのに使う（APP-007）。 */
const announceSaved = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('koten:karuta-saved')); };

export function saveMissionEvents(events: MissionEvent[]): Promise<void> {
  const rows = new Map<string, MissionEvent>();
  for (const event of parseMissionEvents(events)) {
    const prior = rows.get(event.id);
    const kept = prior ? mergeSameEvent(prior, event) : event;
    if (!kept) return Promise.reject(new Error('Conflicting mission records.'));
    rows.set(event.id, kept);
  }
  return withEvents('readwrite', store => {
    const existing = store.count();
    let added = 0;
    for (const event of rows.values()) {
      const prior = store.get(event.id);
      prior.onsuccess = () => {
        if (prior.result === undefined) {
          if (existing.result + ++added > missionEventLimit) {
            store.transaction.abort();
            return;
          }
          store.add(event);
        } else {
          // 保存済みを正規化して比べる。保存済みに役割があり取り込む側にないだけなら、保存済みを残す。
          let stored: MissionEvent | undefined;
          try { stored = parseMissionEvents([prior.result])[0]; } catch { stored = undefined; }
          // 保存済みの旧記録に後から役割を付けることはしない（その場合は衝突として止める）。
          if (!stored || mergeSameEvent(stored, event) !== stored) store.transaction.abort();
        }
      };
    }
    return () => {};
  }).then(announceSaved);
}

/**
 * 同期で届いた決まり字の習得の記録を足す（2026-12-04）。形の合わない行は捨て、同じ ID が既にあれば手元を残す。
 * 件数の上限を超える分は足さない。足した件数を返す。
 */
export async function mergeSyncedMissionEvents(rows: readonly unknown[]): Promise<number> {
  const events = [...new Map(rows.flatMap(row => { try { return parseMissionEvents([row]).map(event => [event.id, event] as const); } catch { return []; } })).values()];
  if (!events.length) return 0;
  let added = 0;
  await withEvents('readwrite', store => {
    const existing = store.count();
    for (const event of events) {
      const prior = store.getKey(event.id);
      prior.onsuccess = () => {
        if (prior.result !== undefined || existing.result + added >= missionEventLimit) return;
        store.add(event); added++;
      };
    }
    return () => {};
  });
  if (added) announceSaved();
  return added;
}

export function missionArchive(events: MissionEvent[]): string {
  return JSON.stringify({ format: databaseName, version: 2, events });
}

export function parseMissionArchive(content: string): MissionEvent[] {
  const archive = JSON.parse(content);
  if (!archive || archive.format !== databaseName || (archive.version !== 1 && archive.version !== 2)) throw new TypeError('Invalid mission archive.');
  return parseMissionEvents(archive.events);
}
