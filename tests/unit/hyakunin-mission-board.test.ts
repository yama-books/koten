import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { boundary, missions } from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import { boardMatchesMission, learnedBefore, missionBoardSize, pickExtras } from '../../packages/hyakunin/src/karuta/mission-board.ts';

const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')));
const byNumber = new Map(makeCards(poems).map(card => [card.poem.cardNo, card]));
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('札の枚数：1章3〜5、2章5〜10、3章以降10〜20。章の後半ほど多く、課題の札より少なくしない', () => {
  for (const mission of missions) {
    const size = missionBoardSize(mission);
    const [low, high] = mission.chapter === 1 ? [3, 5] : mission.chapter === 2 ? [5, 10] : [10, 20];
    assert.ok(size >= Math.max(low, mission.boardNos.length) && size <= Math.max(high, mission.boardNos.length), `${mission.id}: ${size}`);
  }
  for (const chapter of new Set(missions.map(m => m.chapter))) {
    const sizes = missions.filter(m => m.chapter === chapter).map(missionBoardSize);
    assert.ok(sizes.at(-1)! >= sizes[0]!, `chapter ${chapter}`);
  }
  assert.equal(missionBoardSize(missions[0]!), 3, '最初の課題（説明つき）は3枚のまま');
});

test('足す札は境目を変えず、習った歌と未習の歌を半々、足りなければ補う', () => {
  for (const mission of missions) {
    const extras = pickExtras(mission, byNumber, seeded(7));
    const board = [...mission.boardNos, ...extras];
    assert.equal(board.length, missionBoardSize(mission), mission.id);
    assert.equal(new Set(board).size, board.length);
    const cards = board.map(no => byNumber.get(no)!);
    const core = mission.boardNos.map(no => byNumber.get(no)!);
    for (const target of core) assert.equal(boundary(target, cards), boundary(target, core), `${mission.id} の境目`);
    assert.ok(boardMatchesMission(board, mission, byNumber), mission.id);
    const learned = learnedBefore(mission);
    const known = extras.filter(no => learned.has(no)).length;
    const available = [...byNumber.keys()].filter(no => learned.has(no) && !mission.boardNos.includes(no)).length;
    if (extras.length >= 2 && available >= extras.length) assert.ok(known >= Math.floor(extras.length / 2), `${mission.id}: 習った歌 ${known}/${extras.length}`);
  }
});

test('記録の照合：増やす前の並びはそのまま数え、境目を変える札が入った並びは数えない', () => {
  const mission = missions.find(m => m.boardNos.length === 2)!;
  assert.ok(boardMatchesMission([...mission.boardNos].reverse(), mission, byNumber));
  const core = mission.boardNos.map(no => byNumber.get(no)!);
  const clash = [...byNumber.values()].find(card => !mission.boardNos.includes(card.poem.cardNo) &&
    core.some(t => card.reading[0] === t.reading[0] && card.reading[1] === t.reading[1]));
  if (clash) assert.equal(boardMatchesMission([...mission.boardNos, clash.poem.cardNo], mission, byNumber), false);
  assert.equal(boardMatchesMission([mission.boardNos[0]!], mission, byNumber), false);
});
