import type { UserSettings } from '@koten/shared/domain/event';
import { useState } from 'preact/hooks';

type Props = { value: UserSettings['writing']; onChange: (value: UserSettings['writing']) => void; compact?: boolean };

export function WritingModeToggle({ value, onChange, compact = false }: Props) {
  const next = value === 'vertical' ? 'horizontal' : 'vertical';
  const [puyo, setPuyo] = useState<'a' | 'b' | undefined>(undefined);
  /** 暗記画面用の小型表示：縦｜横 の2択。今の向きを滑る丸（::before）と aria-pressed で示す。
   * どちら側を押しても反対の向きへ切り替える（2026-12-03 利用者指示）。 */
  if (compact) {
    return <span class="writing-toggle chip-segment" data-value={value} data-puyo={puyo} role="group" aria-label="歌の向き">
      {(['vertical', 'horizontal'] as const).map((mode) => <button type="button" key={mode} aria-pressed={value === mode} aria-label={mode === 'vertical' ? '縦書き' : '横書き'} onClick={() => { setPuyo(old => old === 'a' ? 'b' : 'a'); onChange(next); }}>{mode === 'vertical' ? '縦' : '横'}</button>)}
    </span>;
  }
  return <button class="writing-toggle" type="button" onClick={() => onChange(next)}>{next === 'vertical' ? '縦書きにする' : '横書きにする'}</button>;
}
