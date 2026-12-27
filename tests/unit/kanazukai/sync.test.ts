import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Word } from '../../../packages/kanazukai/src/data/schema.ts';
import { buildEvent } from '../../../packages/kanazukai/src/domain/practice.ts';
import { createMemoryStore, type RecordStore } from '../../../packages/kanazukai/src/storage/records.ts';
import { adoptSyncCode, createSyncRunner, SYNC_SELECTION_KEY, watchSyncSelectionChange, type SyncClient } from '../../../packages/kanazukai/src/storage/sync.ts';

const words = JSON.parse(readFileSync('packages/kanazukai/src/data/generated/words.json', 'utf8')) as Word[];
const event = (order: number) => buildEvent({ word: words[0]!, sessionId: 's1', eventId: `2026-12-27-${String(order).padStart(5, '0')}-x`, localDate: '2026-12-27', dataVersion: 1, hintsUsed: 0, repeat: false, result: 'correct' });
const CODE_A = 'ABCDEFGHJKMNPQRSTUVW';
const CODE_B = 'XYZ23456789ABCDEFGHJ';

const tick = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
async function until(condition: () => boolean) {
  for (let i = 0; i < 200 && !condition(); i += 1) await tick();
  assert.ok(condition(), '条件を満たさなかった');
}

/** group-client の偽物。クラウドはコードごとに分け、送信を止めて観察できる。 */
function fakeClient() {
  const clouds = new Map<string, Map<string, string>>();
  const puts: { code: string; id: string }[] = [];
  let appRemoteCalls = 0;
  let gate: Promise<void> | null = null;
  let release: () => void = () => {};
  let failPuts = false;
  const client: SyncClient = {
    joinGroup: async () => {},
    appRemote: async (code) => {
      appRemoteCalls += 1;
      const cloud = clouds.get(code) ?? new Map<string, string>();
      clouds.set(code, cloud);
      return {
        list: async () => [...cloud].map(([id, enc]) => ({ id, enc })),
        put: async (id, enc) => {
          puts.push({ code, id });
          if (gate) await gate;
          if (failPuts) throw new Error('送信できません');
          cloud.set(id, enc);
        },
      };
    },
  };
  return {
    client,
    clouds,
    puts,
    get appRemoteCalls() { return appRemoteCalls; },
    holdPuts() { gate = new Promise<void>((resolve) => { release = resolve; }); },
    releasePuts() { gate = null; release(); },
    setFailPuts(value: boolean) { failPuts = value; },
  };
}

async function storeWith(count: number): Promise<RecordStore> {
  const store = createMemoryStore();
  for (let order = 1; order <= count; order += 1) await store.appendEvent(event(order));
  return store;
}

test('同期: 止めたあとは新しい送信を始めない（送信中の1件だけ進む）', async () => {
  const fake = fakeClient();
  const runner = createSyncRunner(async () => fake.client);
  const store = await storeWith(3);
  fake.holdPuts();
  const running = runner.run(store, CODE_A);
  await until(() => fake.puts.length === 1);
  runner.select(null);
  fake.releasePuts();
  assert.deepEqual(await running, { received: 0, sent: 1 });
  assert.equal(fake.puts.length, 1, '止めたあとに送り続けていない');
  assert.equal(fake.clouds.get(CODE_A)?.size, 1);
  // 停止後の呼び出しも送らない。
  assert.deepEqual(await runner.run(store, CODE_A), { received: 0, sent: 0 });
  assert.equal(fake.puts.length, 1);
});

test('同期: グループを切り替えた直後の同期は、前のグループの結果を返さない', async () => {
  const fake = fakeClient();
  const runner = createSyncRunner(async () => fake.client);
  const store = await storeWith(2);
  fake.holdPuts();
  const before = runner.run(store, CODE_A);
  await until(() => fake.puts.length === 1);
  runner.select(CODE_B);
  fake.releasePuts();
  const after = await runner.run(store, CODE_B);
  assert.deepEqual(after, { received: 0, sent: 2 }, '新しいグループへ全件送る');
  assert.deepEqual(await before, { received: 0, sent: 1 }, '前のグループは送信中の1件だけ');
  assert.equal(fake.clouds.get(CODE_A)?.size, 1);
  assert.equal(fake.clouds.get(CODE_B)?.size, 2);
});

test('同期: 同期中に保存した解答は、終わったあとの再同期で送る', async () => {
  const fake = fakeClient();
  let notified = 0;
  const runner = createSyncRunner(async () => fake.client, { notifySynced: () => { notified += 1; } });
  const store = await storeWith(1);
  fake.holdPuts();
  const first = runner.run(store, CODE_A);
  await until(() => fake.puts.length === 1);
  await store.appendEvent(event(2));
  const second = runner.run(store, CODE_A);
  fake.releasePuts();
  assert.deepEqual(await second, { received: 1, sent: 1 }, '再同期で2件目を送る');
  await first;
  assert.equal(fake.clouds.get(CODE_A)?.size, 2, '取りこぼしがない');
  assert.ok(notified >= 1, '同期のあとに表示更新を知らせる');
});

