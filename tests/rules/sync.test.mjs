import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, updateDoc, deleteDoc, setLogLevel } from 'firebase/firestore';

setLogLevel('silent');

const projectId = 'demo-koten-rules';
let env;
const houseId = 'a'.repeat(64);
const otherHouseId = 'b'.repeat(64);
const db = () => env.authenticatedContext('client').firestore();
const cipher = (n = 1) => `enc:${'A'.repeat(n)}`;

before(async () => { env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8088, rules: (await fs.readFile('../../firebase/firestore.rules', 'utf8')) } }); });
beforeEach(async () => { await env.clearFirestore(); });
after(async () => { await env.cleanup(); });

test('S-1 creating an event document with a ciphertext payload succeeds', async () =>
  assertSucceeds(setDoc(doc(db(), 'households', houseId, 'events', 'evt-1'), { enc: cipher() })));

test('S-2 creating a session/report document with a ciphertext payload succeeds', async () => {
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'sessions', 's-1'), { enc: cipher() }));
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'reports', 'r-1'), { enc: cipher() }));
});

test('S-3 creating with a non-ciphertext payload is rejected', async () =>
  assertFails(setDoc(doc(db(), 'households', houseId, 'events', 'evt-2'), { enc: 'plain-text' })));

test('S-4 creating with extra fields is rejected', async () =>
  assertFails(setDoc(doc(db(), 'households', houseId, 'events', 'evt-3'), { enc: cipher(), extra: 1 })));

test('S-5 overwriting an existing record document is rejected (create only)', async () => {
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'events', 'evt-4'), { enc: cipher() }));
  await assertFails(setDoc(doc(db(), 'households', houseId, 'events', 'evt-4'), { enc: cipher(2) }));
});

test('S-6 event update is rejected; session completion update succeeds', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'households', houseId, 'events', 'evt-5'), { enc: cipher() }));
  await assertFails(updateDoc(doc(db(), 'households', houseId, 'events', 'evt-5'), { enc: cipher(2) }));
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'sessions', 's-complete'), { enc: cipher() }));
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'sessions', 's-complete'), { enc: cipher(2) }));
});

// 2026-09-22: 削除を許した。**拒んでいた間は、端末から消しても購読が取り戻していた**
// （利用者が「消しました」と出るのに消えないのを踏んだ）。
// 合言葉を知っている者だけが houseId を作れるので、読み書きと同じ信頼の境目である。
test('S-6b records can be deleted so that erasing on a device sticks', async () => {
  for (const kind of ['events', 'sessions', 'reports']) {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'households', houseId, kind, 'del-1'), { enc: cipher() }));
    await assertSucceeds(deleteDoc(doc(db(), 'households', houseId, kind, 'del-1')));
  }
});

// 2026-12-20: CPU 対戦の戦績も同期する。作る・読む・消すだけで、上書きはしない。
test('S-6d CPU battle records (karutaBattle) can be created, read and deleted but not overwritten', async () => {
  const battle = doc(db(), 'households', houseId, 'karutaBattle', 'battle-1');
  await assertSucceeds(setDoc(battle, { enc: cipher() }));
  await assertSucceeds(getDoc(battle));
  await assertSucceeds(getDocs(collection(db(), 'households', houseId, 'karutaBattle')));
  await assertFails(setDoc(battle, { enc: cipher(2) }));
  await assertFails(setDoc(doc(db(), 'households', houseId, 'karutaBattle', 'battle-2'), { enc: 'plain-text' }));
  await assertSucceeds(deleteDoc(battle));
});

test('S-6c the settings document still cannot be deleted', async () => {
  // 設定の文書は同期グループそのものである。記録を消しても group は残す。
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'households', houseId, 'settings', 'current'), { enc: cipher() }));
  await assertFails(deleteDoc(doc(db(), 'households', houseId, 'settings', 'current')));
});

test('S-7 get and list on a record collection succeed', async () => {
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'events', 'evt-6'), { enc: cipher() }));
  await assertSucceeds(getDoc(doc(db(), 'households', houseId, 'events', 'evt-6')));
  const snapshot = await assertSucceeds(getDocs(collection(db(), 'households', houseId, 'events')));
  assert.equal(snapshot.size, 1);
});

test('S-8 settings/current can be created and overwritten (last write wins)', async () => {
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'settings', 'current'), { enc: cipher() }));
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'settings', 'current'), { enc: cipher(2) }));
});

test('S-9 a settings document id other than "current" is rejected', async () =>
  assertFails(setDoc(doc(db(), 'households', houseId, 'settings', 'other'), { enc: cipher() })));

test("S-10 access under a different houseId does not see the first household's data", async () => {
  await assertSucceeds(setDoc(doc(db(), 'households', houseId, 'events', 'evt-7'), { enc: cipher() }));
  const snap = await getDoc(doc(db(), 'households', otherHouseId, 'events', 'evt-7'));
  assert.equal(snap.exists(), false);
});
