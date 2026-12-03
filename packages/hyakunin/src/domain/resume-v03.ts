import type { Session } from '@koten/shared/domain/event';
import { ENTRY_LABELS } from './entry.ts';

export type LearningDraftV03 = { kind: 'learning'; session: Session };
export type RecallDraftV03 = {
  kind: 'recall'; pool: string[]; deck: string[]; end: number; originalCount: number;
  position: number; batchSize: number; direction: 'prefix' | 'shimo';
  previewFirst: boolean; previewing: boolean;
};
export type PracticeDraftV03 = {
  kind: 'practice'; roundId: string; range: string; settings: object; level?: number;
  slots: { poemId: string; angle: number }[]; questions: string[]; committedIds: string[];
  hintIds?: string[]; images: boolean;
};
export type MissionDraftV03 = {
  kind: 'mission'; missionId: string; runId: string; curriculum: string; reading: string;
  recentIds: string[]; recoveredAt: number; recoveries: number; exam?: false;
};
export type DraftV03 = LearningDraftV03 | RecallDraftV03 | PracticeDraftV03 | MissionDraftV03;
export type ResumeJournalV03 = Readonly<{
  version: 1; revision: number; draft: DraftV03 | null;
  // Once initialized, only the explicit current learning session may be
  // offered as a legacy crash recovery. Older incomplete rows stay as history.
  activeLearningId: string | null;
}>;
const empty = (): ResumeJournalV03 => ({ version: 1, revision: 0, draft: null, activeLearningId: null });
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 240;
const poem = (v: unknown): v is string => typeof v === 'string' && /^p(?:0(?:0[1-9]|[1-9][0-9])|100)$/.test(v);
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown, max: number, check: (v: unknown) => boolean): v is string[] =>
  Array.isArray(v) && v.length <= max && v.every(check);
const unique = (v: readonly unknown[]) => new Set(v).size === v.length;
function validSession(v: unknown): v is Session {
  return object(v) && id(v.sessionId) && v.product === 'hyakunin' &&
    integer(v.from, 1, 100) && integer(v.to, v.from, 100) &&
    ['quick', 'learn', 'author', 'exam'].includes(String(v.entry)) &&
    (v.order === 'number' || v.order === 'random') && (v.seed === undefined || id(v.seed)) &&
    typeof v.startedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.startedOn) &&
    v.completed === false && integer(v.questionCount, 1, 10000);
}
export function validDraftV03(v: unknown): v is DraftV03 {
  if (!object(v)) return false;
  if (v.kind === 'learning') return validSession(v.session);
  if (v.kind === 'recall') {
    if (!list(v.pool, 100, poem) || !unique(v.pool) || !list(v.deck, 200, poem) ||
      !integer(v.end, 1, v.pool.length) || !integer(v.originalCount, 1, v.end) ||
      !integer(v.position, 0, v.deck.length - 1) || ![0, 5, 10, 20].includes(Number(v.batchSize)) ||
      typeof v.batchSize !== 'number' || (v.direction !== 'prefix' && v.direction !== 'shimo') ||
      typeof v.previewFirst !== 'boolean' || typeof v.previewing !== 'boolean' ||
      (v.previewing && v.position !== 0) || v.deck.length < v.originalCount) return false;
    const deck = v.deck;
    const originals = v.pool.slice(v.end - v.originalCount, v.end);
    const repeats = deck.slice(v.originalCount);
    return originals.every((p, i) => deck[i] === p) && unique(repeats) && repeats.every(p => originals.includes(p));
  }
  if (v.kind === 'practice') {
    if (!id(v.roundId) || !id(v.range) || !object(v.settings) ||
      !(v.level === undefined || integer(v.level, 1, 10)) ||
      !Array.isArray(v.slots) || v.slots.length < 1 || v.slots.length > 20 ||
      !v.slots.every(s => object(s) && poem(s.poemId) && integer(s.angle, 0, 359)) ||
      !list(v.questions, 20, poem) || v.questions.length !== v.slots.length ||
      !unique(v.questions) || !unique(v.slots.map(s => s.poemId)) ||
      !v.slots.every(s => (v.questions as string[]).includes(s.poemId)) ||
      !list(v.committedIds, 19, id) || v.committedIds.length >= v.questions.length ||
      !v.committedIds.every((key, i) => key === v.roundId + ':' + i) || typeof v.images !== 'boolean') return false;
    return v.hintIds === undefined || (list(v.hintIds, 20, poem) && unique(v.hintIds) &&
      v.hintIds.every(p => (v.questions as string[]).includes(p)));
  }
  if (v.kind === 'mission') return id(v.missionId) && id(v.runId) && id(v.curriculum) && id(v.reading) &&
    list(v.recentIds, 200, id) && unique(v.recentIds) && integer(v.recoveredAt, 0, v.recentIds.length) &&
    integer(v.recoveries, 0, 2) && (v.exam === undefined || v.exam === false);
  return false;
}
export function decodeResumeJournalV03(value: unknown): ResumeJournalV03 {
  if (value === undefined) return empty();
  if (!object(value) || value.version !== 1 || !integer(value.revision, 1, Number.MAX_SAFE_INTEGER) ||
    !(value.draft === null || validDraftV03(value.draft)) ||
    !(value.activeLearningId === null || id(value.activeLearningId))) throw new Error('Invalid resume journal.');
  return { version: 1, revision: value.revision, draft: value.draft, activeLearningId: value.activeLearningId };
}
/** Resolve against the current authoritative session ledger, never the
 * embedded snapshot alone. Exam answers/ordering are not durable. */
