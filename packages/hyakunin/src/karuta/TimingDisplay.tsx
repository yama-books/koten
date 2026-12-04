import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { countdownDisplay, formatAcquisitionTime } from './timing-display.ts';

/** Uses the real monotonic engine deadline. Fractional motion is visual only.
 * Never dispatches a timer action or updates the parent game on every frame. */
export function StudyCountdown({ deadline, totalMs, frozenMs }: { deadline: number | null; totalMs: number;
  /** 一時停止中の残り時間。与えたら静止表示し、RAF を回さない。 */
  frozenMs?: number | null }) {
  const at = (now: number) => frozenMs != null ? now + frozenMs : deadline ?? now;
  const [seconds, setSeconds] = useState(() => countdownDisplay(at(performance.now()), totalMs, performance.now()).seconds);
  const fill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    let previous = -1;
    const frozen = frozenMs != null ? performance.now() + frozenMs : null;
    const draw = (now: number) => {
      const next = countdownDisplay(frozen ?? deadline ?? now, totalMs, now);
      if (fill.current) fill.current.style.transform = 'scaleX(' + next.fraction + ')';
      if (next.seconds !== previous) { previous = next.seconds; setSeconds(previous); }
      if (frozen === null && next.fraction > 0 && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) draw(performance.now());
    };
    draw(performance.now());
    document.addEventListener('visibilitychange', resume);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', resume); };
  }, [deadline, totalMs, frozenMs]);
  return <>
    <output class="karuta-memorize-number" aria-live="off" aria-label={'残り' + seconds + '秒'}>
      <span class="karuta-count-digit">{seconds}</span><small>秒</small>
    </output>
    <div class="karuta-memorize-meter karuta-smooth-meter" role="progressbar" aria-label="暗記時間の残り"
      aria-valuemin={0} aria-valuemax={totalMs / 1000} aria-valuenow={Math.min(seconds, totalMs / 1000)}>
      <span ref={fill} />
    </div>
  </>;
}

/** No fabricated times: freeze the exact recorded elapsed value when valid.
 * Inactive, invalid or lower-verse timings remain unmeasured (—). */
export function AcquisitionClock({ started, running, elapsed, valid }: {
  started: number | null; running: boolean; elapsed: number | null; valid: boolean;
}) {
  const value = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    let previous = '';
    const draw = (now: number) => {
      const text = valid && elapsed !== null ? formatAcquisitionTime(elapsed)
        : running && valid && started !== null ? formatAcquisitionTime(now - started) : '—';
      if (value.current && text !== previous) { value.current.textContent = text; previous = text; }
      if (running && valid && started !== null && elapsed === null && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const resume = () => { cancelAnimationFrame(frame); if (!document.hidden) draw(performance.now()); };
    draw(performance.now());
    document.addEventListener('visibilitychange', resume);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', resume); };
  }, [started, running, elapsed, valid]);
  return <output class="karuta-acquisition-clock" aria-live="off" aria-label="取るまでの時間">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="14" r="8"/><path d="M12 10v4l3 2M9 2h6M12 2v4"/></svg>
    <span class="karuta-acquisition-value" ref={value}>—</span><small>秒</small>
  </output>;
}
