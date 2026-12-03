import type { RouteProfileV03 } from './motion/RouteViewportV03.tsx';
import type { ResumeOfferStyleV03 } from './components/NavigationV03.tsx';
import type { DialogMotionStyleV03 } from './motion/dialog-v03.ts';

/**
 * 未裁定のデザイン候補を実機で比べるための切り替え（確認版だけ）。
 * URL の `?resume=outline&route=20&dialog=fade&timer=bar&confirm=close` で選び、この端末のブラウザーに覚える。`?design=reset` で既定へ戻す。
 * 学習設定・同期には載せない。公開版では常に既定値を返す。
 */
/** 暗記時間の見せ方：both＝数字と帯（現行）、bar＝帯だけ、number＝数字だけ。読み上げ用の残り秒数はどれでも残す。 */
export type TimerStyleV03 = 'both' | 'bar' | 'number';
/** 中断・終了の確定後：close＝保存成功後に閉じる動きを見せてから離れる（2026-11-30 採用・既定）、instant＝即座に離れる（旧方式）。 */
export type ConfirmCloseV03 = 'instant' | 'close';
export type DesignCompareV03 = Readonly<{ resume: ResumeOfferStyleV03; route: RouteProfileV03; dialog: DialogMotionStyleV03; timer: TimerStyleV03; confirm: ConfirmCloseV03 }>;
const DEFAULTS: DesignCompareV03 = { resume: 'current', route: 'legacy', dialog: 'scale', timer: 'both', confirm: 'close' };
const KEY = 'hyakunin:design-compare-v03';
const RESUME = ['current', 'outline', 'line'] as const;
const ROUTE = { legacy: 'legacy', '10': '10%', '20': '20%', '30': '30%' } as const;
const DIALOG = ['fade', 'scale'] as const;
const TIMER = ['both', 'bar', 'number'] as const;
const CONFIRM = ['instant', 'close'] as const;
const enabled = import.meta.env?.VITE_HYAKUNIN_KARUTA_PREVIEW === '1';

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? value as T : undefined;
}

export function parseDesignCompareV03(search: string, stored: unknown): DesignCompareV03 {
  const params = new URLSearchParams(search);
  if (params.get('design') === 'reset') return DEFAULTS;
  const base = typeof stored === 'object' && stored !== null ? stored as Record<string, unknown> : {};
  const route = params.get('route') ?? '';
  return {
    resume: pick(params.get('resume'), RESUME) ?? pick(base.resume, RESUME) ?? DEFAULTS.resume,
    route: (ROUTE as Record<string, RouteProfileV03>)[route] ?? pick(base.route, Object.values(ROUTE)) ?? DEFAULTS.route,
    dialog: pick(params.get('dialog'), DIALOG) ?? pick(base.dialog, DIALOG) ?? DEFAULTS.dialog,
    timer: pick(params.get('timer'), TIMER) ?? pick(base.timer, TIMER) ?? DEFAULTS.timer,
    confirm: pick(params.get('confirm'), CONFIRM) ?? pick(base.confirm, CONFIRM) ?? DEFAULTS.confirm,
  };
}

let cached: DesignCompareV03 | undefined;
export function designCompareV03(): DesignCompareV03 {
  if (cached) return cached;
  if (!enabled || typeof window === 'undefined') return cached = DEFAULTS;
  let stored: unknown;
  try { stored = JSON.parse(window.localStorage.getItem(KEY) ?? 'null'); } catch { stored = null; }
  cached = parseDesignCompareV03(window.location.search, stored);
  try { window.localStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* 覚えられなくても表示は続ける */ }
  document.documentElement.dataset.hyDialog = cached.dialog;
  document.documentElement.dataset.hyTimer = cached.timer;
  return cached;
}
