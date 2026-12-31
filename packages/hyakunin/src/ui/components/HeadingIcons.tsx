/** ホームの下のほうの見出しに添える小さな絵記号（2026-12-31 利用者指示）。意味は隣の文字が伝えるので、読み上げからは外す。 */
const shape = { class: 'heading-icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' } as const;

/** 絵の具のパレット。 */
export function PaletteIcon() {
  return <svg {...shape}>
    <path d="M12 3.2C6.9 3.2 3 6.9 3 11.8s3.9 9 8.7 9c1.3 0 2-.9 2-1.9 0-1.4-1.2-1.7-1.2-2.9 0-1 .8-1.7 1.9-1.7h2.3c2.6 0 4.3-1.7 4.3-4.2 0-4-4-6.9-9-6.9z" />
    <g fill="currentColor" stroke="none"><circle cx="7.4" cy="11.6" r="1.35" /><circle cx="10.2" cy="7.6" r="1.35" /><circle cx="15" cy="7.9" r="1.35" /></g>
  </svg>;
}

/** 角丸のアイコンが並んだ形。 */
export function AppsIcon() {
  return <svg {...shape}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2.1" /><rect x="13.5" y="3.5" width="7" height="7" rx="2.1" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2.1" /><rect x="13.5" y="13.5" width="7" height="7" rx="2.1" fill="currentColor" />
  </svg>;
}
