// Limited entrypoint. Import only through the existing build-gated lazy route.
import { archiveText, importArchive, parseArchive, readRecords, MAX_ARCHIVE_BYTES } from './records.ts';
import { missionArchive, missionArchiveLimit, parseMissionArchive, readMissionEvents, saveMissionEvents } from './tomofuda-records.ts';
import { mergeSameEvent, missionEventLimit } from './tomofuda-model.ts';
import type { BackupAdaptersV03 } from '../domain/record-backup-v03.ts';

function checkSameIds<T extends { id: string }>(existing: T[], incoming: T[]) {
  const seen = new Map(existing.map(row => [row.id, row]));
  for (const row of incoming) {
    const prior = seen.get(row.id);
    if (prior && JSON.stringify(prior) !== JSON.stringify(row)) throw new Error('同じ識別子の異なる記録があります。');
    seen.set(row.id, row);
  }
}
export function limitedBackupV03(missionEnabled: boolean): BackupAdaptersV03 {
  return {
    karuta: {
      async export() { return archiveText(await readRecords()); },
      async prepare(text) {
        if (new TextEncoder().encode(text).length > MAX_ARCHIVE_BYTES) throw new Error('かるた記録が大きすぎます。');
        const incoming = parseArchive(text), existing = await readRecords();
        checkSameIds(existing.practice, incoming.practice);
        checkSameIds(existing.recall, incoming.recall);
        checkSameIds<{ id: string }>([...existing.battle, ...existing.room], [...(incoming.battle ?? []), ...(incoming.room ?? [])]);
        return { count: incoming.practice.length + incoming.recall.length + (incoming.battle?.length ?? 0) + (incoming.room?.length ?? 0), commit: () => importArchive(text) };
      },
    },
    ...(missionEnabled ? { mission: {
      async export() { return missionArchive(await readMissionEvents()); },
      async prepare(text: string) {
        if (new TextEncoder().encode(text).length > missionArchiveLimit) throw new Error('決まり字の習得の記録が大きすぎます。');
        const incoming = parseMissionArchive(text), existing = await readMissionEvents();
        const prior = new Map(existing.map(row => [row.id, row]));
        for (const row of incoming) {
          const stored = prior.get(row.id);
          if (stored && mergeSameEvent(stored, row) !== stored) throw new Error('同じ識別子の異なる記録があります。');
          if (!stored) prior.set(row.id, row);
        }
        if (prior.size > missionEventLimit) throw new Error('記録件数が上限を超えています。');
        return { count: incoming.length, commit: () => saveMissionEvents(incoming) };
      },
    } } : {}),
  };
}
