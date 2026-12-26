import type { Event } from '@koten/shared/domain/event';
import { isKanaEvent } from '../domain/event-check.ts';
import type { RecordStore } from './records.ts';

/**
 * 端末間の同期へ渡す形。packages/shared/src/sync/app-engine.ts の AppAdapter と同じ形である。
 * 通信・暗号・合言葉は同期側が受け持ち、ここは Firebase を知らない。
 *
 * 渡すのは解答だけである。解答は後から書き換わらないので、番号の無いものを足すだけで両方の端末がそろう。
 * 習熟度とポイントは解答から計算し直せるため渡さない。問題の報告も端末内に留める。
 */
export type SyncRecord = { id: string; type: string; value: unknown };

export function createSyncAdapter(store: Pick<RecordStore, 'listEvents' | 'mergeEvents'>, onMerged: () => void = () => {}) {
  return {
    async read(): Promise<SyncRecord[]> {
      return (await store.listEvents()).map((event) => ({ id: event.eventId, type: 'answer', value: event }));
    },
    async merge(records: SyncRecord[], active: () => boolean = () => true): Promise<void> {
      const events: Event[] = records.map((record) => {
        if (record.type !== 'answer' || !isKanaEvent(record.value) || record.value.eventId !== record.id) throw new Error('仮名遣いの記録ではないか、内容が壊れています。');
        return record.value;
      });
      if (!active()) return;
      if (!await store.mergeEvents(events, active)) throw new Error('届いた記録を保存できませんでした。');
      onMerged();
    },
  };
}
