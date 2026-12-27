import { makePairingCode, normalizeCode } from '@koten/shared/sync/crypto';
import { savedGroup, saveGroup } from '@koten/shared/sync/group-store';
import { isPairingCode } from '@koten/shared/sync/pairing';
import { makePortableInvite, readPortableInvite } from '@koten/shared/sync/portable-invite';
import { syncApp, type AppRemote } from '@koten/shared/sync/app-engine';
import type { RecordStore } from './records.ts';
import { createSyncAdapter } from './sync-adapter.ts';

/**
 * 端末間同期の接続。合言葉の保存の形は他アプリ（static-sync.js）とそろえる。
 * 送るのは解答だけである（sync-adapter.ts）。問題の報告は送らない。
 * Firebase へつなぐ処理は、同期するときだけ読み込む。
 */
export const SYNC_SELECTION_KEY = 'koten:sync-app:kanazukai:v1';

function storage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

/** この端末で同期に使う合言葉。設定が壊れていたら使わない。 */
export function savedSyncCode(): string | null {
  const code = storage()?.getItem(SYNC_SELECTION_KEY);
  return code && isPairingCode(code) ? normalizeCode(code) : null;
}

/** 同じブラウザの他アプリで設定済みの同期グループ。 */
export function discoveredSyncCode(): string | null {
  const store = storage();
  if (!store) return null;
  try { return savedGroup(store); } catch { return null; }
}

/** この画面が同期先として把握している合言葉。undefined はまだ把握していない。 */
let currentCode: string | null | undefined;

function persistSyncCode(code: string): void {
  const store = storage();
  if (!store) throw new Error('この端末に設定を保存できませんでした。');
  saveGroup(store, code, discoveredSyncCode());
  store.setItem(SYNC_SELECTION_KEY, normalizeCode(code));
  currentCode = normalizeCode(code);
  runner.select(currentCode);
}

export function clearSyncCode(): void {
  storage()?.removeItem(SYNC_SELECTION_KEY);
  currentCode = null;
  runner.select(null);
}

/** 画面を開き直したときに、保存済みの同期先を改めて使う。 */
export function adoptSyncCode(code: string): void {
  currentCode = normalizeCode(code);
  runner.select(currentCode);
}

export const SYNC_CHANGED_MESSAGE = '別の画面で同期先が変わりました。誤送信を避けるため同期を止めました。画面を開き直して確認してください。';

const selectionSubscribers = new Set<(code: string | null) => void>();
let selectionHandler: ((event: StorageEvent) => void) | null = null;

/**
 * 別のタブで同期先を切り替えた・止めたことを storage イベントで検知する
 * （static-sync.js と同じ考え方）。検知したら同期を止め、知らせる。
 * 新しい同期先へは自動で切り替えず、画面を開き直したときに使う。
 */
export function watchSyncSelectionChange(onChanged: (code: string | null) => void): () => void {
  if (currentCode === undefined) currentCode = savedSyncCode();
  selectionSubscribers.add(onChanged);
  if (!selectionHandler) {
    selectionHandler = (event: StorageEvent) => {
      if (event.key !== null && event.key !== SYNC_SELECTION_KEY) return;
      const next = savedSyncCode();
      if (next === currentCode) return;
      currentCode = next;
      runner.select(null);
      for (const subscriber of selectionSubscribers) subscriber(next);
    };
    try { window.addEventListener('storage', selectionHandler); } catch { /* 検知できない環境では何もしない */ }
  }
  return () => {
    selectionSubscribers.delete(onChanged);
    if (selectionSubscribers.size === 0 && selectionHandler) {
      try { window.removeEventListener('storage', selectionHandler); } catch { /* 同上 */ }
      selectionHandler = null;
    }
  };
}

export function newSyncCode(): string {
  return makePairingCode();
}

/** 招待リンクでも共有コードでも受ける。読めなければ null。 */
export function parseSyncInvite(value: string): string | null {
  const fromLink = readPortableInvite(value, location.href)?.code;
  if (fromLink) return fromLink;
  return isPairingCode(value) ? normalizeCode(value) : null;
}

/** 別の端末へ渡す招待リンク。作れない場所（開発用など）では null。 */
export function syncInviteUrl(code: string): string | null {
  try { return makePortableInvite(code, location.href); } catch { return null; }
}

export async function verifySyncGroup(code: string): Promise<boolean> {
  const { verifyGroup } = await import('@koten/shared/sync/group-client');
  return verifyGroup(code);
}

/** 新しい同期グループを作って、この端末を接続する。 */
export async function createSyncGroup(code: string): Promise<void> {
  const { createGroup } = await import('@koten/shared/sync/group-client');
  await createGroup(code);
  persistSyncCode(code);
}

/** 確認済みの同期グループへ、この端末を接続する。 */
export async function joinSyncGroup(code: string): Promise<void> {
  const { joinGroup } = await import('@koten/shared/sync/group-client');
  await joinGroup(code);
  persistSyncCode(code);
}

/** group-client のうち、同期の実行に要る部分。試験では偽物に差し替える。 */
export type SyncClient = {
  joinGroup: (code: string) => Promise<void>;
  appRemote: (code: string, app: 'kanazukai') => Promise<AppRemote>;
};
export type SyncOutcome = { received: number; sent: number };
type SyncOptions = { force?: boolean };
type RunnerDeps = {
  now?: () => number;
  schedule?: (run: () => void, delayMs: number) => unknown;
  cancel?: (handle: unknown) => void;
  notifySynced?: () => void;
};

