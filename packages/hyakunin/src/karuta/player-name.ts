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

/** A sync group's name and when it was first given to the group (0 when an older version gave it). The earliest name stays. */
export type GroupName = { code: string; since: number };

/** The name this device already knows the group by. It outlives a reload, so a later name cannot replace it. */
export function keptGroupName(house: string): GroupName | undefined {
  const code = keptNameCode();
  if (code === undefined) return undefined;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { house?: unknown; since?: unknown } | null;
    if (stored?.house === house && typeof stored.since === 'number') return { code, since: stored.since };
  } catch { /* An unreadable name belongs to no group. */ }
  return undefined;
}

/** Takes the name of the sync group, so a device that lost its storage gets the same name back (2026-12-31 利用者指示). */
export function adoptGroupName(house: string, { code, since }: GroupName): void {
  if (!playerName(code) || isProvisional(code)) return;
  session = code;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, code, house, since })); } catch { /* The name lasts for this visit. */ }
}
export { playerName, playerReading };