export function resolveLearningDraftV03(draft: LearningDraftV03, sessions: readonly Session[]): Session | null {
  const found = sessions.find(row => row.sessionId === draft.session.sessionId && row.product === 'hyakunin');
  if (!validSession(found) || found.entry === 'exam') return null;
  const original = draft.session;
  return found.entry === original.entry && found.from === original.from && found.to === original.to &&
    found.order === original.order && found.seed === original.seed && found.startedOn === original.startedOn &&
    found.questionCount === original.questionCount ? found : null;
}
export function offerResumeV03(journal: ResumeJournalV03, last: Session | null): DraftV03 | null {
  if (journal.draft) return journal.draft;
  if (!validSession(last) || last.entry === 'exam') return null;
  return journal.revision === 0 || journal.activeLearningId === last.sessionId ? { kind: 'learning', session: last } : null;
}
export type ResumeChangeV03 =
  | { kind: 'suspend'; draft: DraftV03 }
  | { kind: 'activate'; learningId: string | null }
  | { kind: 'end' | 'reset' };
export function nextResumeJournalV03(current: ResumeJournalV03, change: ResumeChangeV03): ResumeJournalV03 {
  const revision = current.revision + 1;
  if (!Number.isSafeInteger(revision)) throw new Error('Resume revision exhausted.');
  if (change.kind === 'suspend') {
    if (!validDraftV03(change.draft)) throw new Error('Invalid resume draft.');
    return { version: 1, revision, draft: change.draft,
      activeLearningId: change.draft.kind === 'learning' ? change.draft.session.sessionId : null };
  }
  if (change.kind === 'activate' && change.learningId !== null && !id(change.learningId)) throw new Error('Invalid session ID.');
  return { version: 1, revision, draft: null, activeLearningId: change.kind === 'activate' ? change.learningId : null };
}

// This journal is deliberately outside learning-event archives, sync and
// statistics. The transaction compares the version before replacing a draft.
const DATABASE = 'koten-hyakunin-ui-resume-v03';
const STORE = 'resume';
const KEY = 'current';
function openResumeDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let rejected = false;
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onerror = () => reject(request.error ?? new Error('Resume storage unavailable.'));
    request.onblocked = () => { rejected = true; reject(new Error('Resume storage blocked.')); };
    request.onsuccess = () => {
      if (rejected) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}
export async function readResumeJournalV03(): Promise<ResumeJournalV03> {
  const db = await openResumeDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(KEY);
      tx.oncomplete = () => {
        try { resolve(decodeResumeJournalV03(request.result)); }
        catch (error) { reject(error); }
      };
      tx.onabort = () => reject(tx.error ?? new Error('Resume read failed.'));
    });
  } finally { db.close(); }
}
export async function commitResumeJournalV03(expectedRevision: number, change: ResumeChangeV03): Promise<ResumeJournalV03> {
  const db = await openResumeDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const request = store.get(KEY);
      let next: ResumeJournalV03;
      let reason: unknown;
      request.onsuccess = () => {
        try {
          const current = decodeResumeJournalV03(request.result);
          if (current.revision !== expectedRevision) throw new Error('Resume changed in another tab.');
          next = nextResumeJournalV03(current, change);
          store.put(next, KEY);
        } catch (error) { reason = error; tx.abort(); }
      };
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(reason ?? tx.error ?? new Error('Resume write failed.'));
    });
  } finally { db.close(); }
}

export type ResumeCommitV03 = (revision: number, change: ResumeChangeV03) => Promise<ResumeJournalV03>;
export type PreparedStartV03 = { learningId: string | null; activate: () => void };

/** Prepare assets/data before discarding the old continuation. The caller's
 * prepare may save a new Session only after legacy recovery has been pinned.
 * activate is synchronous state assignment, not loading, I/O or clock start.
 * A stale revision must never be retried by blindly using a newer revision. */
export async function startWithResumeGateV03(
  journal: ResumeJournalV03, legacy: Session | null, confirmed: boolean,
  prepare: () => Promise<PreparedStartV03>, commit: ResumeCommitV03 = commitResumeJournalV03,
): Promise<ResumeJournalV03> {
  const old = offerResumeV03(journal, legacy);
  if (old && !confirmed) throw new Error('Confirmation required before replacing a continuation.');
  // Pin an older, implicit last-session offer so even a failed new Session
  // write cannot silently replace it.
  let current = journal;
  if (old && !current.draft) current = await commit(current.revision, { kind: 'suspend', draft: old });
  const prepared = await prepare();
  const next = await commit(current.revision, { kind: 'activate', learningId: prepared.learningId });
  try { prepared.activate(); }
  catch (error) {
    // Restore only if we still own that exact revision.
    await commit(next.revision, old ? { kind: 'suspend', draft: old } : { kind: 'end' });
    throw error;
  }
  return next;
}

/** ホームの再開案内：種類（暗唱／かるた／ミッション）・学習項目（番号など）の2段。「とりあえず始める」は種類に使わない。 */
export function describeResumeV03(draft: DraftV03, remainingLearning?: number, missionTitle?: string): { mode: string; detail: string } {
  switch (draft.kind) {
    case 'learning': {
      const label = draft.session.entry === 'quick' ? '' : ENTRY_LABELS[draft.session.entry] + '・';
      return { mode: '暗唱', detail: label + draft.session.from + '〜' + draft.session.to + '番' +
        (remainingLearning === undefined ? '' : '・あと' + remainingLearning + '首') };
    }
    case 'recall': return { mode: 'かるた', detail: '決まり字の暗記・残り' + (draft.deck.length - draft.position) + '首' };
    case 'practice': return { mode: 'かるた', detail: '札取り・残り' + (draft.questions.length - draft.committedIds.length) + '問' };
    case 'mission': return { mode: '決まり字の習得', detail: missionTitle ?? '未完了の課題' };
  }
}
