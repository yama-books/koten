import type { UserSettings } from '@koten/shared/domain/event';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { springDial } from '../list-motion.ts';
import { ReadingToggle } from './ReadingToggle.tsx';
import { WritingModeToggle } from './WritingModeToggle.tsx';

type Props = {
  reading: UserSettings['reading'];
  writing: UserSettings['writing'];
  onReading: (value: UserSettings['reading']) => void;
  onWriting: (value: UserSettings['writing']) => void;
  /** 表記の切り替えを出すか。本番は原文だけなので出さない。 */
  showReading?: boolean;
  /** 初回だけの「タップで表記を変更できます」。 */
  firstHint?: boolean;
  /** 何首目か（1 から）。 */
  ordinal: number;
  total: number;
  /** 円の塗り（0〜100）。 */
  percent: number;
};

/**
 * 歌の上の操作の列（2026-12-03 利用者指示）。出題画面と「歌を確認」で同じ規則にする。
 * 縦横の切り替えは画面の幅の中央に固定し、表記の切り替えはその左に右寄せ、円は右端。
 */
export function PoemToolbar({ reading, writing, onReading, onWriting, showReading = true, firstHint = false, ordinal, total, percent }: Props) {
  return (
    <section class={`session-controls poem-toolbar${showReading ? '' : ' session-controls--solo'}`}>
      <div class="poem-toolbar__start">
        {showReading && <ReadingToggle compact showState firstHint={firstHint} value={reading} onChange={onReading} />}
      </div>
      <div class="poem-toolbar__center">
        <WritingModeToggle compact value={writing} onChange={onWriting} />
      </div>
      <ProgressDial ordinal={ordinal} total={total} percent={percent} />
    </section>
  );
}

/** 「〇首目／〇首」の円（出題画面・歌を確認・札流しで共通）。増えた分だけ「びよーん」と伸ばす。 */
export function ProgressDial({ ordinal, total, percent, label = "セッションの進捗" }: { ordinal: number; total: number; percent: number; label?: string }) {
  const count = Math.max(1, total);
  const steps = Array.from({ length: count }, (_, index) => {
    const strength = count === 1 ? 100 : Math.round(40 + (60 * index) / (count - 1));
    return `color-mix(in oklch, var(--color-focus) ${strength}%, var(--color-wisteria-soft)) ${(360 * index) / count}deg ${(360 * (index + 1)) / count}deg`;
  }).join(', ');
  // 増えた分だけ「びよーん」と伸ばす。動きを減らす設定では springDial が何もしない。
  const ring = useRef<HTMLSpanElement>(null);
  const shown = useRef(percent);
  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = percent;
    springDial(ring.current, from, percent);
  }, [percent]);
  return (
    <div class="session-dial">
      <div class="session-dial__pie" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${ordinal}首目/${total}首`}>
        <span ref={ring} class="session-dial__ring" aria-hidden="true" style={{ '--hy-dial': percent, '--hy-dial-steps': steps }} />
        <span class="session-dial__text" aria-hidden="true">
          <span class="session-dial__now"><b>{ordinal}</b><small>首目</small></span>
          <svg class="session-dial__bar" viewBox="0 0 40 4" aria-hidden="true"><path d="M2 2.6 Q20 1.2 38 2.2" /></svg>
          <span class="session-dial__all"><b>{total}</b><small>首</small></span>
        </span>
      </div>
    </div>
  );
}

/** 1〜100 を漢数字にする（歌番号の縦書き用）。 */
export function kanjiNumber(value: number): string {
  const digits = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (value >= 100) return '百';
  const tens = Math.floor(value / 10), ones = value % 10;
  return `${tens === 0 ? '' : tens === 1 ? '十' : `${digits[tens]}十`}${digits[ones]}`;
}

/** 歌番号。縦書きは漢数字で歌の右上、横書きは算用数字で1行目の上。本文と同じ書体で、数字を大きく「番」を小さく。 */
export function PoemNumber({ cardNo, writing }: { cardNo: number; writing: UserSettings['writing'] }) {
  return (
    <span class="progress question-number" aria-live="polite" aria-label={`${cardNo}番`}>
      <span aria-hidden="true">{writing === 'vertical' ? kanjiNumber(cardNo) : cardNo}</span><small aria-hidden="true">番</small>
    </span>
  );
}
