/** Display preferences are independent of round settings and learning records. */
const preferenceKey = 'hyakunin:karuta-acquisition-clock';
export function loadAcquisitionClock(): boolean {
  try { return localStorage.getItem(preferenceKey) !== 'off'; } catch { return true; }
}
export function saveAcquisitionClock(visible: boolean): boolean {
  try { localStorage.setItem(preferenceKey, visible ? 'on' : 'off'); return true; } catch { return false; }
}
export function countdownDisplay(deadline: number, totalMs: number, now: number) {
  const left = Math.max(0, deadline - now);
  return { seconds: Math.ceil(left / 1000), fraction: totalMs > 0 ? Math.min(1, left / totalMs) : 0 };
}
export function formatAcquisitionTime(ms: number): string {
  // Truncate hundredths, never display a value before it has elapsed.
  const hundredths = Math.max(0, Math.floor(ms / 10));
  return String(Math.floor(hundredths / 100)).padStart(2, '0') + '.' + String(hundredths % 100).padStart(2, '0');
}
