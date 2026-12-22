import { MAX_BOUTS, weekOf, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';

export type Bout = 'W' | 'L' | 'D';
/** What the service answers: this week's table and the last one's. */
export type BanzukeView = { week: number; now: Standing; last: Standing };
const WEEK_KEY = 'hyakunin.karuta.week-bouts.v1';
const TOKEN_KEY = 'hyakunin.karuta.banzuke.v1';

const read = (key: string) => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as Record<string, unknown> | null; } catch { return null; } };
const write = (key: string, value: object) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

function bouts(now: number): [id: string, result: Bout][] {
  const stored = read(WEEK_KEY);
  if (stored?.v !== 1 || stored.week !== weekOf(now) || !Array.isArray(stored.bouts)) return [];
  return (stored.bouts as unknown[]).filter((bout): bout is [string, Bout] =>
    Array.isArray(bout) && typeof bout[0] === 'string' && ['W', 'L', 'D'].includes(bout[1] as string)).slice(0, MAX_BOUTS);
}

/** This week's random matches on this device, oldest first. Nobody else sees them. */
export const weekBouts = (now = Date.now()): Bout[] => bouts(now).map(([, result]) => result);

/** Keeps the first fifteen results of a week; a match already kept is not counted twice. */
export function addBout(matchId: string, result: Bout, now = Date.now()): void {
  const kept = bouts(now);
  if (kept.length >= MAX_BOUTS || kept.some(([id]) => id === matchId)) return;
  write(WEEK_KEY, { v: 1, week: weekOf(now), bouts: [...kept, [matchId, result]] });
}

/** The random token of a person who chose to be on the banzuke; without one the service hears nothing about them. */
export function banzukeToken(): string | undefined {
  const stored = read(TOKEN_KEY);
  return stored?.v === 1 && typeof stored.token === 'string' && /^[0-9a-f]{64}$/.test(stored.token) ? stored.token : undefined;
}

export function joinBanzuke(): boolean {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) => value.toString(16).padStart(2, '0')).join('');
  return banzukeToken() !== undefined || write(TOKEN_KEY, { v: 1, token });
}

async function post<T>(endpoint: string, route: string, body: object): Promise<T> {
  const response = await fetch(endpoint + '/v1/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    credentials: 'same-origin', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error('SERVICE_UNAVAILABLE');
  return await response.json() as T;
}

export function readBanzuke(endpoint: string): Promise<BanzukeView> {
  const token = banzukeToken();
  return post<BanzukeView>(endpoint, 'banzuke', token ? { token } : {});
}

/** The service erases its record first; the token is forgotten only after that, so a failure can be tried again. */
export async function leaveBanzuke(endpoint: string): Promise<void> {
  const token = banzukeToken();
  if (!token) return;
  await post(endpoint, 'banzuke/leave', { token });
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* Nothing is kept for it any more. */ }
}
