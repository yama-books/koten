import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { Level } from './engine.ts';
import type { promotionProgress } from './promotion.ts';

/** クリア条件：小さな達成リングだけを出し、タップでミニふきだしに中身を出す。判定規則には触れない。 */
export function PromotionChecklist({ level, progress, cleared }: {
  level: Level; progress: ReturnType<typeof promotionProgress>; cleared: boolean;
}) {
  const { rounds, roundsNeeded, poems, poemsNeeded, correct, percentNeeded } = progress;
  const rate = poems ? Math.floor(correct * 100 / poems) + '%' : '—';
  const rows = [
    { label: '最後まで練習', value: rounds + '/' + roundsNeeded + '回', met: rounds >= roundsNeeded, part: rounds / roundsNeeded },
    { label: '異なる歌', value: poems + '/' + poemsNeeded + '首', met: poems >= poemsNeeded, part: poems / poemsNeeded },
    { label: '上の句で正解', value: rate + '/' + percentNeeded + '%', met: poems > 0 && correct * 100 >= percentNeeded * poems, part: poems ? correct / poems * 100 / percentNeeded : 0, starred: true },
  ];
  const met = cleared ? rows.length : rows.filter(row => row.met).length;
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const arc = 2 * Math.PI * 7;
  return <div class="karuta-promotion" ref={root} data-cleared={cleared || undefined}>
    <button type="button" class="karuta-promotion-chip" aria-expanded={open} aria-controls={id}
      aria-label={`難易度 ${level} のクリア条件 ${met}/${rows.length}${cleared ? ' クリア済み' : ''}`} onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" class="track" />
        {met > 0 && <circle cx="9" cy="9" r="7" class="fill" stroke-dasharray={`${arc * met / rows.length} ${arc}`} transform="rotate(-90 9 9)" />}</svg>
      <span>{cleared ? 'クリア済み' : 'クリア条件'}</span><b>{met}/{rows.length}</b>
    </button>
    {open && <div class="karuta-promotion-bubble" id={id} role="group" aria-label={`難易度 ${level} のクリア条件`}>
      <ul class="karuta-condition-list">
        {rows.map(row => <li key={row.label}>
          <span class="karuta-condition-mark" data-met={row.met || undefined} aria-label={row.met ? '達成' : '未達成'}>{row.met
            ? <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" /><path d="M4.6 8.4 7 10.7 11.6 5.6" /></svg>
            : <MiniPie part={row.part} />}</span>
          <span>{row.label}{row.starred && <sup class="karuta-condition-star">＊</sup>}</span><strong>{row.value}</strong>
        </li>)}
      </ul>
      <p class="karuta-condition-note">＊直近2回・各歌の最初の挑戦<br />＊お手付きなし。最後の一枚を除く。</p>
    </div>}
  </div>;
}

/** 未達成の条件の、どこまで進んだかを小さな塗りの円で示す（2026-12-03 利用者指示）。表示だけで判定には使わない。 */
function MiniPie({ part }: { part: number }) {
  const value = Math.max(0, Math.min(1, Number.isFinite(part) ? part : 0));
  const angle = value * 2 * Math.PI;
  const x = 8 + 6.5 * Math.sin(angle), y = 8 - 6.5 * Math.cos(angle);
  return <svg viewBox="0 0 16 16" aria-hidden="true"><circle class="track" cx="8" cy="8" r="6.5" />
    {value >= 1 ? <circle class="slice" cx="8" cy="8" r="6.5" />
      : value > 0 && <path class="slice" d={`M8 8 L8 1.5 A6.5 6.5 0 ${value > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`} />}
    <circle class="rim" cx="8" cy="8" r="6.5" /></svg>;
}
