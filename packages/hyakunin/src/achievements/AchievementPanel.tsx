import { useCallback, useState } from 'preact/hooks';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import type { PublishedQuestion } from '../data/question-schema.ts';
import { useRecordSource } from '../ui/record-view/useRecordSource.ts';
import { earnedAchievements, parseMaster, type Achievement, type Tier } from './model.ts';
import { loadAchievementSnapshot } from './load.ts';
import { tierSteps, titleView } from './title-view.ts';
import { MedalFace, stepTier } from './Medal.tsx';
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
  const battles = state.status === 'ready' ? state.data.battles.filter(({ step }) => step > 0) : [];
  const openBattle = battles.find(({ id }) => id === openId);
  const groups = new Map<string, Achievement[]>();
  for (const row of earned) {
    const { group } = titleView(row);
    groups.set(group, [...groups.get(group) ?? [], row]);
  }
  return <section class="ha-panel" aria-label="称号帳">
    <h2 class="rv-learning-title">称号帳</h2>
    {state.status === 'loading' ? <p role="status">読み込んでいます。</p>
      : state.status !== 'ready' ? <p role="alert">読み込めませんでした。<button type="button" onClick={retry}>再確認</button></p>
      : !earned.length && !battles.length ? <p class="ha-empty">まだありません</p>
      : <>{[...groups].map(([group, rows]) => {
        const open = rows.find((row) => row.tagId === openId);
        return <section key={group}>
          <h3>{group}</h3>
          <ul class="ha-grid">{rows.map((row) => <Medal key={row.tagId} mark={titleView(row).mark} name={titleView(row).name} tier={row.tier} open={row === open} onToggle={() => setOpenId(row === open ? null : row.tagId)} />)}</ul>
          <p class="ha-detail" role="status">{open && <><b>{titleView(open).name}</b><span>{open.strongCount}<small> / {open.poemIds.length}首</small></span><span>{open.count}<small>回正解</small></span></>}</p>
        </section>;
      })}{battles.length > 0 && <section>
        <h3>対戦</h3>
        <ul class="ha-grid">{battles.map((title) => <Medal key={title.id} mark={title.mark} name={title.name} tier={stepTier[title.step]} open={title === openBattle}
          onToggle={() => setOpenId(title === openBattle ? null : title.id)} />)}</ul>
        <p class="ha-detail" role="status">{openBattle && <><b>{openBattle.name}</b><span>{openBattle.value}<small>{openBattle.unit}</small></span>
          {openBattle.step < 3 && <span><small>次は </small>{openBattle.steps[openBattle.step as 0 | 1 | 2]}<small>{openBattle.unit}</small></span>}</>}</p>
      </section>}</>}
  </section>;
}

function Medal({ mark, name, tier, open, onToggle }: { mark: string; name: string; tier: Tier; open: boolean; onToggle: () => void }) {
  return <li><button type="button" class="ha-title" aria-expanded={open} onClick={onToggle}
    aria-label={`${name}、3段のうち${tierSteps[tier]}段${tier === 'goldPlus' ? '、全文達成' : ''}`}><MedalFace mark={mark} tier={tier} /></button></li>;
}
