import { Choices } from './controls.tsx';
import { battleThemes, MIN_CARDS, rangeNumbers, themeKeys, themeOf, type BattleRange } from './battle-range.ts';

/** The poems to play: a run of numbers or a theme, with the count beside it, as on the practice screen. */
export function RangePicker({ value, boardSize, onChange }: { value: BattleRange; boardSize: number; onChange: (value: Partial<BattleRange>) => void }) {
  const total = rangeNumbers(value).length;
  const number = (input: HTMLInputElement, fallback: number) => {
    const entered = Math.min(100, Math.max(1, Math.round(Number(input.value)) || fallback));
    input.value = String(entered);
    return entered;
  };
  return <div class="karuta-battle-range">
    <Choices label="出題範囲" value={value.scope} values={['number', 'theme'] as const} oneLine
      format={(item) => item === 'number' ? '歌番号で選ぶ' : 'テーマで選ぶ'} onChange={(scope) => onChange({ scope })} />
    {value.scope === 'theme' && <Choices label="テーマ" value={value.theme} values={themeKeys} compact
      format={(key) => battleThemes.find((theme) => theme.key === key)!.label} onChange={(theme) => onChange({ theme })} />}
    <div class="karuta-range-bubble" role="group" aria-label="出題する歌">
      {value.scope === 'theme' ? <span>{themeOf(value.theme).label}の歌</span> : <span class="karuta-range-bubble__fields">
        <input aria-label="最初の番" type="number" inputMode="numeric" min="1" max="100" value={value.rangeFrom}
          onChange={(event) => { const n = number(event.currentTarget, 1); onChange({ rangeFrom: Math.min(n, value.rangeTo), rangeTo: Math.max(n, value.rangeTo) }); }} />
        <span aria-hidden="true">〜</span>
        <input aria-label="最後の番" type="number" inputMode="numeric" min="1" max="100" value={value.rangeTo}
          onChange={(event) => { const n = number(event.currentTarget, 100); onChange({ rangeFrom: Math.min(n, value.rangeFrom), rangeTo: Math.max(n, value.rangeFrom) }); }} />
        <span>番</span></span>}
      <b class="karuta-range-bubble__count">{total}<small>首</small></b>
    </div>
    {total < MIN_CARDS ? <p class="karuta-level-note karuta-level-note--center" role="alert">対戦には{MIN_CARDS}首以上が必要です。範囲を広げてください。</p>
      : total < boardSize && <p class="karuta-level-note karuta-level-note--center" role="status">この範囲は{total}首なので、札は{total}枚になります。</p>}
  </div>;
}
