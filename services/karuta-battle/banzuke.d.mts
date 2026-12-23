export const WEEK_MS: number;
export function weekOf(now: number): number;
export function weekStart(week: number): number;
export const MAX_BOUTS: number;
export const MIN_PEOPLE: number;
export const MIN_CARDS_READ: number;
export const COURT: readonly { name: string; offices: readonly [office: string, rank: string, seats: number][] }[];
export const CPU_RATING: readonly number[];
/** The opponent's id, or null for a CPU with its step (null when unknown). */
export type KeptBout = [opponent: string | null, result: 'W' | 'L' | 'D', level?: number | null];
export type Entry = { id: string; name: string; cat: number; record: string; bouts?: readonly KeptBout[] };
export type Ranked = Entry & { strength: number; won: boolean; beatPerson: boolean };
export function ratings(entries: readonly Entry[]): Map<string, number>;
export function ranked(entries: readonly Entry[]): Ranked[];
export type Standing = { open: boolean; rows: { rank: string; name: string; cat: number }[]; me: { rank: string | null; record: string } | null };
export function standings(people: readonly Ranked[], ownId?: string): Standing;
