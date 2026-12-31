import { drawNameCode, isProvisional, playerName, playerReading } from '../../../../services/karuta-battle/player-names.mjs';

const KEY = 'hyakunin.karuta.player-name.v1';
let session = '';

/** This device's name code: given once, then kept. There is no way to choose it (2026-12-22 利用者指示).
 * A provisional name such as 猫の少将 is traded once for one of the approved names. */
export function myNameCode(): string {
  const kept = keptNameCode();
  if (kept) return kept;
  session ||= drawNameCode();
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, code: session })); } catch { /* The name lasts for this visit. */ }
  return session;
}

/** The name to share with the player's other devices. Nothing is drawn here, so a device that has none yet shares none. */
export function keptNameCode(): string | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v?: unknown; code?: unknown } | null;
    if (stored?.v === 1 && playerName(stored.code) && !isProvisional(stored.code)) return stored.code as string;
  } catch { /* An unreadable name is not shared. */ }
  return undefined;
}

/** Takes the name of the sync group, so a device that lost its storage gets the same name back (2026-12-31 利用者指示). */
export function adoptNameCode(code: string): void {
  if (!playerName(code) || isProvisional(code) || code === keptNameCode()) return;
  session = code;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, code })); } catch { /* The name lasts for this visit. */ }
}
export { playerName, playerReading };
