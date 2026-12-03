import type { Card } from './engine.ts';
import { boundary, fitsCore, maxMissionBoard, missions, type Mission } from './tomofuda-model.ts';

/**
 * 札取り①②③で並べる札を、章が進むほど増やす（2026-12-04 利用者指示）。
 * 1章 3〜5枚、2章 5〜10枚、3章以降 10〜20枚。各章の中では前半が下限、後半ほど上限に近づく。
 * 課題の札（boardNos）より少なくはしない。
 */
export const takeStagesWithExtras = ['both', 'poem', 'none'] as const;
const ranges: readonly (readonly [number, number])[] = [[3, 5], [5, 10], [10, 20]];

export function missionBoardSize(mission: Mission): number {
  const chapter = missions.filter(item => item.chapter === mission.chapter);
  const index = chapter.indexOf(mission);
  const t = chapter.length > 1 ? Math.max(0, index) / (chapter.length - 1) : 1;
  const [low, high] = ranges[Math.min(ranges.length, Math.max(1, mission.chapter)) - 1]!;
  return Math.min(maxMissionBoard, Math.max(mission.boardNos.length, Math.round(low + (high - low) * t)));
}

/** この課題より前の課題で習った歌。 */
export function learnedBefore(mission: Mission): Set<number> {
  const learned = new Set<number>();
  for (const item of missions) {
    if (item === mission) break;
    for (const no of item.targetNos) learned.add(no);
  }
  return learned;
}

/**
 * 増やす札を選ぶ。決まり字が重ならない札から、習った歌と未習の歌を半分ずつ。
 * 片方が足りなければ、もう片方の条件で残りを補う。
 */
/** 「札を増やして再度練習」の枚数（2026-12-04 利用者指示）。いつもの倍（最低でも5枚増）、上限20枚。 */
export function moreBoardSize(mission: Mission): number {
  const size = missionBoardSize(mission);
  return Math.min(maxMissionBoard, Math.max(size * 2, size + 5));
}

export function pickExtras(mission: Mission, cards: ReadonlyMap<number, Card>, random: () => number = Math.random, size = missionBoardSize(mission)): number[] {
  const need = size - mission.boardNos.length;
  if (need <= 0) return [];
  const core = mission.boardNos.map(no => cards.get(no)!);
  const gates = new Map(core.map(card => [card, boundary(card, core)]));
  const candidates = [...cards.values()].filter(card => fitsCore(card, core, gates)).map(card => card.poem.cardNo);
  const learned = learnedBefore(mission);
  const shuffle = (values: number[]) => {
    for (let i = values.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [values[i], values[j]] = [values[j]!, values[i]!]; }
    return values;
  };
  const known = shuffle(candidates.filter(no => learned.has(no)));
  const fresh = shuffle(candidates.filter(no => !learned.has(no)));
  const half = Math.ceil(need / 2);
  const picked = [...known.slice(0, half), ...fresh.slice(0, need - half)];
  const rest = [...known.slice(half), ...fresh.slice(need - half)];
  return [...picked, ...rest.slice(0, need - picked.length)];
}

export { boardMatchesMission, maxMissionBoard } from './tomofuda-model.ts';
