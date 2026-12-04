/** A versioned envelope around the existing validated archive formats.
 * No resume journal, QR protocol, account or remote sync changes. The UI
 * injects only adapters supported by the current release configuration. */
export type BackupSectionV03 = 'learning' | 'karuta' | 'mission';
const sections = ['learning', 'karuta', 'mission'] as const;
export const BACKUP_FORMAT_V03 = 'koten-hyakunin-backup';
export const BACKUP_MAX_BYTES_V03 = 72 * 1024 * 1024;
const byteLength = (text: string) => new TextEncoder().encode(text).length;
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export type PreparedBackupSectionV03 = Readonly<{ count: number; commit: () => Promise<void> }>;
export type BackupAdapterV03 = Readonly<{
  export: (date: string) => Promise<string>;
  prepare: (text: string) => Promise<PreparedBackupSectionV03>;
}>;
export type BackupAdaptersV03 = Partial<Record<BackupSectionV03, BackupAdapterV03>>;
export type BackupPlanV03 = ReadonlyArray<Readonly<{ section: BackupSectionV03; prepared: PreparedBackupSectionV03 }>>;
export type BackupReceiptV03 = { ok: true; completed: BackupSectionV03[] } |
  { ok: false; completed: BackupSectionV03[]; failed: BackupSectionV03; remaining: BackupSectionV03[] };

function decode(text: string): Partial<Record<BackupSectionV03, unknown>> {
  if (byteLength(text) > BACKUP_MAX_BYTES_V03) throw new Error('ファイルが大きすぎます。');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('記録ファイルを読み取れませんでした。記録は変更していません。'); }
  if (!object(raw)) throw new Error('記録ファイルの形式が不正です。');
  if (raw.format !== BACKUP_FORMAT_V03) {
    if (raw.format === 'koten-hyakunin-karuta-preview') return { karuta: raw };
    if (raw.format === 'koten-hyakunin-tomofuda') return { mission: raw };
    if (Object.hasOwn(raw, 'schemaVersion')) return { learning: raw };
    throw new Error('このアプリの記録ファイルではありません。');
  }
  if (raw.schemaVersion !== 1 || !object(raw.sections) ||
      Object.keys(raw).some(key => !['format', 'schemaVersion', 'sections'].includes(key)) ||
      !Object.keys(raw.sections).length ||
      Object.keys(raw.sections).some(key => !sections.includes(key as BackupSectionV03)))
    throw new Error('この書き出し形式は読み込めません。');
  return raw.sections;
}

export async function exportBackupV03(adapters: BackupAdaptersV03, date: string): Promise<string> {
  const result: Partial<Record<BackupSectionV03, unknown>> = {};
  for (const section of sections) {
    const adapter = adapters[section];
    if (!adapter) continue;
    const data: unknown = JSON.parse(await adapter.export(date));
    if (!object(data)) throw new Error('記録を読み出せませんでした。');
    result[section] = data;
  }
  if (!Object.hasOwn(result, 'learning')) throw new Error('通常記録を読み出せませんでした。');
  const text = JSON.stringify({ format: BACKUP_FORMAT_V03, schemaVersion: 1, sections: result });
  if (byteLength(text) > BACKUP_MAX_BYTES_V03) throw new Error('記録ファイルが大きすぎます。');
  return text;
}

/** All present sections must pass read-only preflight BEFORE a single write.
 * A public build refuses unsupported sections, not silently discarding them. */
export async function previewBackupV03(text: string, adapters: BackupAdaptersV03): Promise<BackupPlanV03> {
  const decoded = decode(text);
  for (const section of sections) {
    if (Object.hasOwn(decoded, section) && !adapters[section])
      throw new Error('この版では読み込めない記録が含まれています。対応する版で読み込んでください。');
  }
  const plan: { section: BackupSectionV03; prepared: PreparedBackupSectionV03 }[] = [];
  for (const section of sections) {
    if (!Object.hasOwn(decoded, section)) continue;
    plan.push({ section, prepared: await adapters[section]!.prepare(JSON.stringify(decoded[section])) });
  }
  return plan;
}

/** Three existing databases cannot share one IndexedDB transaction. Each
 * adapter must remain append/merge-only, revalidate at commit, and reject
 * conflicting IDs. Never roll back by erasing existing learning records. */
export async function commitBackupV03(plan: BackupPlanV03): Promise<BackupReceiptV03> {
  const completed: BackupSectionV03[] = [];
  for (const [index, item] of plan.entries()) {
    try { await item.prepared.commit(); }
    catch { return { ok: false, completed, failed: item.section, remaining: plan.slice(index + 1).map(row => row.section) }; }
    completed.push(item.section);
  }
  return { ok: true, completed };
}
