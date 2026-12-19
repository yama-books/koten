import { angleFor, defaults, options, speedLimits, type Card, type Orientation } from './engine.ts';

// Settings for the battle screen, kept on this device only.
export type CpuLevel = 'easy' | 'normal' | 'strong' | 'master';
export type Opponent = 'cpu' | 'friend';
/** The host's choice for a friend room; 'random' is settled once by the room. */
export type RoomOrientation = Orientation | 'random';
export const roomOrientations: readonly RoomOrientation[] = [...options.orientation, 'random'];
export type BattleSettings = {
  opponent: Opponent; level: CpuLevel; count: number; orientation: Orientation; memorize: number; speed: number;
  roomOrientation: RoomOrientation;
};

export const cpuLevels: Record<CpuLevel, { label: string; note: string; delayMs: number; missRate: number }> = {
  easy: { label: 'やさしい', note: 'ゆっくり取ります。ときどき見のがします', delayMs: 3000, missRate: 0.25 },
  normal: { label: 'ふつう', note: '決まり字のあと少しして取ります', delayMs: 1600, missRate: 0.1 },
  strong: { label: 'つよい', note: '決まり字のあとすぐに取ります', delayMs: 800, missRate: 0.04 },
  master: { label: '名人', note: '決まり字が読まれたとたんに取ります', delayMs: 350, missRate: 0 },
};
export const levelOrder: readonly CpuLevel[] = ['easy', 'normal', 'strong', 'master'];
export const countChoices = [10, 15, 20] as const;
export const memorizeChoices = [0, 15, 30, 60] as const;

export const battleDefaults: BattleSettings = {
  opponent: 'cpu', level: 'normal', count: 10, orientation: 'upright', memorize: 15, speed: defaults.speed,
  roomOrientation: 'upright',
};

const KEY = 'hyakunin.karuta.battle.v1';

export function readBattleSettings(value: unknown): BattleSettings {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const pick = <T,>(item: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(item as T) ? item as T : fallback;
  const speed = typeof raw.speed === 'number' && raw.speed >= speedLimits.fastest && raw.speed <= speedLimits.slowest
    ? Math.round(raw.speed) : battleDefaults.speed;
  return {
    opponent: pick(raw.opponent, ['cpu', 'friend'] as const, battleDefaults.opponent),
    level: pick(raw.level, levelOrder, battleDefaults.level),
    count: pick(raw.count, countChoices, battleDefaults.count),
    orientation: pick(raw.orientation, options.orientation, battleDefaults.orientation),
    memorize: pick(raw.memorize, memorizeChoices, battleDefaults.memorize),
    speed,
    roomOrientation: pick(raw.roomOrientation, roomOrientations, battleDefaults.roomOrientation),
  };
}

export function loadBattleSettings(): BattleSettings {
  try { return readBattleSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return battleDefaults; }
}

export function saveBattleSettings(settings: BattleSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Settings stay for this visit only. */ }
}

/** Distinct cards in random order, drawn with crypto randomness. */
export function drawCards<T>(cards: readonly T[], size: number): T[] {
  const pool = [...cards];
  const random = new Uint32Array(1);
  for (let i = pool.length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    do crypto.getRandomValues(random);
    while (random[0] >= limit);
    const j = random[0] % range;
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(size, pool.length));
}

/** One angle per card id, so a board keeps its look while the game goes on. */
export function boardAngles(ids: readonly string[], orientation: Orientation): Map<string, number> {
  return new Map(ids.map((id) => [id, angleFor(orientation, Math.random)]));
}

/** When the computer takes the card, in ms from the start of the reading, or null if it lets it pass. */
export function cpuTakeAt(card: Card, level: CpuLevel, unitMs: number, random: () => number = Math.random): number | null {
  const { delayMs, missRate } = cpuLevels[level];
  if (random() < missRate) return null;
  return card.length * unitMs + delayMs * (0.75 + random() * 0.5);
}
