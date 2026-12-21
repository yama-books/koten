import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';
import { speedLimits } from './engine.ts';
import { cpuLevels, levelOrder, type CpuLevel } from './cpu/strength.ts';

export function Choices<T extends string | number>({ label, value, values, format = String, disabled, compact, illustrated, oneLine, onChange }: {
  label: string; value: T; values: readonly T[]; format?: (value: T) => ComponentChildren; disabled?: boolean;
  compact?: boolean; illustrated?: boolean; oneLine?: boolean; onChange: (value: T) => void;
}) {
  const name = useId();
  return <fieldset class="karuta-setting" disabled={disabled}>
    <legend>{label}</legend>
    <div class={illustrated ? 'karuta-choices karuta-choices--illustrated' : oneLine ? 'karuta-choices karuta-choices--one-line' : compact ? 'karuta-choices karuta-choices--compact' : 'karuta-choices'}>
      {values.map(item => <label class="karuta-choice" key={item}>
        <input type="radio" name={name} checked={value === item} onChange={() => onChange(item)} />
        <span>{format(item)}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function SettingToggle({ checked, onChange, children }: {
  checked: boolean; onChange: (checked: boolean) => void; children: ComponentChildren;
}) {
  return <label class="karuta-switch">
    <input role="switch" type="checkbox" checked={checked} onChange={event => onChange(event.currentTarget.checked)} />
    <span>{children}</span>
  </label>;
}

export type NumberRange = { from: number; to: number };
export const fullRange: NumberRange = { from: 1, to: 100 };

export function RangeFields({ value, onChange }: { value: NumberRange; onChange: (value: NumberRange) => void }) {
  const hint = useId();
  const fromPercent = (value.from - 1) / 99 * 100;
  const toPercent = (value.to - 1) / 99 * 100;

  function tapTrack(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.button !== 0) return;
    const track = event.currentTarget.firstElementChild!.getBoundingClientRect();
    const number = 1 + Math.round(99 * Math.max(0, Math.min(1, (event.clientX - track.left) / track.width)));
    if (Math.abs(number - value.from) <= Math.abs(number - value.to) && (value.from !== value.to || number < value.from)) {
      onChange({ ...value, from: number });
    } else {
      onChange({ ...value, to: number });
    }
  }

  return <div class="karuta-range">
    <output class="karuta-range-current">
      <span class="karuta-range-number">{value.from}番</span>
      <span class="karuta-range-count">{value.to - value.from + 1}首</span>
      <span class="karuta-range-number">{value.to}番</span>
    </output>
    <div class="karuta-range-bar" data-close={value.to - value.from < 20 || undefined}
      onPointerDown={event => { event.currentTarget.dataset.pointer = ''; tapTrack(event); }}
      onKeyDown={event => { delete event.currentTarget.dataset.pointer; }} style={{ '--from': `${fromPercent}%`, '--to': `${toPercent}%` }}>
      <span class="karuta-range-track" aria-hidden="true" />
      <input class="karuta-range-start" type="range" min="1" max="100" value={value.from}
        data-at-end={value.from === 100} aria-label="最初の歌番号" aria-valuetext={`${value.from}番`} aria-describedby={hint}
        onInput={event => {
          const from = Math.min(event.currentTarget.valueAsNumber, value.to);
          event.currentTarget.valueAsNumber = from;
          onChange({ ...value, from });
        }} />
      <input class="karuta-range-end" type="range" min="1" max="100" value={value.to}
        aria-label="最後の歌番号" aria-valuetext={`${value.to}番`} aria-describedby={hint}
        onInput={event => {
          const to = Math.max(event.currentTarget.valueAsNumber, value.from);
          event.currentTarget.valueAsNumber = to;
          onChange({ ...value, to });
        }} />
    </div>
    <p id={hint} class="karuta-field-note">両端を動かして、最初と最後の歌番号を選びます。</p>
  </div>;
}


/** The CPU's strength on one bar of ten steps, with a mark at the suggested step. */
export function LevelSlider({ level, recommended, onChange }: { level: CpuLevel; recommended?: CpuLevel; onChange: (level: CpuLevel) => void }) {
  const at = (step: number) => `${(step - 1) / (levelOrder.length - 1) * 100}%`;
  const text = `段階${level}・${cpuLevels[level].label}`;
  return <fieldset class="karuta-setting karuta-speed karuta-cpu-level">
    <legend>強さ</legend>
    <div class="karuta-speed-bar" style={{ '--speed-position': at(level) }}>
      <output class="karuta-speed-value">{text}</output>
      <input type="range" min={1} max={levelOrder.length} step={1} value={level}
        aria-label="CPU の強さ" aria-valuetext={text + (recommended === level ? '、おすすめ' : '')}
        onInput={event => onChange(event.currentTarget.valueAsNumber as CpuLevel)} />
      {recommended && <span class="karuta-cpu-level-mark" style={{ '--mark-position': at(recommended) }} aria-hidden="true" />}
    </div>
    <div class="karuta-speed-labels" aria-hidden="true"><span>やさしい</span><span>ふつう</span><span>つよい</span></div>
  </fieldset>;
}

export function SpeedSlider({ speed, disabled, onChange }: { speed: number; disabled?: boolean; onChange: (speed: number) => void }) {
  const { fastest, slowest } = speedLimits;
  const position = slowest - speed;
  const seconds = `${speed / 1000}秒／字`;
  return <fieldset class="karuta-setting karuta-speed" disabled={disabled}>
    <legend>読む速さ</legend>
    <div class="karuta-speed-bar" style={{ '--speed-position': `${position / (slowest - fastest) * 100}%` }}>
      <output class="karuta-speed-value">{seconds}</output>
      <input type="range" min={0} max={slowest - fastest} value={position}
        aria-label="読む速さ" aria-valuetext={seconds}
        onInput={event => onChange(slowest - event.currentTarget.valueAsNumber)} />
    </div>
    <div class="karuta-speed-labels" aria-hidden="true"><span>ゆっくり</span><span>ふつう</span><span>速い</span></div>
    {disabled && <p class="karuta-field-note">一括表示では速さを使いません。</p>}
  </fieldset>;
}
