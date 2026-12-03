import type { ApplicationPort } from './indexeddb-port.ts';
import type { BackupAdapterV03 } from '../../domain/record-backup-v03.ts';

export function learningBackupV03(port: ApplicationPort): BackupAdapterV03 {
  return {
    async export(date) {
      const result = await port.exportRecords?.(date);
      if (!result) throw new Error('通常記録を読み出せませんでした。');
      return result.text;
    },
    async prepare(text) {
      const result = await port.previewImport?.(text);
      if (!result) throw new Error('通常記録を読み込めませんでした。');
      if (!result.ok) throw new Error(result.message);
      const { plan } = result;
      const count = plan.preview.counts.sessions + plan.preview.counts.events + plan.preview.counts.reports;
      return { count, async commit() {
        if (!await port.commitImport?.(plan)) throw new Error('通常記録を保存できませんでした。');
      } };
    },
  };
}
