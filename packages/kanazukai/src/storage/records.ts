import type { Event, Report, Session } from '@koten/shared/domain/event';
import { getIndexedDbFactory, openDatabase, runWriteTransaction } from '@koten/shared/storage/db';
import { createExport, makeExportDocument, serializeExport, summarizeExport, type ExportDocument, type ExportSummary } from '@koten/shared/storage/export';
import { applyImport, parseImport, type ImportPlan } from '@koten/shared/storage/import';
import { mergeEvents, mergeReports, mergeSessions } from '@koten/shared/storage/merge';
import { appendEvent, listEvents } from '@koten/shared/storage/repo/events';
import { listReports, saveReport } from '@koten/shared/storage/repo/reports';
import { saveSession } from '@koten/shared/storage/repo/sessions';
import { clearSyncOutbox } from '@koten/shared/storage/repo/sync-outbox';
import { makeResetConfirmation, previewReset, resetRecords, type ResetCounts } from '@koten/shared/storage/reset';
import { isKanaEvent } from '../domain/event-check.ts';

/**
 * 保存領域は百人一首練習帳と分ける（ADR-0004 D-06 からの逸脱）。
 * 百人一首側には product を見ずに全記録を数える処理（ポイントと同期）があり、
 * 同じ領域に書くと、仮名遣いの記録が百人一首のポイントと同期に混ざるためである。
 */
export const KANA_DATABASE = 'koten-kana';
const IMPORT_LIMIT = 50_000;
const PRODUCT = 'kanazukai' as const;

export type ImportPreviewResult = Readonly<{ ok: true; plan: ImportPlan }> | Readonly<{ ok: false; message: string }>;
export type RecordStore = Readonly<{
  /** 偽のとき、記録はこの画面を閉じると消える。 */
  persistent: boolean;
  listEvents(): Promise<readonly Event[]>;
  listReports(): Promise<readonly Report[]>;
  appendEvent(event: Event): Promise<boolean>;
  saveSession(session: Session): Promise<boolean>;
  saveReport(report: Report): Promise<boolean>;
  exportRecords(exportedAt: string): Promise<Readonly<{ text: string; summary: ExportSummary }> | null>;
  /** 件数を示すだけで、まだ何も書かない。 */
  previewImport(text: string): ImportPreviewResult;
  /** 今ある記録を残したまま足す。戻り値は新しく入った解答の件数。 */
  commitImport(plan: ImportPlan): Promise<number | null>;
  previewReset(): Promise<ResetCounts | null>;
  commitReset(counts: ResetCounts): Promise<ResetCounts | null>;
  /** 同期で届いた解答を足す。`active` が偽になったら書かない。 */
  mergeEvents(events: readonly Event[], active: () => boolean): Promise<boolean>;
}>;

function previewImport(text: string): ImportPreviewResult {
  const parsed = parseImport(text, IMPORT_LIMIT, PRODUCT);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  if (!parsed.value.document.events.every(isKanaEvent)) return { ok: false, message: '解答の記録に、読み取れない内容があります。' };
  return { ok: true, plan: parsed.value };
}

export async function openRecordStore(factory: IDBFactory | undefined = getIndexedDbFactory()): Promise<RecordStore> {
  const opened = await openDatabase(factory, { name: KANA_DATABASE });
  if (!opened.ok) return createMemoryStore();
  // 共有の保存処理は百人一首の同期用に送信待ちを積む。このアプリでは使わないので空にする。
  await clearSyncOutbox(opened.value);
  return createDatabaseStore(opened.value);
}

export function createDatabaseStore(database: IDBDatabase): RecordStore {
  return {
    persistent: true,
    async listEvents() {
      const result = await listEvents(database);
      if (!result.ok) throw new Error('記録を読み込めませんでした。');
      return result.value;
    },
    async listReports() { const result = await listReports(database); return result.ok ? result.value : []; },
    async appendEvent(event) { return (await appendEvent(database, event)).ok; },
    async saveSession(session) { return (await saveSession(database, session)).ok; },
    async saveReport(report) { return (await saveReport(database, report)).ok; },
    async exportRecords(exportedAt) {
      const result = await createExport(database, exportedAt, PRODUCT);
      return result.ok ? { text: serializeExport(result.value), summary: summarizeExport(result.value) } : null;
    },
    previewImport,
    async commitImport(plan) { const result = await applyImport(database, plan); return result.ok ? result.value.events.added : null; },
    async previewReset() { const result = await previewReset(database, PRODUCT); return result.ok ? result.value : null; },
    async commitReset(counts) { const result = await resetRecords(database, makeResetConfirmation(PRODUCT, counts)); return result.ok ? result.value : null; },
    async mergeEvents(events, active) {
      const result = await runWriteTransaction(database, ['events'], (stores) => {
        const existing = stores.events!.getAll();
        existing.onsuccess = () => {
          if (!active()) return;
          const ids = new Set((existing.result as Event[]).map(({ eventId }) => eventId));
          for (const event of events) if (!ids.has(event.eventId)) stores.events!.put(event);
        };
      });
      return result.ok;
    },
  };
}

/** 保存できない環境（プライベートブラウズなど）でも、画面を閉じるまでは練習できるようにする。 */
export function createMemoryStore(): RecordStore {
  let events: Event[] = [];
  let sessions: Session[] = [];
  let reports: Report[] = [];
  const document = (exportedAt: string): ExportDocument => makeExportDocument({ exportedAt, settings: { reading: 'no-ruby', writing: 'horizontal', order: 'number', soundEnabled: false }, sessions, events, reports });
  const counts = (): ResetCounts => ({ sessions: sessions.length, events: events.length, reports: reports.length, outbox: 0 });
  return {
    persistent: false,
    async listEvents() { return events; },
    async listReports() { return reports; },
    async appendEvent(event) { events = mergeEvents(events, [event]).records; return true; },
    async saveSession(session) { sessions = mergeSessions(sessions, [session]).records; return true; },
    async saveReport(report) { reports = mergeReports(reports, [report]).records; return true; },
    async exportRecords(exportedAt) { const value = document(exportedAt); return { text: serializeExport(value), summary: summarizeExport(value) }; },
    previewImport,
    async commitImport(plan) {
      const merged = mergeEvents(events, plan.document.events);
      events = merged.records;
      sessions = mergeSessions(sessions, plan.document.sessions).records;
      reports = mergeReports(reports, plan.document.reports).records;
      return merged.counts.added;
    },
    async previewReset() { return counts(); },
    async commitReset() { const removed = counts(); events = []; sessions = []; reports = []; return removed; },
    async mergeEvents(incoming, active) { if (active()) events = mergeEvents(events, [...incoming]).records; return true; },
  };
}
