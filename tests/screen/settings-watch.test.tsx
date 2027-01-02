import { expect, test, vi } from 'vitest';
import { watchSettings } from '../../packages/shared/src/sync/client.ts';

type Snapshot = { exists: () => boolean; data: () => unknown; metadata: { fromCache: boolean } };
const mock = vi.hoisted(() => ({ options: null as unknown, next: null as null | ((snapshot: unknown) => void) }));
vi.mock('../../packages/shared/src/app-check.ts', () => ({ firebaseApp: async () => ({}), startAppCheck: async () => {}, appSyncPreview: false }));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: () => ({}), doc: () => ({}),
  onSnapshot: (_reference: unknown, options: unknown, next: (snapshot: unknown) => void) => { mock.options = options; mock.next = next; return () => {}; },
}));
const snapshot = (data: unknown, fromCache: boolean): Snapshot => ({ exists: () => data !== null, data: () => data, metadata: { fromCache } });

test('共有設定の見張り: 「設定なし」がサーバーの答えかどうかを伝え、中身が同じ設定はサーバーに確かめ終わったときだけ渡し直す', async () => {
  const seen = vi.fn();
  watchSettings('house', seen);
  await vi.waitFor(() => expect(mock.next).toBeTruthy());
  // 「設定なし」を確かめ終わった知らせは、中身が変わらないので、これを頼まないと届かない。
  expect(mock.options).toEqual({ includeMetadataChanges: true });
  mock.next!(snapshot(null, true));
  mock.next!(snapshot(null, false));
  mock.next!(snapshot({ enc: 'a' }, true));
  mock.next!(snapshot({ enc: 'a' }, false));
  mock.next!(snapshot({ enc: 'a' }, false));
  mock.next!(snapshot({ enc: 'a' }, true));
  mock.next!(snapshot({ enc: 'b' }, false));
  mock.next!(snapshot({ enc: 'a' }, false));
  expect(seen.mock.calls).toEqual([[null, false], [null, true], [{ enc: 'a' }, false], [{ enc: 'a' }, true], [{ enc: 'b' }, true], [{ enc: 'a' }, true]]);
});
