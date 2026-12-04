import test from 'node:test';
import assert from 'node:assert/strict';
import poems from '../../packages/hyakunin/src/data/generated/poems.json' with { type: 'json' };
import { advance, createMissionQuestion, makeCards, readableUpper } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import {
  assessment, assessmentVersion, boundary, curriculumVersion, jstDay, missionProgress, missions,
  missionTasks, readingVersion, recoveryFor, validateCurriculum, type Mission, type MissionEvent,
} from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import { missionArchive, parseMissionArchive } from '../../packages/hyakunin/src/karuta/tomofuda-records.ts';

const cards = new Map(makeCards(poems as Poem[]).map(card => [card.poem.cardNo, card]));
const first = missions[0];
const date = '2026-11-27T10:00:00.000Z';
let id = 0;
function event(mission: Mission, stage: MissionEvent['stage'], no: number, extra: Partial<MissionEvent> = {}): MissionEvent {
  const gate = boundary(cards.get(no)!, mission.boardNos.map(n => cards.get(n)!));
  const outcome = ['compare', 'flow'].includes(stage) ? 'viewed' : ['find', 'match', 'reverse'].includes(stage) ? 'correct' : 'taken';
  return { id: 'event-' + ++id, runId: 'run-1', date, missionId: mission.id, curriculumVersion, readingVersion, assessmentVersion,
    target: no, board: mission.boardNos, picks: [no], readable: gate, boundary: gate, stage,
    early: 0, errors: 0, lower: false, revealed: false, interrupted: false, outcome, ...extra };
}

test('all 79 missions fit the canonical cards and preserve the final 100 rival-bearing targets', () => {
  validateCurriculum(cards);
  assert.equal(cards.get(44)?.prefix, 'おうこ');
  assert.equal(cards.get(44)?.reading.slice(0, 3).join(''), 'おおこ');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(chapter => missions.filter(m => m.chapter === chapter).length),
    [6, 6, 8, 3, 19, 27, 10]);
  assert.deepEqual(missions.filter(m => m.chapter === 4).map(m => m.id),
    ['v02-c5-asa6', 'v02-c5-wata6', 'v02-c5-bigmix']);
  const link = missions[1];
  assert.ok(link.boardNos.includes(87));
  assert.ok(missionTasks(link).every(task => !task.targets.includes(87)));
});

test('chapter 4 is recommended after chapter 3, then chapter 5', () => {
  const finish = (chapter: number) => missions.filter(m => m.chapter <= chapter && !m.optional).flatMap(m =>
    missionTasks(m).flatMap(task => task.targets.map(no => event(m, task.stage, no))));
  assert.equal(missionProgress(finish(3), cards, jstDay(date)).recommended?.id, 'v02-c5-asa6');
  assert.equal(missionProgress(finish(4), cards, jstDay(date)).recommended?.id, 'v02-c4-p01');
});

test('completing the full curriculum unlocks all chapters and records each poem once', () => {
  const rows = missions.filter(mission => !mission.optional).flatMap(mission =>
    missionTasks(mission).flatMap(task => task.targets.map(no => event(mission, task.stage, no))));
  const projected = missionProgress(rows, cards, jstDay(date));
  assert.equal(projected.confirmed.size, 100);
  assert.equal(projected.recommended, undefined);
  assert.equal([...projected.states.values()].filter(state => state.complete).length, 78);
  assert.ok([...projected.states.values()].every(state => state.unlocked));
});

test('viewing, early taps, lower help and interrupted or corrected answers cannot clear a target', () => {
  const no = first.targetNos[0];
  const clean = event(first, 'none', no);
  for (const tweak of [{ readable: 0 }, { early: 1 }, { lower: true }, { revealed: true }, { interrupted: true },
    { errors: 1 }, { picks: [first.targetNos[1], no] }, { outcome: 'viewed' as const }]) {
    assert.equal(assessment({ ...clean, ...tweak }, cards).valid, false);
  }
  assert.equal(assessment(clean, cards).valid, true);
  // 初回の課題は both だけになった（Q13）ので、none のある 2 番目の課題で確かめる。
  const second = missions[1];
  const cut = second.targetNos[0];
  const rows = missionTasks(second).flatMap(task => task.targets.map(n => event(second, task.stage, n,
    task.stage === 'none' && n === cut ? { interrupted: true } : {})));
  const projected = missionProgress(rows, cards, jstDay(date));
  assert.deepEqual(projected.states.get(second.id)?.remaining[0].targets, [cut]);
  assert.equal(projected.states.get(missions[2].id)?.unlocked, false);
});

