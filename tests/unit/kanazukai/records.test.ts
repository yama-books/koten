import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Word } from '../../../packages/kanazukai/src/data/schema.ts';
import { buildEvent } from '../../../packages/kanazukai/src/domain/practice.ts';
import { createDatabaseStore, createMemoryStore, KANA_DATABASE, openRecordStore, type RecordStore } from '../../../packages/kanazukai/src/storage/records.ts';
import { createSyncAdapter } from '../../../packages/kanazukai/src/storage/sync-adapter.ts';
import { openDatabase } from '../../../packages/shared/src/storage/db.ts';
import { databaseName } from '../../../packages/shared/src/storage/schema.ts';
import { syncApp, type AppAdapter } from '../../../packages/shared/src/sync/app-engine.ts';
import { createFakeDatabase } from '../sync/fake-database.ts';

const words = JSON.parse(readFileSync('packages/kanazukai/src/data/generated/words.json', 'utf8')) as Word[];
const event = (order: number, word = words[0]!) => buildEvent({ word, sessionId: 's1', eventId: `2026-12-26-${String(order).padStart(5, '0')}-x`, localDate: '2026-12-26', dataVersion: 1, hintsUsed: 0, repeat: false, result: 'correct' });
const session = { sessionId: 's1', product: 'kanazukai' as const, from: 0, to: 0, entry: 'quick' as const, order: 'random' as const, startedOn: '2026-12-26', completed: true, questionCount: 10 };
const report = { reportId: 'r1', product: 'kanazukai' as const, poemId: 'k0001', kind: 'other' as const, createdOn: '2026-12-26', status: 'local' as const };

test('保存領域は百人一首と別の名前で開き、既定の名前は変えない', async () => {
  const names: string[] = [];
  const factory = { open: (name: string) => { names.push(name); throw new Error('stop'); } } as unknown as IDBFactory;
  await openDatabase(factory);
  const store = await openRecordStore(factory);
  assert.deepEqual(names, [databaseName, KANA_DATABASE]);
  assert.notEqual(databaseName, KANA_DATABASE);
  assert.equal(store.persistent, false);
});

for (const [name, create] of [['IndexedDB', () => createDatabaseStore(createFakeDatabase())], ['一時保存', createMemoryStore]] as const) {
  test(`${name}: 書き出したものを読み込むと、今ある記録を残したまま足りない分だけ増える`, async () => {
    const source: RecordStore = create();
    for (const order of [1, 2]) assert.equal(await source.appendEvent(event(order)), true);
    await source.saveSession(session); await source.saveReport(report);
    const exported = (await source.exportRecords('2026-12-26'))!;
    assert.deepEqual(exported.summary.counts, { sessions: 1, events: 2, reports: 1 });

    const target: RecordStore = create();
    await target.appendEvent(event(2)); await target.appendEvent(event(3));
    const preview = target.previewImport(exported.text);
    assert.ok(preview.ok);
    assert.equal((await target.listEvents()).length, 2, '確認するまで書かない');
    assert.equal(await target.commitImport(preview.plan), 1);
    assert.equal(await target.commitImport(preview.plan), 0, '2回読み込んでも増えない');
    assert.equal((await target.listEvents()).length, 3);
  });

  test(`${name}: 初期化は件数を示してから、解答・回・報告を消す`, async () => {
    const store: RecordStore = create();
    await store.appendEvent(event(1)); await store.saveSession(session); await store.saveReport(report);
    const counts = (await store.previewReset())!;
    assert.deepEqual([counts.events, counts.sessions, counts.reports], [1, 1, 1]);
    assert.equal((await store.listEvents()).length, 1);
    await store.commitReset(counts);
    assert.deepEqual([(await store.listEvents()).length, (await store.listReports()).length], [0, 0]);
  });
}

test('読み込み: 別のアプリの記録と、壊れた記録を断る', async () => {
  const store = createMemoryStore();
  await store.appendEvent(event(1));
  const { text } = (await store.exportRecords('2026-12-26'))!;
  assert.equal(store.previewImport(text.replaceAll('"kanazukai"', '"hyakunin"')).ok, false);
  assert.equal(store.previewImport(text.replace('"effectiveMethod": "free-input"', '"effectiveMethod": "unknown"')).ok, false);
  assert.equal(store.previewImport(text.replace('"localDate": "2026-12-26"', '"localDate": "きょう"')).ok, false);
  assert.equal(store.previewImport('{').ok, false);
});

test('同期: 2台の端末の解答が、共有の同期処理を通してそろう', async () => {
  const cloud = new Map<string, string>();
  const remote = { list: async () => [...cloud].map(([id, enc]) => ({ id, enc })), put: async (id: string, enc: string) => { cloud.set(id, enc); } };
  const [first, second] = [createDatabaseStore(createFakeDatabase()), createDatabaseStore(createFakeDatabase())];
  await first.appendEvent(event(1)); await second.appendEvent(event(2, words[1]));
  // アプリ名「kanazukai」を同期側の一覧へ足すのは接続作業で行うため、試験では型だけを合わせる。
  const run = (store: RecordStore) => { const adapter: AppAdapter = createSyncAdapter(store); return syncApp('kanazukai' as never, 'ABCDEFGHJKMNPQRSTUVW', adapter, remote); };
  assert.deepEqual(await run(first), { received: 0, sent: 1 });
  assert.deepEqual(await run(second), { received: 1, sent: 1 });
  assert.deepEqual(await run(first), { received: 2, sent: 0 });
  const ids = async (store: RecordStore) => (await store.listEvents()).map(({ eventId }) => eventId).sort();
  assert.deepEqual(await ids(first), await ids(second));
  assert.equal((await ids(first)).length, 2);
});

test('同期: 種類や番号の合わない記録は1件も書かず、途中で止めたときも書かない', async () => {
  const store = createMemoryStore();
  const adapter = createSyncAdapter(store);
  const good = { id: event(1).eventId, type: 'answer', value: event(1) };
  await assert.rejects(adapter.merge([good, { ...good, id: 'other' }]));
  await assert.rejects(adapter.merge([good, { ...good, type: 'card' }]));
  await adapter.merge([good], () => false);
  assert.equal((await store.listEvents()).length, 0);
});
