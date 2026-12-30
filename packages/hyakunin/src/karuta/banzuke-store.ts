import { countedBouts, MAX_CPU_BOUTS, weekOf, type ShownTitle, type Standing } from '../../../../services/karuta-battle/banzuke.mjs';
import { myCat } from './player-cat.ts';
import { myNameCode } from './player-name.ts';

export type Bout = 'W' | 'L' | 'D';
/** What the service answers: this week's table and the last one's. */
export type BanzukeView = { week: number; now: Standing; last: Standing };
const WEEK_KEY = 'hyakunin.karuta.week-bouts.v1';
const TOKEN_KEY = 'hyakunin.karuta.banzuke.v1';
const UNSENT_KEY = 'hyakunin.karuta.banzuke-unsent.v1';
const RANK_KEY = 'hyakunin.karuta.banzuke-rank.v1';

const read = (key: string) => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as Record<string, unknown> | null; } catch { return null; } };
const write = (key: string, value: object) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

type OwnBout = [id: string, result: Bout, cpu?: 'cpu'];
function bouts(now: number): OwnBout[] {
  const stored = read(WEEK_KEY);
  if (stored?.v !== 1 || stored.week !== weekOf(now) || !Array.isArray(stored.bouts)) return [];
  return (stored.bouts as unknown[]).filter((bout): bout is OwnBout =>
    Array.isArray(bout) && typeof bout[0] === 'string' && ['W', 'L', 'D'].includes(bout[1] as string));
}

/** This week's random and CPU matches on this device, oldest first. Nobody else sees them. */
export const weekBouts = (now = Date.now()): Bout[] => bouts(now).map(([, result]) => result);

/** Keeps the results that count this week, as the ranking does; a match already kept is not counted twice. */
export function addBout(matchId: string, result: Bout, now = Date.now(), cpu = false): void {
  const kept = bouts(now);
  if (kept.some(([id]) => id === matchId)) return;
  write(WEEK_KEY, { v: 1, week: weekOf(now), bouts: countedBouts<OwnBout>([...kept, cpu ? [matchId, result, 'cpu'] : [matchId, result]], (bout) => bout[2] === 'cpu') });
}

const random = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (value) => value.toString(16).padStart(2, '0')).join('');

/**
 * The random token this device is on the banzuke with. Everyone starts on it (2026-12-23 利用者指示), so the first call draws one;
 * someone who left has none until they choose to come back, and the service hears nothing about them.
 */
export function banzukeToken(): string | undefined {
  const stored = read(TOKEN_KEY);
  if (stored?.v === 1 && stored.left === true) return undefined;
  if (stored?.v === 1 && typeof stored.token === 'string' && /^[0-9a-f]{64}$/.test(stored.token)) return stored.token;
  const token = random(32);
  return write(TOKEN_KEY, { v: 1, token }) ? token : undefined;
}

export function joinBanzuke(): boolean {
  return banzukeToken() !== undefined || write(TOKEN_KEY, { v: 1, token: random(32) });
}

async function post<T>(endpoint: string, route: string, body: object): Promise<T> {
  const response = await fetch(endpoint + '/v1/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    credentials: 'same-origin', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error('SERVICE_UNAVAILABLE');
  return await response.json() as T;
}

type Unsent = { matchId: string; result: Bout; level?: number };
function unsent(): Unsent[] {
  const stored = read(UNSENT_KEY);
  return stored?.v === 1 && stored.week === weekOf(Date.now()) && Array.isArray(stored.bouts) ? stored.bouts as Unsent[] : [];
}
const keepUnsent = (list: Unsent[]) => write(UNSENT_KEY, { v: 1, week: weekOf(Date.now()), bouts: list.slice(-MAX_CPU_BOUTS) });

let sending: Promise<void> | undefined;
/** Sends the CPU results still waiting; what fails waits for the next match or the next look at the ranking. */
function sendCpuBouts(endpoint: string): Promise<void> {
  return sending ??= (async () => {
    for (const { matchId, result, level } of unsent()) {
      const token = banzukeToken();
      if (!token) return;
      await post(endpoint, 'banzuke/cpu', { token, matchId, name: myNameCode(), cat: myCat(), result, ...(level && { level }) });
      keepUnsent(unsent().filter((bout) => bout.matchId !== matchId));
    }
  })().catch(() => { /* Kept for the next time. */ }).finally(() => { sending = undefined; });
}

/** A finished match against the CPU, with the strongest step at the table: kept in the own week, and sent when this device is on the banzuke. */
export async function addCpuBout(endpoint: string, result: Bout, level: number): Promise<void> {
  const matchId = random(16);
  addBout(matchId, result, undefined, true);
  if (!banzukeToken()) return;
  keepUnsent([...unsent(), { matchId, result, level }]);
  await sending;
  await sendCpuBouts(endpoint);
}

/** The own office this week as last read, to show before the ranking is opened (2026-12-30 利用者指示). */
export function knownRank(now = Date.now()): string | null {
  const stored = read(RANK_KEY);
  return stored?.v === 1 && stored.week === weekOf(now) && typeof stored.rank === 'string' ? stored.rank : null;
}

const RANK_FRESH_MS = 5 * 60_000;
/** Whether the office is worth reading: there is a match this week, and a new one or five minutes since the last look. A class shares one connection, and the service limits it. */
export function rankIsDue(now = Date.now()): boolean {
  const played = weekBouts(now).length, stored = read(RANK_KEY);
  if (!played) return false;
  return !(stored?.v === 1 && stored.week === weekOf(now) && stored.played === played && now - Number(stored.at) < RANK_FRESH_MS);
}

/** This week's and last week's banzuke. A device on it sends its learning titles along, when they could be read. */
export async function readBanzuke(endpoint: string, titles?: readonly ShownTitle[]): Promise<BanzukeView> {
  await sendCpuBouts(endpoint);
  const token = banzukeToken();
  const played = weekBouts().length;
  const view = await post<BanzukeView>(endpoint, 'banzuke', token ? { token, ...(titles && { titles }) } : {});
  // Someone who left while this was read keeps no office.
  if (token && token === banzukeToken()) write(RANK_KEY, { v: 1, week: view.week, rank: view.now.me?.rank ?? null, played, at: Date.now() });
  return view;
}

/** The service erases its record first; the token is replaced by the choice to stay out only after that, so a failure can be tried again. */
export async function leaveBanzuke(endpoint: string): Promise<void> {
  const token = banzukeToken();
  if (!token) return;
  await post(endpoint, 'banzuke/leave', { token });
  write(TOKEN_KEY, { v: 1, left: true });
  try { localStorage.removeItem(UNSENT_KEY); localStorage.removeItem(RANK_KEY); } catch { /* Without a token it is never sent. */ }
}
