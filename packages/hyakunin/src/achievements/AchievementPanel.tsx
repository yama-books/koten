import { useCallback, useState } from 'preact/hooks';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import type { PublishedQuestion } from '../data/question-schema.ts';
import { useRecordSource } from '../ui/record-view/useRecordSource.ts';
import { earnedAchievements, parseMaster, type Achievement } from './model.ts';
import { loadAchievementSnapshot } from './load.ts';
import { tierSteps, titleView } from './title-view.ts';
import masterJson from './master.generated.json' with { type: 'json' };
import './achievements.css';

const master = parseMaster(masterJson);
type Props = { port: ApplicationPort; questions: readonly PublishedQuestion[]; karutaEnabled: boolean };

/** Title book in the learning records. Nothing is shown while the approved master is empty. */
export function AchievementEntry(props: Props) {
  return master.tags.length ? <AchievementPanel {...props} /> : null;
}

function AchievementPanel({ port, questions, karutaEnabled }: Props) {
  const load = useCallback(() => loadAchievementSnapshot(port, questions, master, karutaEnabled), [port, questions, karutaEnabled]);
  const { state, retry } = useRecordSource(load);
  const [openId, setOpenId] = useState<string | null>(null);
  const earned = state.status === 'ready' ? earnedAchievements(state.data.rows) : [];
  const groups = new Map<string, Achievement[]>();
  for (const row of earned) {
    const { group } = titleView(row);
    groups.set(group, [...groups.get(group) ?? [], row]);
  }
  return <section class="ha-panel" aria-label="称号帳">
    <h2 class="rv-learning-title">称号帳</h2>
    {state.status === 'loading' ? <p role="status">読み込んでいます。</p>
      : state.status !== 'ready' ? <p role="alert">読み込めませんでした。<button type="button" onClick={retry}>再確認</button></p>
      : !earned.length ? <p class="ha-empty">まだありません</p>
      : [...groups].map(([group, rows]) => {
        const open = rows.find((row) => row.tagId === openId);
        return <section key={group}>
          <h3>{group}</h3>
          <ul class="ha-grid">{rows.map((row) => <Medal key={row.tagId} row={row} open={row === open} onToggle={() => setOpenId(row === open ? null : row.tagId)} />)}</ul>
          <p class="ha-detail" role="status">{open && <><b>{titleView(open).name}</b><span>{open.strongCount}<small> / {open.poemIds.length}首</small></span><span>{open.count}<small>回正解</small></span></>}</p>
        </section>;
      })}
  </section>;
}

function Medal({ row, open, onToggle }: { row: Achievement; open: boolean; onToggle: () => void }) {
  const { mark, name } = titleView(row);
  const steps = tierSteps[row.tier];
  return <li><button type="button" class="ha-title" aria-expanded={open} onClick={onToggle}
    aria-label={`${name}、3段のうち${steps}段${row.tier === 'goldPlus' ? '、全文達成' : ''}`}>
    <span class="ha-medal" data-tier={row.tier} data-length={Math.min(mark.length, 4)} aria-hidden="true">{mark}</span>
    <span class="ha-steps" aria-hidden="true">{[1, 2, 3].map((step) => <i key={step} data-on={step <= steps} />)}</span>
  </button></li>;
}
