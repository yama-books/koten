import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportBackupV03, previewBackupV03, commitBackupV03, type BackupAdaptersV03 } from '../../packages/hyakunin/src/domain/record-backup-v03.ts';

function fixture(fail = false) {
  const writes: string[] = [];
  const make = (name: string, data: object) => ({
    async export() { return JSON.stringify(data); },
    async prepare(text: string) {
      assert.deepEqual(JSON.parse(text), data);
      return { count: 1, async commit() { if (fail && name === 'karuta') throw Error('disk'); writes.push(name); } };
    },
  });
  const adapters: BackupAdaptersV03 = {
    learning: make('learning', { schemaVersion: 1 }),
    karuta: make('karuta', { format: 'koten-hyakunin-karuta-preview' }),
    mission: make('mission', { format: 'koten-hyakunin-tomofuda' }),
  };
  return { adapters, writes };
}
test('one envelope, all sections validated before writes; legacy files are accepted', async () => {
  const { adapters, writes } = fixture();
  const text = await exportBackupV03(adapters, '2026-11-30');
  const plan = await previewBackupV03(text, adapters);
  assert.equal(plan.length, 3); assert.deepEqual(writes, []);
  assert.equal((await commitBackupV03(plan)).ok, true);
  assert.deepEqual(writes, ['learning', 'karuta', 'mission']);
  assert.equal((await previewBackupV03('{"schemaVersion":1}', adapters))[0].section, 'learning');
  assert.equal((await previewBackupV03('{"format":"koten-hyakunin-karuta-preview"}', adapters))[0].section, 'karuta');
});
test('unknown version, malformed section and unavailable limited sections do not write', async () => {
  const { adapters, writes } = fixture();
  const text = await exportBackupV03(adapters, '2026-11-30');
  await assert.rejects(previewBackupV03(text, { learning: adapters.learning }));
  await assert.rejects(previewBackupV03(text.replace('"schemaVersion":1', '"schemaVersion":2'), adapters));
  await assert.rejects(previewBackupV03(text.replace('koten-hyakunin-tomofuda', 'invalid'), adapters));
  assert.deepEqual(writes, []);
});
test('partial failure reports completed, failed and unattempted sections', async () => {
  const { adapters, writes } = fixture(true);
  const plan = await previewBackupV03(await exportBackupV03(adapters, '2026-11-30'), adapters);
  assert.deepEqual(await commitBackupV03(plan), { ok: false, completed: ['learning'], failed: 'karuta', remaining: ['mission'] });
  assert.deepEqual(writes, ['learning']);
});
