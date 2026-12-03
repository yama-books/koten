import type { MasteryColor } from '../../domain/mastery/color.ts';

type Props = {
  percent: number;
  color: MasteryColor;
  label: string;
  text?: string;
  meterLabel?: string;
  /**
   * かるたで付いた分（APP-007、2026-11-29）。帯の淡い部分になる。`percent` はその分を含む総合。
   * 0 または省略なら、従来と同じ 1 層の帯になる。
   */
  support?: number;
};

export function MasteryMeter({ percent, color, label, text, meterLabel, support = 0 }: Props) {
  const light = Math.max(0, Math.min(support, percent));
  return <span class={`mastery-meter mastery-meter--${color}${light > 0 ? ' mastery-meter--layered' : ''}`}><span>{text ?? `習熟度 ${percent}%`}</span><span role="meter" aria-label={meterLabel ?? `${label}の習熟度`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
    aria-valuetext={light > 0 ? `${percent}%、うちかるたの分 ${light}%` : undefined}>
    <span class="mastery-meter__fill" style={{ width: `${percent - light}%` }} />
    {light > 0 && <span class="mastery-meter__fill mastery-meter__fill--support" style={{ width: `${light}%` }} />}
  </span></span>;
}
