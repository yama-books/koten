import type { BattleRecord, PracticeRecord } from '../records.ts';
import { clampLevel, cpuLevels, levelOrder, type CpuLevel } from './strength.ts';

export type Recommendation = { level: CpuLevel; basis: 'battle' | 'practice' | 'none' };

const newest = <T extends { date: string }>(rows: readonly T[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date));

/**
 * The step to suggest. With CPU games on record, the last five ordinary games (not intrusions) move it:
 * a clear win suggests one step up, a clear loss one down. Without games, the player's median time after
 * the deciding syllable in recent practice picks the step whose CPU takes at about that time.
 */
export function recommendLevel(battles: readonly BattleRecord[], practice: readonly PracticeRecord[]): Recommendation {
  const games = newest(battles.filter(b => b.intrusion === undefined)).slice(0, 5);
  if (games.length) {
    const moves = games.map(game => {
      const played = game.mine + game.theirs;
      const share = played ? game.mine / played : 0.5;
      const step = share >= 0.7 ? 1 : share >= 0.55 ? 0.5 : share <= 0.3 ? -1 : share <= 0.45 ? -0.5 : 0;
      return game.level + step;
    });
    return { level: clampLevel(moves.reduce((a, b) => a + b, 0) / moves.length), basis: 'battle' };
  }
  const times = newest(practice.filter(row => row.outcome === 'taken' && typeof row.afterPrefix === 'number'))
    .slice(0, 100).map(row => row.afterPrefix as number).sort((a, b) => a - b);
  if (times.length >= 10) {
    const median = times[Math.floor((times.length - 1) / 2)];
    // The strongest step whose CPU is still a little slower than the player's usual time.
    const level = [...levelOrder].reverse().find(step => cpuLevels[step].delayMs >= median) ?? 1;
    return { level, basis: 'practice' };
  }
  return { level: 3, basis: 'none' };
}

/** Cards the player takes well: taken quickly in CPU games and in practice. */
export function playerStrongCards(battles: readonly BattleRecord[], practice: readonly PracticeRecord[]): Set<string> {
  const score = new Map<string, { won: number; seen: number }>();
  const add = (id: string, won: boolean) => {
    const row = score.get(id) ?? { won: 0, seen: 0 };
    row.seen++; if (won) row.won++;
    score.set(id, row);
  };
  for (const game of newest(battles).slice(0, 30)) for (const card of game.cards) add(card.poemId, card.owner === 'me');
  for (const row of newest(practice).slice(0, 500)) add(row.poemId, row.outcome === 'taken' && row.mistakes === 0);
  return new Set([...score].filter(([, row]) => row.seen >= 3 && row.won / row.seen >= 0.8).map(([id]) => id));
}

/** Characters met lately, so the same faces do not keep coming back. */
export const recentCharacters = (battles: readonly BattleRecord[], count = 5) => newest(battles).slice(0, count).map(game => game.cpu.id);
