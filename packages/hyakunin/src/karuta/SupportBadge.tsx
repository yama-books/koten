import { useId, useState } from 'preact/hooks';
import type { PoemSupport, SupportGuidance } from './support-evidence.ts';

/**
 * かるた系の終了画面に出す小さな案内（APP-007・2026-11-29、裁定文書 §12・§13）。
 *
 * **案内は最小限にする**（依頼者・2026-11-29）。ピクトグラムと短い言葉のバッジだけを出し、
 * 押したときに一文の吹き出しを開く。伸びる余地がその場にある歌には何も出さない。
 * 文言はここにまとめる（監査用の一覧は `docs/integration/2026-11-28-hyakunin/support-wording.md`）。
 */
type Copy = { label: string; tone: 'rest' | 'step' | 'done'; text: string };

const CEILING_TEXT: Readonly<Record<string, string>> = {
  weak: '手がかりを減らすと伸びます。',
  assisted: '手がかりを減らすと伸びます。',
  select: '手がかりなしで取ると伸びます。',
  board: '紛らわしい札と並べて取ると伸びます。',
  selfKnown: 'かるたで取ると伸びます。',
  selfHard: 'かるたで取ると伸びます。',
};

export function supportCopy(support: PoemSupport): Copy | null {
  switch (support.guidance) {
    case 'daily': return { label: 'また明日', tone: 'rest',
      text: '今日の分はもう入りました。また明日取ると伸びます。' + (support.strongerToday ? '手がかりを減らすと、今日も伸びます。' : '') };
    case 'ceiling': return { label: '次の一歩', tone: 'step', text: CEILING_TEXT[support.ceilingClass ?? ''] ?? 'かるたで取ると伸びます。' };
    case 'spaced': return { label: '別の日に', tone: 'rest', text: '別の日に、お手つきなしで取ると伸びます。' };
    case 'full': return { label: 'かるた満点', tone: 'done', text: 'かるたの分は満点です。ここからは暗記で伸びます。' };
    case 'memorized': return { label: '暗記ずみ', tone: 'done', text: '暗記で満点です。かるたはポイントになります。' };
    default: return null;
  }
}

const ICONS: Readonly<Record<SupportGuidance, string>> = {
  daily: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z',
  ceiling: 'M4 19h5v-5h5V9h5V5',
  spaced: 'M4 6.5h16v13H4zM4 10.5h16M8.5 4v4M15.5 4v4',
  full: 'M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z',
  memorized: 'M5.5 4.5h8.5a3 3 0 0 1 3 3v12H8.5a3 3 0 0 1-3-3zM9 12l2 2 3.5-3.8',
};

export function SupportBadge({ support, index = 0 }: { support: PoemSupport; index?: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const copy = supportCopy(support);
  if (!copy || !support.guidance) return null;
  return <span class="support-badge-wrap" style={{ '--i': index }}>
    <button type="button" class={`support-badge support-badge--${copy.tone}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={ICONS[support.guidance]} /></svg>{copy.label}
    </button>
    <span id={id} class="support-bubble" role="note" hidden={!open}>{copy.text}</span>
  </span>;
}
