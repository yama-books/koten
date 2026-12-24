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

/**
 * CPU 対戦の 1 回分（APP-007・2026-12-20）。終わった対戦だけを残す。
 * 性格は id と版、強さは選んだ段階と実際に戦った段階（乱入のときに違う）を持つ。
 */
export type BattleCard = { poemId: string; owner: 'me' | 'cpu' | 'none'; ms: number | null; cpuFault?: true; mistakes?: number;
  /** Which of the other CPUs took the card (1 = others[0]); left out when the first CPU took it. */
  by?: number };
/** A second or third CPU at the same table (2026-12-21). */
export type BattleRival = { id: string; v: number; fightLevel: number; intrusion?: 'up' | 'down' };
export type BattleRecord = {
  id: string; date: string; kind: 'cpu';
  level: number; fightLevel: number; intrusion?: 'up' | 'down';
  cpu: { id: string; v: number };
  /** Only when more than one CPU played; theirs and cpuFaults count every CPU. */
  others?: BattleRival[];
  mine: number; theirs: number; mistakes: number; cpuFaults: number; memorize: number;
  cards: BattleCard[];
};

/**
 * 友だちとの部屋で終わった対戦 1 回分（2026-12-22 利用者指示）。この端末の人が取った札だけを持つ。
 * CPU 対戦と同じ保存先に置き、戦績やおすすめの強さには使わない。
 */
export type RoomRecord = { id: string; date: string; kind: 'room'; people: number; cpus: number; total: number; cards: string[];
  /** 0.18.0 から残す勝ち負け（2026-12-24 利用者指示「総合戦績」）。それより前の対戦にはない。 */
  result?: 'win' | 'lose' | 'draw' };

/** 対戦で取った札を、かるた練習の記録と同じ形に並べる。取った札の数え方をここだけに置く。 */
export function battleTakes(battle: readonly BattleRecord[] = [], room: readonly RoomRecord[] = []): { poemId: string; outcome: 'taken'; date: string }[] {
  const take = (poemId: string, date: string) => ({ poemId, outcome: 'taken' as const, date });
  return [...battle.flatMap(game => game.cards.filter(card => card.owner === 'me').map(card => take(card.poemId, game.date))),
    ...room.flatMap(game => game.cards.map(poemId => take(poemId, game.date)))];
}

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
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = () => {
      const names = request.result.objectStoreNames;
      for (const name of ['practice', 'recall', 'battle']) if (!names.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Record database is blocked.'));
  });
}

type AnyRecord = PracticeRecord | RecallRecord | BattleRecord | RoomRecord;
function putNew(store: IDBObjectStore, record: AnyRecord) {
  const prior = store.get(record.id);
  prior.onsuccess = () => {
    if (prior.result === undefined) store.add(record);
    else if (JSON.stringify(prior.result) !== JSON.stringify(record)) store.transaction.abort();
  };
}

/** 保存できたら知らせる。歌の習熟度（かるたの補助を含む）を読み直すのに使う（APP-007）。 */
const announceSaved = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('koten:karuta-saved')); };

export async function writeRecord(store: 'practice' | 'recall' | 'battle', record: AnyRecord): Promise<void> {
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

export async function readRecords(): Promise<{ practice: PracticeRecord[]; recall: RecallRecord[]; battle: BattleRecord[]; room: RoomRecord[] }> {
  const database = await openRecords();
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall', 'battle'], 'readonly');
      const practice = tx.objectStore('practice').getAll();
      const recall = tx.objectStore('recall').getAll();
      const battle = tx.objectStore('battle').getAll();
      tx.oncomplete = () => resolve({
        practice: practice.result.filter(record => record?.settings?.cardClue !== undefined),
        recall: recall.result,
        battle: battle.result.filter(record => record?.kind !== 'room'),
        room: battle.result.filter(record => record?.kind === 'room'),
      });
      tx.onabort = () => reject(tx.error ?? new Error('Record read failed.'));
    });
  } finally { database.close(); }
}

