import { DECLINED_GRADE, type Event, type Report, type Session, type UserSettings } from '../domain/event.ts';
import type { StorageResult } from './db.ts';
import { listEvents } from './repo/events.ts';
import { listReports } from './repo/reports.ts';
import { listSessions } from './repo/sessions.ts';
import { getSettings } from './repo/settings.ts';

export type ExportSettings = Pick<UserSettings, 'reading' | 'writing' | 'order' | 'soundEnabled' | 'grade'>;
export type ExportDocument = { schemaVersion: 1; exportedAt: string; deviceId?: string; settings: ExportSettings; sessions: Session[]; events: Event[]; reports: Report[] };
export type ExportSummary = { counts: { sessions: number; events: number; reports: number }; characters: number };

export function makeExportDocument(input: Omit<ExportDocument, 'schemaVersion'>): ExportDocument {
  const { reading, writing, order, soundEnabled, grade } = input.settings;
  // 「答えない」は載せない。読み込んだ端末で答えた学年を上書きしてしまうため（同期と同じ扱い）。
  return { schemaVersion: 1, ...input, settings: { reading, writing, order, soundEnabled, ...(grade === undefined || grade === DECLINED_GRADE ? {} : { grade }) } };
}

export function serializeExport(document: ExportDocument): string { return JSON.stringify(document, null, 2); }
export function summarizeExport(document: ExportDocument): ExportSummary {
  return { counts: { sessions: document.sessions.length, events: document.events.length, reports: document.reports.length }, characters: serializeExport(document).length };
}

export async function createExport(database: IDBDatabase, exportedAt: string, product?: string): Promise<StorageResult<ExportDocument>> {
  const [sessions, events, reports, settings] = await Promise.all([listSessions(database), listEvents(database), listReports(database), getSettings(database)]);
  if (!sessions.ok) return sessions;
  if (!events.ok) return events;
  if (!reports.ok) return reports;
  if (!settings.ok) return settings;
  const value = settings.value;
  const safeSettings: ExportSettings = value
    ? { reading: value.reading, writing: value.writing, order: value.order, soundEnabled: value.soundEnabled, ...(value.grade === undefined ? {} : { grade: value.grade }) }
    : { reading: 'no-ruby', writing: 'vertical', order: 'number', soundEnabled: false };
  return { ok: true, value: makeExportDocument({ exportedAt, deviceId: value?.deviceId, settings: safeSettings, sessions: sessions.value.filter(record => !product || record.product === product), events: events.value.filter(record => !product || record.product === product), reports: reports.value.filter(record => !product || record.product === product) }) };
}
