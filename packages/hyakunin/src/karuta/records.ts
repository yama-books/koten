import { acquisitionStages, isLevel, readSettings, type AcquisitionStage, type Attempt, type Settings } from './engine.ts';

import { validStudySummary } from './study-support.ts';

const SETTINGS = 'koten-hyakunin-karuta-settings-v1';
const DATABASE = 'koten-hyakunin-karuta-preview';

export type PracticeRecord = Attempt & { settings: Settings; range: string };
export type RecallRecord = {
  id: string;
  poemId: string;
  direction: 'prefix' | 'shimo';
  rating: 'again' | 'hard' | 'known';
  date: string;
};

export function loadSettings(): Settings {
  try { return readSettings(JSON.parse(localStorage.getItem(SETTINGS) ?? 'null')); }
  catch { return readSettings(null); }
}

export function saveSettings(settings: Settings): boolean {
  try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); return true; }
  catch { return false; }
}

function openRecords(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('practice', { keyPath: 'id' });
      request.result.createObjectStore('recall', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Record database is blocked.'));
  });
}

function putNew(store: IDBObjectStore, record: PracticeRecord | RecallRecord) {
  const prior = store.get(record.id);
  prior.onsuccess = () => {
    if (prior.result === undefined) store.add(record);
    else if (JSON.stringify(prior.result) !== JSON.stringify(record)) store.transaction.abort();
  };
}

/** 保存できたら知らせる。歌の習熟度（かるたの補助を含む）を読み直すのに使う（APP-007）。 */
const announceSaved = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('koten:karuta-saved')); };

export async function writeRecord(store: 'practice' | 'recall', record: PracticeRecord | RecallRecord): Promise<void> {
  const database = await openRecords();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(store, 'readwrite');
      tx.oncomplete = () => { resolve(); announceSaved(); };
      tx.onabort = () => reject(tx.error ?? new Error('Record write failed.'));
      putNew(tx.objectStore(store), record);
    });
  } finally { database.close(); }
}

export async function readRecords(): Promise<{ practice: PracticeRecord[]; recall: RecallRecord[] }> {
  const database = await openRecords();
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall'], 'readonly');
      const practice = tx.objectStore('practice').getAll();
      const recall = tx.objectStore('recall').getAll();
      tx.oncomplete = () => resolve({
        practice: practice.result.filter(record => record?.settings?.cardClue !== undefined),
        recall: recall.result,
      });
      tx.onabort = () => reject(tx.error ?? new Error('Record read failed.'));
    });
  } finally { database.close(); }
}

type ArchiveRecords = { practice: PracticeRecord[]; recall: RecallRecord[] };
const FORMAT = 'koten-hyakunin-karuta-preview';
const VERSION = 4;
const MAX_RECORDS = 50_000;
export const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;

export function archiveText(records: ArchiveRecords): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, practice: records.practice, recall: records.recall });
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isPoem = (value: unknown): value is string => typeof value === 'string' && /^p(?:0(?:0[1-9]|[1-9][0-9])|100)$/.test(value);
const isDate = (value: unknown): value is string => typeof value === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(value);
const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const isTime = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

function invalid(): never { throw new TypeError('Invalid karuta archive.'); }

function isAcquisitionStage(value: unknown): value is AcquisitionStage {
  return acquisitionStages.some(stage => stage === value);
}