type ArchiveRecords = { practice: PracticeRecord[]; recall: RecallRecord[]; battle?: BattleRecord[]; room?: RoomRecord[] };
const FORMAT = 'koten-hyakunin-karuta-preview';
const VERSION = 5;
const MAX_RECORDS = 50_000;
export const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;

export function archiveText(records: ArchiveRecords): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, practice: records.practice, recall: records.recall,
    // Battles were added in version 5; an archive without any keeps the older shape.
    ...(records.battle?.length && { battle: records.battle }),
    ...(records.room?.length && { room: records.room }) });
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
    (usedHint !== undefined && (usedHint !== true || elapsed !== null || afterPrefix !== null)) ||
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

const isOwner = (value: unknown): value is BattleCard['owner'] => value === 'me' || value === 'cpu' || value === 'none';

function parseRival(row: unknown): BattleRival {
  if (!isObject(row)) return invalid();
  const { id, v, fightLevel, intrusion } = row;
  if (!isId(id) || !isInt(v, 1, 1000) || !isInt(fightLevel, 1, 10) || (intrusion !== undefined && intrusion !== 'up' && intrusion !== 'down') ||
    Object.keys(row).length !== (intrusion === undefined ? 3 : 4)) return invalid();
  return { id, v, fightLevel, ...(intrusion !== undefined && { intrusion }) };
}

export function parseBattle(row: unknown): BattleRecord {
  if (!isObject(row)) return invalid();
  const { id, date, kind, level, fightLevel, intrusion, cpu, others, mine, theirs, mistakes, cpuFaults, memorize, cards } = row;
  const rivals = others === undefined ? [] : Array.isArray(others) && others.length >= 1 && others.length <= 2 ? others.map(parseRival) : invalid();
  if (!isId(id) || !isDate(date) || kind !== 'cpu' || !isInt(level, 1, 10) || !isInt(fightLevel, 1, 10) ||
    (intrusion !== undefined && intrusion !== 'up' && intrusion !== 'down') || (intrusion === undefined) !== (level === fightLevel) ||
    !isObject(cpu) || !isId(cpu.id) || !isInt(cpu.v, 1, 1000) || Object.keys(cpu).length !== 2 ||
    !isInt(mine, 0, 100) || !isInt(theirs, 0, 100) || !isInt(mistakes, 0, 10_000) || !isInt(cpuFaults, 0, 100) || !isInt(memorize, 0, 600) ||
    !Array.isArray(cards) || cards.length < 1 || cards.length > 100) return invalid();
  const parsed = cards.map((card): BattleCard => {
    if (!isObject(card)) return invalid();
    const { poemId, owner, ms, cpuFault, mistakes: cardMistakes, by } = card;
    if (!isPoem(poemId) || !isOwner(owner) || !isTime(ms) || (ms !== null && owner !== 'me') ||
      (cpuFault !== undefined && cpuFault !== true) || (cardMistakes !== undefined && !isInt(cardMistakes, 1, 1000)) ||
      (by !== undefined && (owner !== 'cpu' || !isInt(by, 1, rivals.length)))) return invalid();
    return { poemId, owner, ms, ...(cpuFault === true && { cpuFault }), ...(typeof cardMistakes === 'number' && { mistakes: cardMistakes }),
      ...(typeof by === 'number' && { by }) };
  });
  if (parsed.filter(card => card.owner === 'me').length !== mine || parsed.filter(card => card.owner === 'cpu').length !== theirs ||
    parsed.filter(card => card.cpuFault).length !== cpuFaults || new Set(parsed.map(card => card.poemId)).size !== parsed.length ||
    rivals.some(rival => (rival.intrusion === undefined) !== (rival.fightLevel === level))) return invalid();
  return { id, date, kind, level, fightLevel, ...(intrusion !== undefined && { intrusion }), cpu: { id: cpu.id, v: cpu.v },
    ...(rivals.length > 0 && { others: rivals }), mine, theirs, mistakes, cpuFaults, memorize, cards: parsed };
}

