import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { normalizeRange } from '../../domain/range.ts';
import { PoemRangeSlider } from './PoemRangeSlider.tsx';
import './home-range-v02.css';

type Range = ReturnType<typeof normalizeRange>;

// 首数の吹き出しを押したときの動き。意味はなく、押すたびに順に変わる。
const bubbleMoves = ['hop', 'shake', 'roll', 'jelly', 'flip', 'swing', 'beat', 'rise', 'tada', 'pop', 'dance', 'boing', 'spiral', 'tumble'] as const;

/** Presentation only. Home retains its existing range state and start handlers. */
export function HomeRangePickerV02({ from, to, onChange, help, children }: {
  from: number; to: number; onChange: (range: Range) => void;
  help: ComponentChildren; children: ComponentChildren;
}) {
  const range = normalizeRange(from, to);
  // 「全範囲」で戻すとき、数字を数え上げて見せる（記録する範囲はすぐに 1〜100 にする）。
  const [shown, setShown] = useState<Range | null>(null);
  const [spin, setSpin] = useState(0);
  const [hop, setHop] = useState(0);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const stopRoll = () => { cancelAnimationFrame(frame.current); setShown(null); };
  const reset = () => {
    stopRoll();
    setSpin(count => count + 1);
    const start = range;
    onChange({ from: 1, to: 100 });
    if (typeof requestAnimationFrame !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const began = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - began) / 550);
      if (k >= 1) { setShown(null); return; }
      const e = 1 - (1 - k) ** 3;
      setShown({ from: Math.round(start.from + (1 - start.from) * e), to: Math.round(start.to + (100 - start.to) * e) });
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const view = shown ?? { from, to };
  const shownRange = shown ?? range;
  return <div class="hy-range-v02">
    <div class="hy-range-v02-heading">
      <h2>出題範囲</h2>
      <details class="hy-range-v02-help" onKeyDown={event => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}>
        <summary aria-label="出題方法の説明"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.1 1.9c-1 .7-1.6 1.1-1.6 2.6M12 16.5h.01" stroke-linecap="round"/></svg></summary>
        <div class="hy-range-v02-help-body">{help}</div>
      </details>
      <button type="button" class="hy-range-v02-reset" aria-label="全100首に戻す" onClick={reset}>
        {/* 矢印はミッションの「復習する」と同じ ↺（2026-12-03 利用者指示）。 */}<svg key={spin} class="hy-range-v02-reset__mark" data-spin={spin > 0 || undefined} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="4">
          {/* ↺ の形（太い輪・直角に尖った矢尻）を左へ90度回して描く。矢尻は左下で、腕を長めにしてはっきり見せる（2026-12-04 利用者指示）。 */}
          <path d="M17.8 17.6A7 7 0 1 0 7.9 17.6" /><path d="M3 18.35H8.65V12.7" /></svg>全範囲
      </button>
    </div>
    <div class="hy-range-v02-fields" onFocusOut={event => {
      // Preserve intermediate edits until leaving the pair; use the existing
      // normalizer for blank, invalid or reverse-order values.
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
        onChange(range);
      }
    }}>
      <input aria-label="最初の番" type="number" inputMode="numeric" min="1" max="100" step="1"
        value={view.from === 0 ? '' : view.from} onInput={event => (stopRoll(), onChange({ from: Number(event.currentTarget.value), to }))} />
      <span class="hy-range-v02-tilde" aria-hidden="true">〜</span>
      <input aria-label="最後の番" type="number" inputMode="numeric" min="1" max="100" step="1"
        value={view.to === 0 ? '' : view.to} onInput={event => (stopRoll(), onChange({ from, to: Number(event.currentTarget.value) }))} />
      <output class="hy-range-v02-count" aria-label="選択した歌の首数" onPointerDown={event => { if (event.button === 0) setHop(count => count + 1); }}><span key={hop} data-hop={hop ? bubbleMoves[(hop - 1) % bubbleMoves.length] : undefined}><strong>{shownRange.to - shownRange.from + 1}</strong><small>首</small></span></output>
    </div>
    <div class="hy-range-v02-slider" key={spin} data-boing={spin > 0 || undefined}>
      <PoemRangeSlider value={shownRange} onChange={next => { stopRoll(); onChange(next); }} showSummary={false} />
    </div>
    <div class="hy-range-v02-start">
      {children}
    </div>
  </div>;
}