function parsePractice(row: unknown): PracticeRecord {
  if (!isObject(row)) return invalid();
  const { id, roundId, poemId, ordinal, outcome, mistakes, firstCorrect, shown, readable,
    fixedLength, fieldLength, remaining, elapsed, afterPrefix, date, settings, range, level, usedHint,
    acquiredAt, lowerStartedBy, roundSize, rated, clearedWith, studySupport } = row;
  if (studySupport !== undefined && (!validStudySummary(studySupport) || (rated === true && !studySupport.eligible))) return invalid();
  if (!isId(roundId) || !isPoem(poemId) || !isInt(ordinal, 0, 19) || id !== roundId + ':' + ordinal ||
    (outcome !== 'taken' && outcome !== 'timeout' && outcome !== 'skipped' && outcome !== 'aborted' && outcome !== 'revealed') ||
    !isInt(mistakes, 0, Number.MAX_SAFE_INTEGER) || firstCorrect !== (outcome === 'taken' && mistakes === 0) ||
    !isInt(shown, 0, 100) || (readable !== undefined && !isInt(readable, 0, shown)) || !isInt(fixedLength, 1, 100) ||
    (fieldLength !== null && !isInt(fieldLength, 1, fixedLength)) || !isInt(remaining, 1, 20) ||
    (level !== undefined && !isLevel(level)) ||
    (usedHint !== undefined && (usedHint !== true || level === undefined || elapsed !== null || afterPrefix !== null)) ||
    !isTime(elapsed) || !isTime(afterPrefix) || !isDate(date) || !isObject(settings) ||
    typeof range !== 'string' || !/^(all|selection|[1-6]|(?:[1-9][0-9]?|100)-(?:[1-9][0-9]?|100))$/.test(range)) return invalid();

  if (level === undefined) {
    if (acquiredAt !== undefined || lowerStartedBy !== undefined || roundSize !== undefined ||
      rated !== undefined || clearedWith !== undefined || outcome === 'revealed') return invalid();
  } else {
    if (!isAcquisitionStage(acquiredAt) ||
      (acquiredAt === 'none') !== (outcome !== 'taken') ||
      (lowerStartedBy !== undefined && lowerStartedBy !== 'manual' && lowerStartedBy !== 'automatic') ||
      (usedHint === true) !== (lowerStartedBy !== undefined) ||
      ((acquiredAt === 'lower' || acquiredAt === 'complete') && !lowerStartedBy) ||
      ((acquiredAt === 'upper' || acquiredAt === 'waiting') && lowerStartedBy !== undefined) ||
      (outcome === 'revealed' && !lowerStartedBy) ||
      !isInt(roundSize, 1, 20) || roundSize !== ordinal + remaining ||
      (rated !== undefined && rated !== true) ||
      (clearedWith !== undefined && (!isId(clearedWith) || clearedWith === roundId || rated !== true ||
        remaining !== 1 || outcome === 'aborted'))) return invalid();
  }

  const config = readSettings(settings, acquiredAt !== undefined);
  if (Object.keys(settings).length !== Object.keys(config).length ||
    Object.entries(config).some(([key, value]) => settings[key] !== value)) return invalid();

  return { id, roundId, poemId, ordinal, outcome, mistakes, firstCorrect, shown,
    ...(typeof readable === 'number' && { readable }), fixedLength,
    fieldLength, remaining, elapsed, afterPrefix, date,
    ...(isLevel(level) && { level }),
    ...(studySupport !== undefined && { studySupport }),
    ...(usedHint === true && { usedHint }),
    ...(isAcquisitionStage(acquiredAt) && {
      acquiredAt,
      ...((lowerStartedBy === 'manual' || lowerStartedBy === 'automatic') && { lowerStartedBy }),
      roundSize: roundSize as number,
      ...(rated === true && { rated }),
      ...(typeof clearedWith === 'string' && { clearedWith }),
    }),
    settings: config, range };
}

function parseRecall(row: unknown): RecallRecord {
  if (!isObject(row)) return invalid();
  const { id, poemId, direction, rating, date } = row;
  if (!isId(id) || !isPoem(poemId) || !isDate(date) || (direction !== 'prefix' && direction !== 'shimo') ||
    (rating !== 'again' && rating !== 'hard' && rating !== 'known')) return invalid();
  return { id, poemId, direction, rating, date };
}

export function parseArchive(text: string): ArchiveRecords {
  const decoded: unknown = JSON.parse(text);
  if (!isObject(decoded) || decoded.format !== FORMAT || (decoded.version !== 2 && decoded.version !== 3 && decoded.version !== VERSION) ||
    !Array.isArray(decoded.practice) || !Array.isArray(decoded.recall) ||
    decoded.practice.length > MAX_RECORDS || decoded.recall.length > MAX_RECORDS) return invalid();
  return { practice: decoded.practice.map(parsePractice), recall: decoded.recall.map(parseRecall) };
}

/**
 * 同期で届いた記録を足す（2026-12-04）。形の合わない行は捨て、同じ ID が既にあれば手元を残す。
 * ファイルの読み込みと違い、1 行の衝突で全体を止めない。足した件数を返す。
 */
export async function mergeSyncedRecords(practiceRows: readonly unknown[], recallRows: readonly unknown[]): Promise<number> {
  const valid = <T extends { id: string },>(rows: readonly unknown[], parse: (row: unknown) => T): T[] =>
    [...new Map(rows.flatMap(row => { try { const value = parse(row); return [[value.id, value] as const]; } catch { return []; } })).values()];
  const practice = valid(practiceRows, parsePractice), recall = valid(recallRows, parseRecall);
  if (!practice.length && !recall.length) return 0;
  const database = await openRecords();
  let added = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Record merge failed.'));
      const put = (store: IDBObjectStore, row: PracticeRecord | RecallRecord) => {
        const prior = store.getKey(row.id);
        prior.onsuccess = () => { if (prior.result === undefined) { store.add(row); added++; } };
      };
      for (const row of practice) put(tx.objectStore('practice'), row);
      for (const row of recall) put(tx.objectStore('recall'), row);
    });
  } finally { database.close(); }
  if (added) announceSaved();
  return added;
}

export async function importArchive(text: string): Promise<void> {
  const { practice, recall } = parseArchive(text);
  const database = await openRecords();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Conflicting record ID.'));
      for (const row of practice) putNew(tx.objectStore('practice'), row);
      for (const row of recall) putNew(tx.objectStore('recall'), row);
    });
  } finally { database.close(); }
}
