import { drawNameCode, isProvisional, playerName, playerReading } from '../../../../services/karuta-battle/player-names.mjs';

const KEY = 'hyakunin.karuta.player-name.v1';
let session = '';

/** This device's name code: given once, then kept. There is no way to choose it (2026-12-22 利用者指示).
 * A provisional name such as 猫の少将 is traded once for one of the approved names. */
export function myNameCode(): string {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v?: unknown; code?: unknown } | null;
    if (stored?.v === 1 && playerName(stored.code) && !isProvisional(stored.code)) return stored.code as string;
  } catch { /* Unreadable storage gets a new name below. */ }
  session ||= drawNameCode();
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, code: session })); } catch { /* The name lasts for this visit. */ }
  return session;
}
export { playerName, playerReading };
