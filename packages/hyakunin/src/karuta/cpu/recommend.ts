import type { BattleRecord, PracticeRecord } from '../records.ts';
import { clampLevel, cpuLevels, levelOrder, type CpuLevel } from './strength.ts';

export type Recommendation = { level: CpuLevel; basis: 'battle' | 'practice' | 'none' };

const newest = <T extends { date: string }>(rows: readonly T[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date));

/**
 * The step to suggest. With CPU games on record, the last five ordinary games (not intrusions) move it:
 * a clear win suggests one step up, a clear loss one down. Games with two or three CPUs count too, their share
 * scaled so that taking as many cards as each CPU reads as an even game (2026-12-26 利用者指示). Without games, the player's median time after
 * the deciding syllable in recent practice picks the step whose CPU takes at about that time.
 */
export function recommendLevel(battles: readonly BattleRecord[], practice: readonly PracticeRecord[]): Recommendation {
  const games = newest(battles.filter(b => b.intrusion === undefined)).slice(0, 5);
  if (games.length) {
    const moves = games.map(game => {
      const played = game.mine + game.theirs;
      // With n CPUs an even game gives the player 1 / (n + 1) of the cards; that reads as one half.
      const players = 2 + (game.others?.length ?? 0);
      const share = played ? Math.min(1, game.mine / played * players / 2) : 0.5;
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
export const recentCharacters = (battles: readonly BattleRecord[], count = 5) =>
  newest(battles).flatMap(game => [game.cpu.id, ...(game.others ?? []).map(rival => rival.id)]).slice(0, count);

export type BattleOutcome = 'win' | 'lose' | 'draw';
/** Cards each CPU took, in seat order: the first CPU, then the others. */
export function cpuTakes(game: BattleRecord): number[] {
  const takes = Array.from({ length: 1 + (game.others?.length ?? 0) }, () => 0);
  for (const card of game.cards) if (card.owner === 'cpu') takes[card.by ?? 0]++;
  return takes;
}
/** The player wins with more cards than every CPU, and draws when level with the best of them. */
export function battleOutcome(game: BattleRecord): BattleOutcome {
  const best = Math.max(...cpuTakes(game));
  return game.mine > best ? 'win' : game.mine < best ? 'lose' : 'draw';
}

export type BattleSummary = {
  games: number; win: number; lose: number; draw: number; met: number;
  byLevel: { level: number; games: number; win: number }[];
  recent: BattleRecord[];
};
/** What the records screen shows: the totals, each step played, the characters met, and the latest games. */
export function summarizeBattles(battles: readonly BattleRecord[], recent = 10): BattleSummary {
  const sorted = newest(battles);
  const tally = { win: 0, lose: 0, draw: 0 };
  const levels = new Map<number, { games: number; win: number }>();
  const met = new Set<string>();
  for (const game of sorted) {
    const outcome = battleOutcome(game);
    tally[outcome]++;
    const row = levels.get(game.level) ?? { games: 0, win: 0 };
    row.games++; if (outcome === 'win') row.win++;
    levels.set(game.level, row);
    met.add(game.cpu.id);
    for (const rival of game.others ?? []) met.add(rival.id);
  }
  return { games: sorted.length, ...tally, met: met.size,
    byLevel: [...levels].sort(([a], [b]) => a - b).map(([level, row]) => ({ level, ...row })),
    recent: sorted.slice(0, recent) };
}