export function parseRoom(row: unknown): RoomRecord {
  if (!isObject(row)) return invalid();
  const { id, date, kind, people, cpus, total, cards } = row;
  if (!isId(id) || !isDate(date) || kind !== 'room' || !isInt(people, 1, 4) || !isInt(cpus, 0, 3) || people + cpus < 2 || people + cpus > 4 ||
    !isInt(total, 1, 100) || !Array.isArray(cards) || cards.length > total || !cards.every(isPoem) || new Set(cards).size !== cards.length) return invalid();
  return { id, date, kind, people, cpus, total, cards: [...cards] };
}
const parseStoredBattle = (row: unknown): BattleRecord | RoomRecord => isObject(row) && row.kind === 'room' ? parseRoom(row) : parseBattle(row);

export function parseArchive(text: string): ArchiveRecords {
  const decoded: unknown = JSON.parse(text);
  if (!isObject(decoded) || decoded.format !== FORMAT || (decoded.version !== 2 && decoded.version !== 3 && decoded.version !== 4 && decoded.version !== VERSION) ||
    !Array.isArray(decoded.practice) || !Array.isArray(decoded.recall) ||
    (decoded.battle !== undefined && (decoded.version !== VERSION || !Array.isArray(decoded.battle) || decoded.battle.length > MAX_RECORDS)) ||
    (decoded.room !== undefined && (decoded.version !== VERSION || !Array.isArray(decoded.room) || decoded.room.length > MAX_RECORDS)) ||
    decoded.practice.length > MAX_RECORDS || decoded.recall.length > MAX_RECORDS) return invalid();
  return { practice: decoded.practice.map(parsePractice), recall: decoded.recall.map(parseRecall),
    battle: Array.isArray(decoded.battle) ? decoded.battle.map(parseBattle) : [],
    room: Array.isArray(decoded.room) ? decoded.room.map(parseRoom) : [] };
}

/**
 * 同期で届いた記録を足す（2026-12-04）。形の合わない行は捨て、同じ ID が既にあれば手元を残す。
 * ファイルの読み込みと違い、1 行の衝突で全体を止めない。足した件数を返す。
 */
export async function mergeSyncedRecords(practiceRows: readonly unknown[], recallRows: readonly unknown[], battleRows: readonly unknown[] = []): Promise<number> {
  const valid = <T extends { id: string },>(rows: readonly unknown[], parse: (row: unknown) => T): T[] =>
    [...new Map(rows.flatMap(row => { try { const value = parse(row); return [[value.id, value] as const]; } catch { return []; } })).values()];
  const practice = valid(practiceRows, parsePractice), recall = valid(recallRows, parseRecall), battle = valid(battleRows, parseStoredBattle);
  if (!practice.length && !recall.length && !battle.length) return 0;
  const database = await openRecords();
  let added = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall', 'battle'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Record merge failed.'));
      const put = (store: IDBObjectStore, row: AnyRecord) => {
        const prior = store.getKey(row.id);
        prior.onsuccess = () => { if (prior.result === undefined) { store.add(row); added++; } };
      };
      for (const row of practice) put(tx.objectStore('practice'), row);
      for (const row of recall) put(tx.objectStore('recall'), row);
      for (const row of battle) put(tx.objectStore('battle'), row);
    });
  } finally { database.close(); }
  if (added) announceSaved();
  return added;
}

export async function importArchive(text: string): Promise<void> {
  const { practice, recall, battle = [], room = [] } = parseArchive(text);
  const database = await openRecords();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['practice', 'recall', 'battle'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Conflicting record ID.'));
      for (const row of practice) putNew(tx.objectStore('practice'), row);
      for (const row of recall) putNew(tx.objectStore('recall'), row);
      for (const row of [...battle, ...room]) putNew(tx.objectStore('battle'), row);
    });
  } finally { database.close(); }
}
