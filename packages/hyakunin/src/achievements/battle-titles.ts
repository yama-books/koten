import type { BattleRecord, RoomRecord } from '../karuta/records.ts';

/** A title earned in battles. Each counts only what this player did; nothing ranks players against each other. */
export type BattleTitle = { id: string; mark: string; name: string; unit: string; value: number; steps: readonly [number, number, number]; step: 0 | 1 | 2 | 3 };

/** A take this soon after the deciding syllable counts as quick. */
export const QUICK_MS = 1000;
/** Fewer cards than this would make a game without mistakes too easy to claim by not playing. */
export const CLEAN_MIN_CARDS = 5;

const rules: readonly (Omit<BattleTitle, 'value' | 'step'> & { count: (battle: readonly BattleRecord[], room: readonly RoomRecord[]) => number })[] = [
  { id: 'battle.takes', mark: '札', name: '取った札', unit: '枚', steps: [10, 100, 500],
    count: (battle, room) => battle.reduce((sum, game) => sum + game.mine, 0) + room.reduce((sum, game) => sum + game.cards.length, 0) },
  { id: 'battle.quick', mark: '早', name: '早取り', unit: '枚', steps: [5, 50, 200],
    count: (battle) => battle.reduce((sum, game) => sum + game.cards.filter((card) => card.owner === 'me' && card.ms !== null && card.ms <= QUICK_MS).length, 0) },
  { id: 'battle.clean', mark: '丁寧', name: 'お手つきなし', unit: '回', steps: [1, 10, 30],
    count: (battle) => battle.filter((game) => game.mistakes === 0 && game.mine >= CLEAN_MIN_CARDS).length },
  { id: 'battle.wins', mark: '勝', name: 'CPU に勝利', unit: '回', steps: [1, 10, 50],
    count: (battle) => battle.filter(wonGame).length },
  { id: 'battle.met', mark: '縁', name: '出会った CPU', unit: '人', steps: [5, 50, 200],
    count: (battle) => new Set(battle.flatMap((game) => [game.cpu.id, ...(game.others ?? []).map(({ id }) => id)])).size },
  { id: 'battle.people', mark: '友', name: '人間との対戦', unit: '回', steps: [1, 10, 30],
    count: (_, room) => room.filter((game) => game.people >= 2).length },
];

function wonGame(game: BattleRecord): boolean {
  const takes = new Map<number, number>();
  for (const card of game.cards) if (card.owner === 'cpu') takes.set(card.by ?? 0, (takes.get(card.by ?? 0) ?? 0) + 1);
  return game.mine > Math.max(0, ...takes.values());
}

/** Worked out from the saved games each time; nothing about a title is stored. */
export function projectBattleTitles(battle: readonly BattleRecord[], room: readonly RoomRecord[]): BattleTitle[] {
  return rules.map(({ count, ...title }) => {
    const value = count(battle, room);
    return { ...title, value, step: title.steps.filter((need) => value >= need).length as BattleTitle['step'] };
  });
}

/** Titles whose step went up with this one game. */
export function titlesFromGame(id: string, battle: readonly BattleRecord[], room: readonly RoomRecord[]): BattleTitle[] {
  const before = new Map(projectBattleTitles(battle.filter((game) => game.id !== id), room.filter((game) => game.id !== id)).map((title) => [title.id, title.step]));
  return projectBattleTitles(battle, room).filter((title) => title.step > before.get(title.id)!);
}
