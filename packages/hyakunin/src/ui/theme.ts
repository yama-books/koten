/**
 * 配色の切り替え（2026-12-03 利用者裁定、docs/integration/2026-11-28-hyakunin/THEME-RULING-2026-12-03.md）。
 * 強調・枠・淡い地の 3 色だけを替える。紙・墨・罫線・習熟度の色は替えない。
 * 選んだ配色はこの端末のブラウザーにだけ覚える。学習設定・同期には載せない。
 */
export type ThemeId = 'ume' | 'fuji' | 'ai' | 'wakatake' | 'sumi';
export type Theme = Readonly<{ id: ThemeId; name: string; note: string; focus: string; wisteria: string; soft: string }>;

export const themes: readonly Theme[] = [
  { id: 'ume', name: '梅', note: 'かるたと同じ', focus: 'oklch(50% 0.12 12)', wisteria: 'oklch(65% 0.11 15)', soft: 'oklch(95% 0.025 40)' },
  { id: 'fuji', name: '藤', note: '前の紫', focus: 'oklch(47% 0.16 300)', wisteria: 'oklch(60% 0.14 305)', soft: 'oklch(91% 0.035 305)' },
  { id: 'ai', name: '藍', note: '落ち着いた青', focus: 'oklch(45% 0.11 255)', wisteria: 'oklch(58% 0.10 250)', soft: 'oklch(94% 0.025 245)' },
  { id: 'wakatake', name: '若竹', note: 'やわらかい緑', focus: 'oklch(46% 0.09 160)', wisteria: 'oklch(60% 0.09 155)', soft: 'oklch(94% 0.03 150)' },
  { id: 'sumi', name: '墨', note: '色を使わない', focus: 'oklch(30% 0.02 55)', wisteria: 'oklch(55% 0.02 60)', soft: 'oklch(93% 0.012 78)' },
];
export const defaultTheme: ThemeId = 'ume';
const KEY = 'hyakunin:theme';

export function savedTheme(): ThemeId {
  try {
    const value = window.localStorage?.getItem(KEY);
    return themes.some(theme => theme.id === value) ? value as ThemeId : defaultTheme;
  } catch { return defaultTheme; }
}

export function applyTheme(id: ThemeId) {
  const theme = themes.find(item => item.id === id) ?? themes[0]!;
  const root = document.documentElement;
  root.dataset.hyTheme = theme.id;
  root.style.setProperty('--color-focus', theme.focus);
  root.style.setProperty('--color-wisteria', theme.wisteria);
  root.style.setProperty('--color-wisteria-soft', theme.soft);
}

export function chooseTheme(id: ThemeId) {
  applyTheme(id);
  try { window.localStorage?.setItem(KEY, id); } catch { /* 覚えられなくても今の画面は替える */ }
}
