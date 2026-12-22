import { battleTakes, type BattleRecord, type RoomRecord } from './records.ts';
import { jstDay } from './tomofuda-model.ts';

/** 対戦で取った札 1 枚のポイント（2026-12-22 利用者指示「少しだけ」）。勝敗や Lv では変えない。歌の習熟度には足さない。 */
export const BATTLE_TAKE_POINTS = 2;

/** 保存した対戦の記録から毎回求める。基準日より後の記録は、かるた練習と同じく数えない。 */
export function battlePoints(battle: readonly BattleRecord[], room: readonly RoomRecord[], today: number): number {
  return battleTakes(battle, room).filter(({ date }) => jstDay(date) <= today).length * BATTLE_TAKE_POINTS;
}
