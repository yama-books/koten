import type { Tier } from './model.ts';
import { tierSteps } from './title-view.ts';
import './achievements.css';

/** The round face of a title with its steps below; the same in the title book and on the battle result. */
export function MedalFace({ mark, tier }: { mark: string; tier: Tier }) {
  return <>
    <span class="ha-medal" data-tier={tier} data-length={Math.min(mark.length, 4)} aria-hidden="true">{mark}</span>
    <span class="ha-steps" aria-hidden="true">{[1, 2, 3].map((step) => <i key={step} data-on={step <= tierSteps[tier]} />)}</span>
  </>;
}
export const stepTier = (['none', 'bronze', 'silver', 'gold'] as const satisfies readonly Tier[]);