test('同期: 同じグループの間は appRemote を使い回す', async () => {
  const fake = fakeClient();
  const runner = createSyncRunner(async () => fake.client);
  const store = await storeWith(1);
  assert.deepEqual(await runner.run(store, CODE_A), { received: 0, sent: 1 });
  await store.appendEvent(event(2));
  assert.deepEqual(await runner.run(store, CODE_A), { received: 1, sent: 1 });
  assert.equal(fake.appRemoteCalls, 1, '解答のたびに全件を読み直さない');
  runner.select(CODE_B);
  await runner.run(store, CODE_B);
  assert.equal(fake.appRemoteCalls, 2, '切り替え後は作り直す');
});

test('同期: 失敗が続くときは間隔をあけて再試行し、force ではすぐ試す', async () => {
  const fake = fakeClient();
  let now = 1_000_000;
  const scheduled: { run: () => void; delayMs: number }[] = [];
  const runner = createSyncRunner(async () => fake.client, {
    now: () => now,
    schedule: (run, delayMs) => { scheduled.push({ run, delayMs }); return scheduled.length; },
    cancel: () => {},
  });
  const store = await storeWith(1);
  fake.setFailPuts(true);
  await assert.rejects(runner.run(store, CODE_A));
  assert.equal(fake.puts.length, 1);
  assert.equal(scheduled.length, 1, '再試行を予約する');
  assert.ok(scheduled[0]!.delayMs >= 15000, '間隔をあける');
  // 間隔の内側の呼び出しは送らない。
  assert.deepEqual(await runner.run(store, CODE_A), { received: 0, sent: 0 });
  assert.equal(fake.puts.length, 1);
  // 通信が戻ったとき（online の force）は間隔を待たずに試す。
  fake.setFailPuts(false);
  assert.deepEqual(await runner.run(store, CODE_A, () => {}, { force: true }), { received: 0, sent: 1 });
  assert.equal(fake.clouds.get(CODE_A)?.size, 1);
  now += 1;
});

test('同期: 予約した再試行が、間隔のあとに送る', async () => {
  const fake = fakeClient();
  const scheduled: { run: () => void; delayMs: number }[] = [];
  const runner = createSyncRunner(async () => fake.client, {
    schedule: (run, delayMs) => { scheduled.push({ run, delayMs }); return scheduled.length; },
    cancel: () => {},
  });
  const store = await storeWith(1);
  fake.setFailPuts(true);
  await assert.rejects(runner.run(store, CODE_A));
  fake.setFailPuts(false);
  scheduled.at(-1)!.run();
  await until(() => fake.clouds.get(CODE_A)?.size === 1);
});

test('同期: 別のタブで同期先が変わったら storage イベントで検知して知らせる', () => {
  const values = new Map<string, string>([[SYNC_SELECTION_KEY, 'abcdefghjkmnpqrs']]);
  let handler: ((event: { key: string | null }) => void) | undefined;
  const globals = globalThis as Record<string, unknown>;
  const savedLocalStorage = globals.localStorage;
  const savedWindow = globals.window;
  globals.localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  globals.window = {
    addEventListener: (_type: string, listener: typeof handler) => { handler = listener; },
    removeEventListener: () => { handler = undefined; },
  };
  try {
    adoptSyncCode('abcdefghjkmnpqrs');
    const changed: (string | null)[] = [];
    const unwatch = watchSyncSelectionChange((code) => { changed.push(code); });
    assert.ok(handler, 'storage イベントを監視する');
    // 関係ないキーの変更では知らせない。
    values.set('other', 'x');
    handler({ key: 'other' });
    assert.deepEqual(changed, []);
    // 別のタブで切り替えたら知らせる。同じ値の再通知はしない。
    values.set(SYNC_SELECTION_KEY, 'tuvwxyz23456789a');
    handler({ key: SYNC_SELECTION_KEY });
    handler({ key: SYNC_SELECTION_KEY });
    assert.deepEqual(changed, ['tuvwxyz23456789a']);
    // 別のタブで止めたら null で知らせる。
    values.delete(SYNC_SELECTION_KEY);
    handler({ key: SYNC_SELECTION_KEY });
    assert.deepEqual(changed, ['tuvwxyz23456789a', null]);
    unwatch();
    assert.equal(handler, undefined, '監視をやめたら外す');
  } finally {
    globals.localStorage = savedLocalStorage;
    globals.window = savedWindow;
  }
});
