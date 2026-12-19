import { ADMISSION_LIMITS } from '../../tools/karuta-battle/admission.mjs';

export { ADMISSION_LIMITS };
export const DATASET = 'fiction-v1';
export const TICKET_MS = 15_000;
export const LOBBY_MS = 180_000;
export const PENDING_MS = 30_000;
export const DAY_MS = 86_400_000;

export function reservationDays(start, end) {
  const first = Math.floor(start / DAY_MS);
  const last = Math.floor((end - 1) / DAY_MS);
  return first === last ? [first] : [first, last];
}

export function capacityError({ rooms, seats }, capacity) {
  if (seats + capacity > ADMISSION_LIMITS.seats || rooms >= ADMISSION_LIMITS.rooms) return 'SERVICE_BUSY';
  return null;
}

const hex = (bytes) => Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
export const randomId = () => hex(crypto.getRandomValues(new Uint8Array(16)));
export const digest = async (...parts) => hex(new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts))),
));
export const capability = (value) => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
export const longCapability = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function shortCode() {
  const entropy = new Uint32Array(1);
  do crypto.getRandomValues(entropy);
  while (entropy[0] >= 4_294_000_000);
  return String(entropy[0] % 1_000_000).padStart(6, '0');
}

export class Buckets {
  constructor(maxKeys, idleMs = 60_000) {
    this.maxKeys = maxKeys;
    // A key idle this long has refilled; slow buckets pass their refill period so a pause never resets them early.
    this.idleMs = idleMs;
    this.entries = new Map();
  }

  take(key, now, refill, burst) {
    let entry = this.entries.get(key);
    if (!entry && this.entries.size >= this.maxKeys) {
      for (const [id, value] of this.entries) {
        if (now - value.at >= this.idleMs) this.entries.delete(id);
      }
      if (this.entries.size >= this.maxKeys) return false;
    }
    entry ??= { at: now, tokens: burst };
    entry.tokens = Math.min(burst, entry.tokens + Math.max(0, now - entry.at) * refill / 1000);
    entry.at = Math.max(entry.at, now);
    this.entries.set(key, entry);
    if (entry.tokens < 1) return false;
    entry.tokens--;
    return true;
  }

  /** Whether a take would succeed now, without spending. */
  available(key, now, refill, burst) {
    const entry = this.entries.get(key);
    if (!entry) return this.entries.size < this.maxKeys || [...this.entries.values()].some((value) => now - value.at >= this.idleMs);
    return Math.min(burst, entry.tokens + Math.max(0, now - entry.at) * refill / 1000) >= 1;
  }
}
