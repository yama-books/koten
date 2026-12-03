import { useCallback, useMemo, useState } from 'preact/hooks';
import type { Poem } from '../../data/schema.ts';
import type { PublishedQuestion } from '../../data/question-schema.ts';
import type { ApplicationPort } from '../adapters/indexeddb-port.ts';
import { ResolvedReviewPanel } from './ResolvedReviewPanel.tsx';
import { prepareReviewView, type ReviewFilter, type ReviewRow, type ReviewView } from './review-presentation.ts';
import { readSource } from './record-readers.ts';
import { useRecordSource } from './useRecordSource.ts';
import type { LoadState } from './record-view-model.ts';

/**
 * 記録画面「要確認」。判定・理由・並び・件数は `domain/review-queue.ts` が決め、ここでは並べ替えない。
 * 器ごとに読み、失敗を 0 件として渡さない。かるた・ミッションの器は機能が無効なら読まない（unavailable）。
 * 判定モジュールはかるたの部品を使うので遅延読み込みにし、公開版の初期の読み込みに含めない。
 */
export function ReviewTab({ port, poems, questions, karutaEnabled, missionEnabled, onOpen }: {
  port?: ApplicationPort; poems: readonly Poem[]; questions: readonly PublishedQuestion[]; karutaEnabled: boolean; missionEnabled: boolean;
  onOpen: (poemId: string) => void;
}) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const poemMap = useMemo(() => new Map(poems.map(poem => [poem.poemId, poem])), [poems]);
  const load = useCallback(async (): Promise<ReviewView> => {
    const queue = await import('../../domain/review-queue.ts');
    const [recite, practice, mission] = await Promise.all([
      readSource(port ? () => port.listEvents() : undefined),
      readSource((import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') && karutaEnabled ? async () => (await (await import('../../karuta/records.ts')).readRecords()).practice : undefined),
      readSource((import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') && karutaEnabled && missionEnabled ? async () => (await import('../../karuta/tomofuda-records.ts')).readMissionEvents() : undefined),
    ]);
    const karuta = (import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') && karutaEnabled ? (await import('../../domain/review-queue-karuta.ts')).karutaReviewAdapter : undefined;
    const cards = (import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1' || import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1') && karutaEnabled && poems.length === 100
      ? new Map((await import('../../karuta/engine.ts')).makeCards([...poems]).map(card => [card.poem.cardNo, card]))
      : new Map();
    const list = queue.buildReviewList({
      recite, practice, mission, karuta, questions, poemIds: poems.map(poem => poem.poemId), cards,
      todayLocal: new Date().toISOString().slice(0, 10), todayJst: Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000),
    });
    return prepareReviewView(list, (l, f) => queue.toRecordReviewRows(l, f, poemMap) as readonly ReviewRow[], queue.reviewCoverageNotice);
  }, [port, poems, questions, karutaEnabled, missionEnabled, poemMap]);
  const { state, retry, refreshing } = useRecordSource(poems.length ? load : undefined);
  return <div aria-busy={refreshing || undefined}>
    {refreshing && <p class="rv-muted" role="status">更新中</p>}
    <ResolvedReviewPanel state={state as LoadState<ReviewView>} filter={filter} onFilter={setFilter} onRetry={retry}
      showKaruta={karutaEnabled} onOpen={poem => onOpen(poem.poemId)} />
  </div>;
}