test('shortcuts remove just the clean targets and spaced review uses one result per JST day', () => {
  const [one, two, three] = first.targetNos;
  const original = event(first, 'shortcut', one);
  const fail = event(first, 'shortcut', two, { early: 1 });
  const firstDay = jstDay(date);
  const nextDay = '2026-11-27T15:00:00.000Z';
  assert.deepEqual(missionProgress([original, fail], cards, firstDay).states.get(first.id)?.remaining[0].targets,
    [two, three]);
  assert.deepEqual(missionProgress([original, original, fail], cards, firstDay + 1).review.map(item => item.no), [one]);
  const review1 = event(first, 'review', one, { date: nextDay, runId: 'run-2' });
  const review2 = event(first, 'review', one, { date: nextDay, runId: 'run-3' });
  const rows = [original, fail, review1, review2];
  assert.deepEqual(missionProgress(rows, cards, firstDay + 3).review, []);
  assert.deepEqual(missionProgress(rows, cards, firstDay + 4).review.map(item => item.no), [one]);
  assert.equal(missionProgress(rows, cards, firstDay + 4).retained.has(one), true);
  assert.throws(() => missionProgress([original, { ...original, early: 1 }], cards, firstDay), /Conflicting/);
  assert.deepEqual(parseMissionArchive(missionArchive(rows)), rows);
});

test('recovery prioritizes waiting and detects actual repeated confusion pairs', () => {
  const [one, two, three] = first.targetNos;
  const pairs = [event(first, 'none', one, { errors: 1, picks: [two, one] }),
    event(first, 'none', two, { errors: 1, picks: [one, two] })];
  assert.equal(recoveryFor(pairs)?.kind, 'compare');
  assert.equal(recoveryFor([pairs[0], { ...pairs[1], picks: [three, two] }]), undefined);
  assert.equal(recoveryFor(pairs.map(row => ({ ...row, early: 1 })))?.kind, 'wait');
});

test('mission uses the shared reader and requires manual lower verse after the upper verse', () => {
  const target = cards.get(65)!;
  const board = [target, cards.get(74)!];
  let game = createMissionQuestion(board, target, 'round', 0);
  assert.equal(readableUpper(game, 0), 0);
  assert.equal(advance(game, { type: 'hint', now: 0, date }), game);
  while (game.due !== null) game = advance(game, { type: 'timer', now: game.due, date });
  assert.equal(game.shown, target.reading.length);
  assert.equal(game.readingStage, 'waiting');
  assert.equal(game.lowerShown, 0);
  game = advance(game, { type: 'hint', now: 10_000, date });
  assert.equal(game.lowerStartedBy, 'manual');
  assert.equal(game.lowerShown, 1);
  game = advance(game, { type: 'tap', poemId: target.poem.poemId, now: 10_120, date });
  assert.equal(game.attempts[0].outcome, 'taken');
  assert.equal(game.round.rated, false);
});

test('new mission preparation keeps the board and never starts reading behind a review', () => {
  const board = missions[0].boardNos.map(no => cards.get(no)!);
  let game = createMissionQuestion(board, board[0], 'study-1', 0, false, {seconds:10,policy:'full'});
  const slots = game.round.slots;
  assert.equal(game.phase,'memorize');
  game = advance(game,{type:'inspect-study',poemId:board[1].poem.poemId,now:100,date});
  assert.equal(game.study?.full,true);
  assert.equal(game.due,null);
  assert.equal(advance(game,{type:'timer',now:20000,date}),game);
  game = advance(game,{type:'close-study',now:500,date});
  game = advance(game,{type:'start',now:1000,date});
  assert.equal(game.phase,'question');
  assert.equal(game.round.slots,slots);
  assert.equal(game.studySupport?.eligible,true);
});

test('production mission uses the ordinary 360ms readable gate, while reduced motion is immediate', () => {
  const board = missions[0].boardNos.map(no => cards.get(no)!);
  const target = board[0];
  for (const reduce of [false,true]) {
    let game = createMissionQuestion(board,target,'gate',0,false,undefined,reduce);
    game = advance(game,{type:'timer',now:game.due!,date});
    assert.equal(game.shown,1);
    assert.equal(readableUpper(game,0),reduce ? 1 : 0);
    assert.equal(readableUpper(game,359),reduce ? 1 : 0);
    assert.equal(readableUpper(game,360),1);
  }
});

test('animated mission board deals before starting the full memorization budget', () => {
  const board = missions[0].boardNos.map(no => cards.get(no)!);
  const target = board[0];
  const game = createMissionQuestion(board,target,'deal',100,false,{seconds:10,policy:'off'},false,true);
  assert.equal(game.phase,'dealing');
  assert.equal(game.study,undefined);
  assert.equal(game.started,null);
  assert.equal(advance(game,{type:'tap',poemId:target.poem.poemId,now:101,date}),game);
  const ready = advance(game,{type:'timer',now:game.due!,date});
  assert.equal(ready.phase,'memorize');
  assert.equal(ready.due,game.due!+10000);
  assert.equal(ready.round.slots,game.round.slots);
  assert.equal(advance(ready,{type:'inspect-study',poemId:target.poem.poemId,now:game.due!+1,date}),ready);
  assert.equal(createMissionQuestion(board,target,'reduce',100,false,{seconds:10,policy:'off'},true,true).phase,'memorize');
});
