export const WEEK_MS: number;
export function weekOf(now: number): number;
export function weekStart(week: number): number;
export const MAX_CPU_BOUTS: number;
export const CPU_HALF_LIFE: number;
export function cpuWeight(newer: number): number;
export function countedBouts<T>(bouts: readonly T[], isCpu: (bout: T) => boolean): T[];
export const MIN_PEOPLE: number;
export const MIN_CARDS_READ: number;
export const COURT: readonly { name: string; offices: readonly [office: string, rank: string, seats: number][] }[];
export const CPU_RATING: readonly number[];
/** The opponent's id, or null for a CPU with its step (null when unknown) and the match id. */
export type KeptBout = [opponent: string | null, result: 'W' | 'L' | 'D', level?: number | null, matchId?: string];
export const TITLE_IDS: readonly string[];
export const TITLE_STEPS: number;
/** A learning title as [title id, step 1–4]. */
export type ShownTitle = readonly [id: string, step: number];
export function validTitles(list: unknown): readonly ShownTitle[] | null;
export type Entry = { id: string; name: string; cat: number; record: string; titles?: readonly ShownTitle[]; bouts?: readonly KeptBout[] };
export type Ranked = Entry & { strength: number; won: boolean; beatPerson: boolean };
export function ratings(entries: readonly Entry[]): Map<string, number>;
export function ranked(entries: readonly Entry[]): Ranked[];
export type Standing = { open: boolean; rows: { rank: string; name: string; cat: number; record: string; titles: readonly ShownTitle[] }[]; me: { rank: string | null; record: string } | null };
export function standings(people: readonly Ranked[], ownId?: string): Standing;
