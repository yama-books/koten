import { makePairingCode, normalizeCode } from '@koten/shared/sync/crypto';
import { savedGroup, saveGroup } from '@koten/shared/sync/group-store';
import { isPairingCode } from '@koten/shared/sync/pairing';
import { makePortableInvite, readPortableInvite } from '@koten/shared/sync/portable-invite';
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

function persistSyncCode(code: string): void {
  const store = storage();
  if (!store) throw new Error('この端末に設定を保存できませんでした。');
  saveGroup(store, code, discoveredSyncCode());
  store.setItem(SYNC_SELECTION_KEY, normalizeCode(code));
}

export function clearSyncCode(): void {
  storage()?.removeItem(SYNC_SELECTION_KEY);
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

let running: Promise<{ received: number; sent: number }> | null = null;

/** 解答を送り、ほかの端末の解答を受け取る。重なった呼び出しは1つにまとめる。 */
export function runSync(store: RecordStore, code: string, onMerged: () => void = () => {}): Promise<{ received: number; sent: number }> {
  running ??= runSyncOnce(store, code, onMerged).finally(() => { running = null; });
  return running;
}

async function runSyncOnce(store: RecordStore, code: string, onMerged: () => void): Promise<{ received: number; sent: number }> {
  const [{ joinGroup, appRemote }, { syncApp }] = await Promise.all([
    import('@koten/shared/sync/group-client'),
    import('@koten/shared/sync/app-engine'),
  ]);
  await joinGroup(code);
  const remote = await appRemote(code, 'kanazukai');
  return syncApp('kanazukai', code, createSyncAdapter(store, onMerged), remote);
}