/**
 * 同期の実行管理。static-sync.js の generation と同じ考え方で、
 * 停止・切り替えのあとは進行中の同期が新しい送信を始めないようにする
 * （送信中の1件は止められない）。
 * 同じグループの間は appRemote を使い回し、全件を読み直さない。
 * 同期中に新しい解答が入ったら、終わったあとにもう一度同期する。
 * 失敗が続くときは間隔をあけて再試行する。
 */
export function createSyncRunner(loadClient: () => Promise<SyncClient>, deps: RunnerDeps = {}) {
  const now = deps.now ?? Date.now;
  const schedule = deps.schedule ?? ((run, delayMs) => setTimeout(run, delayMs));
  const cancel = deps.cancel ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const notifySynced = deps.notifySynced ?? (() => {
    try { window.dispatchEvent(new Event('koten:remote-records')); } catch { /* 表示だけの問題なので続ける */ }
  });

  let generation = 0;
  /** 接続先。undefined は「まだ決まっていない」で、最初の同期で決まる。 */
  let selected: string | null | undefined;
  let remoteCache: { code: string; remote: AppRemote } | null = null;
  let running: { code: string; generation: number; promise: Promise<SyncOutcome> } | null = null;
  let again = false;
  let latestOnMerged: () => void = () => {};
  let failures = 0;
  let nextRetryAt = 0;
  let retryTimer: unknown = null;
  let retryRequest: { store: RecordStore; code: string } | null = null;

  function clearRetry() {
    if (retryTimer !== null) cancel(retryTimer);
    retryTimer = null;
    retryRequest = null;
  }

  /** 接続先の変更を知らせる。止めた・切り替えたあとの送信を打ち切る。 */
  function select(code: string | null): void {
    if (selected === code) return;
    generation += 1;
    selected = code;
    remoteCache = null;
    again = false;
    failures = 0;
    nextRetryAt = 0;
    clearRetry();
  }

  function scheduleRetry(store: RecordStore, code: string): void {
    clearRetry();
    retryRequest = { store, code };
    retryTimer = schedule(() => {
      retryTimer = null;
      const request = retryRequest;
      retryRequest = null;
      if (request) void run(request.store, request.code, latestOnMerged, { force: true }).catch(() => {});
    }, Math.max(0, nextRetryAt - now()));
  }

  async function once(store: RecordStore, code: string, epoch: number): Promise<SyncOutcome> {
    const active = () => epoch === generation && selected === code;
    if (!remoteCache || remoteCache.code !== code) {
      const client = await loadClient();
      if (!active()) return { received: 0, sent: 0 };
      await client.joinGroup(code);
      if (!active()) return { received: 0, sent: 0 };
      const remote = await client.appRemote(code, 'kanazukai');
      if (!active()) return { received: 0, sent: 0 };
      remoteCache = { code, remote };
    }
    return syncApp('kanazukai', code, createSyncAdapter(store, () => latestOnMerged()), remoteCache.remote, active);
  }

  async function loop(store: RecordStore, code: string, epoch: number): Promise<SyncOutcome> {
    let outcome: SyncOutcome;
    try {
      do {
        again = false;
        outcome = await once(store, code, epoch);
        if (epoch === generation && selected === code) {
          failures = 0;
          nextRetryAt = 0;
          // ポイント表示などを、60秒待たずにすぐ更新させる。
          notifySynced();
        }
      } while (again && epoch === generation && selected === code);
      return outcome;
    } catch (error) {
      if (epoch === generation && selected === code) {
        failures += 1;
        nextRetryAt = now() + Math.min(300000, 15000 * 2 ** Math.min(failures, 4));
        scheduleRetry(store, code);
      }
      throw error;
    }
  }

  /**
   * 解答を送り、ほかの端末の解答を受け取る。
   * 同じグループで実行中なら、終わったあとにもう一度同期してから返す。
   * 別のグループ・停止後の呼び出しは、何も送らずに返す。
   */
  function run(store: RecordStore, code: string, onMerged: () => void = () => {}, options: SyncOptions = {}): Promise<SyncOutcome> {
    if (selected === undefined) selected = code;
    if (selected !== code) return Promise.resolve({ received: 0, sent: 0 });
    latestOnMerged = onMerged;
    if (running && running.code === code && running.generation === generation) {
      again = true;
      return running.promise;
    }
    if (options.force) {
      nextRetryAt = 0;
      clearRetry();
    } else if (now() < nextRetryAt) {
      scheduleRetry(store, code);
      return Promise.resolve({ received: 0, sent: 0 });
    }
    const epoch = generation;
    const promise = loop(store, code, epoch).finally(() => {
      if (running?.promise === promise) running = null;
    });
    running = { code, generation: epoch, promise };
    return promise;
  }

  return { run, select };
}

const runner = createSyncRunner(async () => {
  const { joinGroup, appRemote } = await import('@koten/shared/sync/group-client');
  return { joinGroup, appRemote };
});

/** 解答を送り、ほかの端末の解答を受け取る。 */
export function runSync(store: RecordStore, code: string, onMerged: () => void = () => {}, options: SyncOptions = {}): Promise<SyncOutcome> {
  return runner.run(store, code, onMerged, options);
}
