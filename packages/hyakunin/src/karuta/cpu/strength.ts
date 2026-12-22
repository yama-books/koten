// The ten CPU strength steps. Steps 2, 4, 6 and 9 keep the timing of the earlier four levels.
export type CpuLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export const levelOrder: readonly CpuLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const MIN_LEVEL: CpuLevel = 1;
export const MAX_LEVEL: CpuLevel = 10;

/**
 * How an easy step waits when the lower verse is read too (games against the computer only, 2026-12-23):
 * the share of cards it still takes on the upper verse, the share it leaves until the reading has ended,
 * and the part of the lower verse in which it takes the rest.
 */
export type Wait = { upper: number; end: number; from: number; to: number; note: string };
export type LevelParams = { label: string; note: string; delayMs: number; missRate: number; faultRate: number };
export const cpuLevels: Record<CpuLevel, LevelParams> = {
  1: { label: 'はじめて', note: 'とてもゆっくり取ります。よく見のがします', delayMs: 4200, missRate: 0.35, faultRate: 0.06 },
  2: { label: 'やさしい', note: 'ゆっくり取ります。ときどき見のがします', delayMs: 3000, missRate: 0.25, faultRate: 0.05 },
  3: { label: 'ややゆっくり', note: '決まり字のあと、しばらくして取ります', delayMs: 2300, missRate: 0.17, faultRate: 0.045 },
  4: { label: 'ふつう', note: '決まり字のあと少しして取ります', delayMs: 1600, missRate: 0.1, faultRate: 0.04 },
  5: { label: 'しっかり', note: '決まり字のあと、わりとすぐに取ります', delayMs: 1200, missRate: 0.07, faultRate: 0.035 },
  6: { label: 'つよい', note: '決まり字のあとすぐに取ります', delayMs: 800, missRate: 0.04, faultRate: 0.03 },
  7: { label: 'とてもつよい', note: '決まり字が終わると、ほぼすぐに取ります', delayMs: 600, missRate: 0.025, faultRate: 0.02 },
  8: { label: '達人', note: '見のがしがほとんどありません', delayMs: 450, missRate: 0.012, faultRate: 0.015 },
  9: { label: '名人', note: '決まり字が読まれたとたんに取ります', delayMs: 350, missRate: 0.004, faultRate: 0.01 },
  10: { label: '神業', note: '決まり字の読み終わりと同時に取ります', delayMs: 220, missRate: 0, faultRate: 0.005 },
};

export const cpuWaits: Partial<Record<CpuLevel, Wait>> = {
  1: { upper: 0.1, end: 0.35, from: 0.45, to: 1, note: '下の句を待ちます。最後まで聞くこともあります' },
  2: { upper: 0.2, end: 0.1, from: 0.3, to: 0.9, note: 'だいたい下の句で取ります' },
  3: { upper: 0.4, end: 0, from: 0.1, to: 0.65, note: '下の句で取ることが多く、上の句でも取ります' },
};

export const isCpuLevel = (value: unknown): value is CpuLevel =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_LEVEL && value <= MAX_LEVEL;

/** Levels saved before there were ten steps. */
const legacy: Record<string, CpuLevel> = { easy: 2, normal: 4, strong: 6, master: 9 };
export function readCpuLevel(value: unknown, fallback: CpuLevel): CpuLevel {
  if (isCpuLevel(value)) return value;
  return typeof value === 'string' && value in legacy ? legacy[value] : fallback;
}

export const clampLevel = (value: number): CpuLevel => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(value))) as CpuLevel;
