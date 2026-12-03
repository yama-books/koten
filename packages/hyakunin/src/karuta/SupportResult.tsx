import { useContext, useEffect, useState } from 'preact/hooks';
import { CatMascot } from '../ui/components/CatMascot.tsx';
import { computeMastery } from '@koten/shared/domain/mastery/compute';
import { supportLayers } from '@koten/shared/domain/mastery/integrate';
import { MasteryMeter } from '@koten/shared/mastery-meter';
import { PoemEventsContext } from './poem-mastery.tsx';
import { cardForPoem, loadSupportEvidenceSnapshot, todayJst } from './support-load.ts';
import { computeSupport } from './support-evidence.ts';
import { NextStepBadge } from '../ui/components/NextStepBadge.tsx';
import { nextStepInputs } from '../ui/components/next-step-facts.ts';
import type { NextStepInput } from '../ui/components/next-step.ts';
import type { MasteryColor } from '@koten/shared/domain/mastery/color';

type Row = { poemId: string; cardNo: number; ku: string; percent: number; color: MasteryColor; support: number; delta: number; nextStep: NextStepInput };
type View = { rows: Row[]; points: number };

/**
 * かるた・友札の終了画面の「歌の習熟度」（APP-007・2026-11-29、裁定文書 §12）。
 *
 * この回の記録（`keys`、`source:id`）を除いた補助と、含めた補助を比べて伸びを出す。
 * 暗記の点（M・A）は前後で同じなので、伸びはかるたで付いた分だけである。
 * どの回でも、帯の変化か案内のバッジか今回のポイントのどれかが必ず見える。
 */
export function SupportResult({ keys, poemIds, ready }: { keys: readonly string[]; poemIds: readonly string[]; ready: boolean }) {
  const listEvents = useContext(PoemEventsContext);
  const [view, setView] = useState<View | null>(null);
  const signature = keys.join(',');
  useEffect(() => {
    if (!ready || keys.length === 0) return;
    let live = true;
    void Promise.all([loadSupportEvidenceSnapshot(), listEvents ? listEvents().catch(() => undefined) : Promise.resolve(undefined)]).then(([snapshot, events]) => {
      if (!live) return;
      const { evidences, complete } = snapshot;
      const scores = computeMastery(events ?? []).scores;
      const masteredText = Object.fromEntries(poemIds.map(id => [id, scores[`${id}:text`] ?? 0]));
      const today = todayJst();
      const own = new Set(keys);
      const after = computeSupport({ evidences, today, masteredText });
      const before = computeSupport({ evidences: evidences.filter(item => !own.has(item.source + ':' + item.id)), today });
      const steps = nextStepInputs({ poemIds, ...(events !== undefined && { events }),
        ...(complete && { evidences, support: after.byPoem }), localDate: new Date().toISOString().slice(0,10), todayJst: today });
      const rows = poemIds.map((poemId): Row => {
        const M = scores[`${poemId}:text`] ?? 0;
        const A = scores[`${poemId}:author`] ?? 0;
        const state = after.byPoem.get(poemId) ?? { K: 0, guidance: null };
        const now = supportLayers(M, A, state.K);
        const prior = supportLayers(M, A, before.byPoem.get(poemId)?.K ?? 0);
        const card = cardForPoem(poemId);
        return { poemId, cardNo: card?.poem.cardNo ?? Number(poemId.slice(1)), ku: card?.poem.ku[0] ?? '', percent: now.percent,
          color: now.color, support: now.support, delta: now.percent - prior.percent, nextStep: steps.get(poemId) ?? {} };
      });
      setView({ rows, points: keys.reduce((total, key) => total + (after.pointsById.get(key) ?? 0), 0) });
    }, () => {});
    return () => { live = false; };
  }, [ready, signature]);
  if (!view || view.rows.length === 0) return null;
  return <section class="support-result" aria-labelledby="support-result-heading">
    <h3 id="support-result-heading" class="result-subheading">歌の習熟度</h3>
    <ul class="support-poems">
      {view.rows.map((row, index) => <li key={row.poemId} class="support-poem" style={{ '--i': index }}>
        <strong class="support-poem__no">{row.cardNo}</strong>
        <span class="support-poem__ku">{row.ku}</span>
        <MasteryMeter percent={row.percent} color={row.color} label={`${row.cardNo}番`} text={`${row.percent}%`} support={row.support} />
        <span class={`support-poem__delta${row.delta > 0 ? ' support-poem__delta--up' : ''}`}>{row.delta > 0 ? `+${row.delta}` : row.delta < 0 ? `${row.delta}` : '±0'}</span>
        <NextStepBadge input={row.nextStep} />
      </li>)}
    </ul>
    {view.points > 0 && <p class="support-points"><CatMascot size="sm" /><span>今回のポイント</span><strong>+{view.points}</strong></p>}
  </section>;
}
