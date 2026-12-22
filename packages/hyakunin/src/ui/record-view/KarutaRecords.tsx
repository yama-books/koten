import { useCallback, useMemo } from 'preact/hooks';
import type { Poem } from '../../data/schema.ts';
import { makeCards } from '../../karuta/engine.ts';
import { loadHistoryRecordData, type HistoryRecordData } from './history-record-data.ts';
import { useRecordSource } from './useRecordSource.ts';
import { LearningSection, PracticePanel } from './RecordParts.tsx';
import { RecordMetricsPanel } from './RecordMetricsPanel.tsx';
import { collectionCounts, type LoadState } from './record-view-model.ts';

/** 日本時間の暦日（1970-01-01 からの日数）。呼び出し時点で求める。 */
const todayJst = () => Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000);

function pick<K extends 'practiceStats' | 'collection' | 'missionMetrics'>(state: LoadState<HistoryRecordData>, key: K): HistoryRecordData[K] {
  return (state.status === 'ready' ? state.data[key] : { status: state.status }) as HistoryRecordData[K];
}

/**
 * 記録画面「学習記録」のかるた・決まり字の面（遅延読み込み。公開版でかるたが無いときは読み込まない）。
 * 通常かるたの集計は既存の engine.score、取れた札は missionProgress の値をそのまま使う。
 * 札一覧はここに重ねて出さず、札一覧のページへ案内する（2026-12-04 利用者指示）。
 */
export default function KarutaRecords({ poems, missionEnabled, part, onOpenAlbum }: { poems: readonly Poem[]; missionEnabled: boolean; part: 'karuta' | 'mission'; onOpenAlbum?: () => void }) {
  const cards = useMemo(() => (poems.length === 100 ? makeCards([...poems]) : []), [poems]);
  const loader = useCallback(() => loadHistoryRecordData({ karutaEnabled: true, missionEnabled, cards, todayJst: todayJst() }), [missionEnabled, cards]);
  const { state, retry, refreshing } = useRecordSource(cards.length === 100 ? loader : undefined);
  const collection = pick(state, 'collection');
  const confirmed = collection.status === 'ready' ? collectionCounts(poems.map(poem => ({ poemId: poem.poemId, cardNo: poem.cardNo, title: '' })), collection.data).confirmed : null;
  return <div class="rv-karuta-records" aria-busy={refreshing || undefined}>
    {refreshing && <p class="rv-muted" role="status">更新中</p>}
    {part === 'karuta' && <LearningSection title="かるたの記録" note="取った札の累計には、対戦で取った札も入ります。ほかは、かるた練習と決まり字の確認の記録です。">
      <PracticePanel state={pick(state, 'practiceStats')} onRetry={retry} />
    </LearningSection>}
    {part === 'mission' && missionEnabled && <LearningSection title="決まり字の習得" note="課題のクリアと、ヒントなしで取れた札の数です。">
      <RecordMetricsPanel state={pick(state, 'missionMetrics')} onRetry={retry} />
      {onOpenAlbum && <button type="button" class="rv-album-link" onClick={onOpenAlbum}>
        <span class="rv-album-link__body"><strong>札一覧</strong>
          <span>{confirmed === null ? '取れた札を札の絵で見る' : `取れた札 ${confirmed} / 100首`}</span></span>
        <span class="rv-album-link__chevron" aria-hidden="true">›</span>
      </button>}
    </LearningSection>}
  </div>;
}
