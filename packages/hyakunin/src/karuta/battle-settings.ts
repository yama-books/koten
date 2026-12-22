import { angleFor, defaults, options, speedLimits, type Orientation } from './engine.ts';
import { readCpuLevel, type CpuLevel } from './cpu/strength.ts';
import { themeKeys, type ThemeKey } from './battle-range.ts';

export { cpuLevels, cpuWaits, levelOrder, type CpuLevel } from './cpu/strength.ts';

// Settings for the battle screen, kept on this device only.
export type Opponent = 'cpu' | 'friend';
/** The host's choice for a friend room; 'random' is settled once by the room. */
export type RoomOrientation = Orientation | 'random';
export const roomOrientations: readonly RoomOrientation[] = [...options.orientation, 'random'];
export type BattleSettings = {
  opponent: Opponent; level: CpuLevel; intrusions: boolean; cpuCount: number; count: number; orientation: Orientation; memorize: number; speed: number;
  roomOrientation: RoomOrientation; roomFriends: number; roomCpus: number; roomLevel: CpuLevel;
  /** Which poems are played, in both kinds of battle: a run of poem numbers, or one theme from all hundred. */
  scope: 'number' | 'theme'; rangeFrom: number; rangeTo: number; theme: ThemeKey;
};

export const countChoices = [10, 15, 20] as const;
/** How many computer players share the board with the player. */
export const cpuCountChoices = [1, 2, 3] as const;
export const memorizeChoices = [0, 15, 30, 60] as const;
/** How many CPUs join a room with friends; the server seats them after the people. */
export const roomCpuChoices = [0, 1, 2] as const;
/** How many friends a room waits for; seats nobody takes can be filled with CPUs at the start. */
export const roomFriendChoices = [1, 2, 3] as const;

export const battleDefaults: BattleSettings = {
  opponent: 'cpu', level: 4, intrusions: true, cpuCount: 1, count: 10, orientation: 'upright', memorize: 15, speed: defaults.speed,
  roomOrientation: 'upright', roomFriends: 1, roomCpus: 0, roomLevel: 4,
  scope: 'number', rangeFrom: 1, rangeTo: 100, theme: 'haru',
};

const KEY = 'hyakunin.karuta.battle.v1';

export function readBattleSettings(value: unknown): BattleSettings {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const pick = <T,>(item: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(item as T) ? item as T : fallback;
  const speed = typeof raw.speed === 'number' && raw.speed >= speedLimits.fastest && raw.speed <= speedLimits.slowest
    ? Math.round(raw.speed) : battleDefaults.speed;
  const isNumber = (item: unknown): item is number => Number.isInteger(item) && (item as number) >= 1 && (item as number) <= 100;
  const ranged = isNumber(raw.rangeFrom) && isNumber(raw.rangeTo) && raw.rangeFrom <= raw.rangeTo;
  return {
    opponent: pick(raw.opponent, ['cpu', 'friend'] as const, battleDefaults.opponent),
    level: readCpuLevel(raw.level, battleDefaults.level),
    intrusions: typeof raw.intrusions === 'boolean' ? raw.intrusions : battleDefaults.intrusions,
    cpuCount: pick(raw.cpuCount, cpuCountChoices, battleDefaults.cpuCount),
    roomFriends: pick(raw.roomFriends, roomFriendChoices, battleDefaults.roomFriends),
    roomCpus: pick(raw.roomCpus, roomCpuChoices, battleDefaults.roomCpus),
    roomLevel: readCpuLevel(raw.roomLevel, battleDefaults.roomLevel),
    count: pick(raw.count, countChoices, battleDefaults.count),
    orientation: pick(raw.orientation, options.orientation, battleDefaults.orientation),
    memorize: pick(raw.memorize, memorizeChoices, battleDefaults.memorize),
    speed,
    scope: pick(raw.scope, ['number', 'theme'] as const, battleDefaults.scope),
    rangeFrom: ranged ? raw.rangeFrom as number : battleDefaults.rangeFrom,
    rangeTo: ranged ? raw.rangeTo as number : battleDefaults.rangeTo,
    theme: pick(raw.theme, themeKeys, battleDefaults.theme),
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

