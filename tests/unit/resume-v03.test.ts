import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Session } from '../../packages/shared/src/domain/event.ts';
import { describeResumeV03, decodeResumeJournalV03, nextResumeJournalV03, offerResumeV03, resolveLearningDraftV03, startWithResumeGateV03, validDraftV03, type RecallDraftV03, type ResumeJournalV03, type ResumeCommitV03 } from '../../packages/hyakunin/src/domain/resume-v03.ts';

const session: Session = { sessionId: 's1', product: 'hyakunin', entry: 'quick', from: 1, to: 20,
  order: 'number', seed: 'seed', startedOn: '2026-11-30', completed: false, questionCount: 8 };
const draft: RecallDraftV03 = { kind: 'recall', pool: ['p001','p002'], deck: ['p001','p002','p001'],
  end: 2, originalCount: 2, position: 1, batchSize: 5, direction: 'prefix', previewFirst: false, previewing: false };

test('legacy migration and explicit end do not turn an old session into a completed one', () => {
  const initial = decodeResumeJournalV03(undefined);
  assert.deepEqual(offerResumeV03(initial, session), { kind: 'learning', session });
  const ended = nextResumeJournalV03(initial, { kind: 'end' });
  assert.equal(offerResumeV03(ended, session), null);
  assert.equal(session.completed, false);
  const active = nextResumeJournalV03(ended, { kind: 'activate', learningId: 's2' });
  assert.equal(offerResumeV03(active, session), null);
  assert.equal(offerResumeV03(active, { ...session, sessionId: 's2' })?.kind, 'learning');
});
test('canonical ledger rejects completed, missing, altered and exam sessions', () => {
  const learning = { kind: 'learning' as const, session };
  assert.equal(resolveLearningDraftV03(learning, [session]), session);
  assert.equal(resolveLearningDraftV03(learning, []), null);
  assert.equal(resolveLearningDraftV03(learning, [{ ...session, completed: true }]), null);
  assert.equal(resolveLearningDraftV03(learning, [{ ...session, seed: 'changed' }]), null);
  const exam = { ...session, entry: 'exam' as const };
  assert.equal(resolveLearningDraftV03({ kind: 'learning', session: exam }, [exam]), null);
  assert.equal(offerResumeV03(decodeResumeJournalV03(undefined), exam), null);
});
test('recall preserves queue and rejects unknown poem IDs and excessive repetitions', () => {
  assert.equal(validDraftV03(draft), true);
  assert.equal(validDraftV03({ ...draft, deck: ['p001','p002','p001','p001'] }), false);
  assert.equal(validDraftV03({ ...draft, pool: ['p000','p002'] }), false);
  assert.equal(validDraftV03({ ...draft, position: 3 }), false);
  assert.equal(validDraftV03({ ...draft, previewing: true }), false);
});
test('corrupt or future journal never masquerades as an empty journal', () => {
  assert.throws(() => decodeResumeJournalV03({ version: 2, revision: 1, draft: null, activeLearningId: null }));
  assert.throws(() => decodeResumeJournalV03({ version: 1, revision: 1, draft: { ...draft, position: 99 }, activeLearningId: null }));
});
function memory(initial: ResumeJournalV03) {
  let current = initial;
  const commit: ResumeCommitV03 = async (revision, change) => {
    if (revision !== current.revision) throw new Error('stale');
    current = nextResumeJournalV03(current, change);
    return current;
  };
  return { commit, get: () => current };
}
test('new start requires confirmation, pins legacy draft and preserves it on prepare failure', async () => {
  const store = memory(decodeResumeJournalV03(undefined));
  let prepared = false;
  await assert.rejects(startWithResumeGateV03(store.get(), session, false, async () => {
    prepared = true; return { learningId: 'new', activate: () => {} };
  }, store.commit));
  assert.equal(prepared, false);
  await assert.rejects(startWithResumeGateV03(store.get(), session, true, async () => { throw new Error('load'); }, store.commit));
  assert.deepEqual(store.get().draft, { kind: 'learning', session });
});
test('replacement clears only after prepare, never activates on a stale revision', async () => {
  const store = memory(nextResumeJournalV03(decodeResumeJournalV03(undefined), { kind: 'suspend', draft }));
  const prior = store.get();
  let active = false;
  await assert.rejects(startWithResumeGateV03(prior, null, true, async () => {
    await store.commit(prior.revision, { kind: 'suspend', draft: { ...draft, position: 2 } });
    return { learningId: null, activate: () => { active = true; } };
  }, store.commit));
  assert.equal(active, false);
  assert.equal((store.get().draft as RecallDraftV03).position, 2);
  const next = await startWithResumeGateV03(store.get(), null, true, async () => ({
    learningId: 'new', activate: () => { active = true; },
  }), store.commit);
  assert.equal(active, true);
  assert.equal(next.draft, null);
  assert.equal(next.activeLearningId, 'new');
});
test('activation failure restores the draft if no concurrent change occurred', async () => {
  const store = memory(nextResumeJournalV03(decodeResumeJournalV03(undefined), { kind: 'suspend', draft }));
  await assert.rejects(startWithResumeGateV03(store.get(), null, true, async () => ({
    learningId: null, activate: () => { throw new Error('activation'); },
  }), store.commit));
  assert.deepEqual(store.get().draft, draft);
});

test('resume offer uses the canonical quick-start label', () => {
  assert.equal(describeResumeV03({ kind: 'learning', session }, 12).mode, '暗唱');
  assert.equal(describeResumeV03({ kind: 'learning', session }, 12).detail, '1〜20番・あと12首');
});
