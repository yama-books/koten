import { useRef } from 'preact/hooks';
import { normalizeRange } from '../../domain/range.ts';

type End = 'from' | 'to';
type Range = ReturnType<typeof normalizeRange>;

export function PoemRangeSlider({ value, onChange, showSummary = true }: { value: Range; onChange: (value: Range) => void; showSummary?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const lower = useRef<HTMLInputElement>(null);
  const upper = useRef<HTMLInputElement>(null);
  const drag = useRef<{ pointer: number; end: End | null; initial: number }>();

  function setEnd(end: End, next: number) {
    onChange(end === 'from' ? { ...value, from: Math.min(next, value.to) }
      : { ...value, to: Math.max(next, value.from) });
  }

  function atPosition(x: number) {
    const box = track.current!.getBoundingClientRect();
    return Math.max(1, Math.min(100, 1 + Math.round(99 * (x - box.left) / box.width)));
  }

  function focus(end: End) {
    (end === 'from' ? lower : upper).current?.focus({ preventScroll: true });
  }

  return <div class="poem-range-slider">
    <div class="poem-range-control"
      onKeyDown={event => { delete event.currentTarget.dataset.pointer; }}
      onPointerDown={event => {
        // 指やマウスで持ったときは、キーボード用の焦点の輪（二重丸）を出さない。
        event.currentTarget.dataset.pointer = '';
        if (!event.isPrimary || event.button !== 0) return;
        const next = atPosition(event.clientX);
        const left = Math.abs(next - value.from);
        const right = Math.abs(next - value.to);
        const end = value.from === value.to && next === value.from ? null
          : left < right || (left === right && next < value.from) ? 'from' : 'to';
        drag.current = { pointer: event.pointerId, end, initial: next };
        event.currentTarget.setPointerCapture(event.pointerId);
        if (end) { focus(end); setEnd(end, next); }
      }}
      onPointerMove={event => {
        const held = drag.current;
        if (!held || held.pointer !== event.pointerId) return;
        const next = atPosition(event.clientX);
        if (!held.end && next !== held.initial) {
          held.end = next < held.initial ? 'from' : 'to';
          focus(held.end);
        }
        if (held.end) setEnd(held.end, next);
      }}
      onLostPointerCapture={() => { drag.current = undefined; }}>
      <div ref={track} class="poem-range-track" aria-hidden="true">
        <span style={{ insetInlineStart: ((value.from - 1) / 99 * 100) + '%',
          insetInlineEnd: ((100 - value.to) / 99 * 100) + '%' }} />
      </div>
      <input ref={lower} type="range" min={1} max={100} step={1} value={value.from}
        aria-label="範囲の始め" aria-valuemax={value.to} aria-valuetext={value.from + '番'}
        onInput={event => { setEnd('from', event.currentTarget.valueAsNumber); event.currentTarget.valueAsNumber = Math.min(event.currentTarget.valueAsNumber, value.to); }} />
      <input ref={upper} type="range" min={1} max={100} step={1} value={value.to}
        aria-label="範囲の終わり" aria-valuemin={value.from} aria-valuetext={value.to + '番'}
        onInput={event => { setEnd('to', event.currentTarget.valueAsNumber); event.currentTarget.valueAsNumber = Math.max(event.currentTarget.valueAsNumber, value.from); }} />
    </div>
    {showSummary && <div class="poem-range-summary">
      <output>{value.from}〜{value.to}番（{value.to - value.from + 1}首）</output>
      <button type="button" onClick={() => onChange({ from: 1, to: 100 })}>全100首に戻す</button>
    </div>}
  </div>;
}
