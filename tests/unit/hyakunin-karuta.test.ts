import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { archiveText, parseArchive } from '../../packages/hyakunin/src/karuta/records.ts';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { advance, characterFadeMs, createGame, currentCard, defaults, levels, levelSettings, lowerDelay,
  makeCards, readSettings, remainingCards, reveal, score, showsCardClue,
  type Action, type Attempt, type Game, type Level, type Settings } from '../../packages/hyakunin/src/karuta/engine.ts';
import { difficultyAccess, latestLevel, promotionProgress } from '../../packages/hyakunin/src/karuta/promotion.ts';

const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')));
const cards = makeCards(poems);
const date = '2026-11-25T09:00:00.000Z';
const make = (settings: Partial<Settings> = {}) => createGame(cards.slice(0, 7), { ...defaults, ...settings }, 'selection', 'round-1', () => 0.4, 0, true);
const at = (type: Exclude<Action['type'], 'tap' | 'inspect-study'>, now: number): Action => ({ type, now, date });
const tap = (poemId: string, now: number): Action => ({ type: 'tap', poemId, now, date });

test('speed settings preserve intermediate milliseconds and legacy presets', () => {
  for (const speed of [150, 250, 307, 400, 600, 799, 800]) assert.equal(readSettings({ speed }).speed, speed);
  for (const speed of [149, 801, 307.5, '307', NaN]) assert.equal(readSettings({ speed }).speed, defaults.speed);
});

test('the fixed decision rule agrees with the reference distribution', () => {
  assert.equal(cards.length, 100);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(length => cards.filter(card => card.length === length).length), [7, 42, 37, 6, 2, 6]);
  assert.equal(cards[0].prefix, 'あきの');
  assert.equal(cards[78].prefix, 'あきか');
  assert.equal(cards[43].length, 3);
  assert.equal(cards[43].historicalPrefix, 'あふこ');
  assert.equal(cards[43].prefix, 'おうこ');
  assert.equal(cards[43].reading.slice(0, 3).join(''), 'おおこ');
  assert.equal(poems[43].reading.modern.ku[0], 'おうことの');
});

test('only the selected poems appear and countdown follows dealing', () => {
  let game = createGame(cards.slice(0, 7), { ...defaults, start: 'countdown' }, 'selection', 'g', () => 0.4, 0, false);
  assert.equal(new Set(game.round.slots.map(slot => slot.card.poem.poemId)).size, 7);
  assert.deepEqual(game.round.questions.map(card => card.poem.poemId).sort(), cards.slice(0, 7).map(card => card.poem.poemId));
  assert.equal(advance(game, tap(currentCard(game).poem.poemId, 110)), game);
  game = advance(game, at('timer', 520));
  assert.equal(game.phase, 'memorize');
  assert.equal(game.due, 10520);
  game = advance(game, at('timer', 10520));
  assert.equal(game.shown, 0);
  assert.equal(reveal(game, 10530).shown, 1);
});

test('wrong tap plus acquisition records once without moving slots', () => {
  let game = reveal(advance(make(), at('start', 10)), 30);
  const target = currentCard(game).poem.poemId;
  const wrong = remainingCards(game).find(card => card.poem.poemId !== target)!;
  const before = game.round.slots;
  game = advance(game, tap(wrong.poem.poemId, 50));
  assert.equal(advance(game, tap(target, 80)), game);
  game = advance(game, tap(target, 300));
  assert.equal(advance(game, tap(target, 301)), game);
  assert.deepEqual(score(game.attempts), { taken: 1, total: 1, first: 0, median: null, mistakes: 1 });
  assert.equal(game.round.slots, before);
  assert.equal(remainingCards(game).length, 6);
  assert.equal(game.attempts[0].afterPrefix, null);
});

test('deadline wins against a simultaneous tap and records timeout once', () => {
  let game = make({ start: 'immediate', reading: 'instant', limit: 5 });
  game = reveal(game, 100);
  assert.equal(game.shown, currentCard(game).length);
  game = advance(game, tap(currentCard(game).poem.poemId, 5100));
  assert.equal(game.attempts[0].outcome, 'timeout');
  assert.equal(advance(game, at('timer', 5101)), game);
  assert.equal(score(game.attempts).taken, 0);
});

test('with free settings the lower verse is read after the upper one, and the answer time starts after both', () => {
  let game = make({ start: 'immediate', speed: 400, limit: 5 });
  const card = currentCard(game);
  let now = 0;
  while (game.shown < card.reading.length) game = reveal(game, now += 400);
  assert.equal(game.readingStage, 'waiting');
  assert.equal(game.due, now + 1000);
  const early = advance(game, tap(card.poem.poemId, now + 500)).attempts[0];
  assert.equal(early.usedHint, undefined);
  while (game.readingStage !== 'complete') { now = game.due!; game = advance(game, at('timer', now)); assert.equal(game.phase, 'question'); }
  assert.equal(game.lowerShown, card.lowerLength);
  assert.equal(game.due, now + 5000);
  const late = advance(game, tap(card.poem.poemId, now + 100));
  assert.equal(late.attempts[0].usedHint, true);
  assert.equal(late.attempts[0].elapsed, null);
  // The record survives a backup.
  const rows = late.attempts.map(attempt => ({ ...attempt, settings: late.round.settings, range: 'selection' }));
  assert.equal(parseArchive(archiveText({ practice: rows, recall: [] })).practice[0].usedHint, true);
  assert.equal(advance(game, at('answer', now + 100)), game);
  assert.equal(advance(game, at('timer', now + 5000)).attempts[0].outcome, 'timeout');
  // Reading only the deciding syllables, or showing them at once, stays as it was.
  for (const reading of ['prefix', 'instant'] as const) {
    let short = make({ start: 'immediate', reading });
    for (let i = 1; i < 12; i++) short = reveal(short, i * 400);
    assert.equal(short.readingStage, 'upper');
    assert.equal(short.due, null);
  }
});

test('resuming a question restarts the reading and excludes the speed observation', () => {
  let game = reveal(make({ start: 'immediate' }), 20);
  const target = currentCard(game).poem.poemId;
  game = advance(game, at('pause', 25));
  game = advance(game, at('resume', 80));
  assert.equal(game.shown, 0);
  game = reveal(game, 96);
  game = advance(game, tap(target, 170));
  assert.equal(game.attempts[0].elapsed, null);
  assert.equal(game.attempts[0].firstCorrect, true);
});

const standard = (level: Level, reduceMotion = true) =>
  createGame(cards.slice(0, 12), { ...levelSettings(level), start: 'immediate', deal: false },
    '1-12', 'standard', () => 0.4, 0, reduceMotion, level, { previousPoems: new Set() });

function stopAt(game: Game, stage: Game['readingStage']) {
  for (let i = 0; game.readingStage !== stage && i < 100 && game.due !== null; i++) {
    game = advance(game, at('timer', game.due));
  }
  assert.equal(game.readingStage, stage);
  return game;
}

test('level 1 waits for the upper verse fade, starts lower verse once and records its progress', () => {
  let game = standard(1, false);
  assert.equal(advance(game, at('hint', 1)), game);
  game = advance(game, at('timer', 2));
  assert.equal(advance(game, at('hint', 3)), game);
  const waiting = stopAt(game, 'waiting');
  assert.equal(waiting.due, null);
  assert.equal(waiting.lowerShown, 0);
  assert.equal(waiting.shown, currentCard(game).reading.length);
  const upperEnd = waiting.lastShown! + characterFadeMs;
  const waitingWin = advance(waiting, tap(currentCard(waiting).poem.poemId, upperEnd + 1));
  assert.equal(waitingWin.attempts[0].acquiredAt, 'waiting');
  game = advance(waiting, at('hint', upperEnd + 10));
  assert.equal(game.lowerStartedBy, 'manual');
  assert.equal(game.lowerShown, 1);
  assert.equal(game.shown, waiting.shown);
  assert.equal(game.round.slots, waiting.round.slots);
  assert.equal(advance(game, at('hint', upperEnd + 11)), game);
  game = advance(game, tap(currentCard(game).poem.poemId, upperEnd + 20));
  const attempt = game.attempts[0];
  assert.equal(attempt.firstCorrect, true);
  assert.equal(attempt.level, 1);
  assert.equal(attempt.usedHint, true);
  assert.equal(attempt.acquiredAt, 'lower');
  assert.equal(attempt.lowerStartedBy, 'manual');
  assert.equal(attempt.elapsed, null);
  const practice = [{ ...attempt, settings: game.round.settings, range: game.round.range }];
  assert.equal(JSON.stringify(parseArchive(archiveText({ practice, recall: [] })).practice), JSON.stringify(practice));
  game = advance(game, at('timer', game.due!));
  assert.equal(game.lowerShown, 0);
  assert.equal(game.lowerStartedBy, undefined);
  const free = reveal(make({ start: 'immediate' }), 20);
  assert.equal(advance(free, at('hint', 21)), free);
});

test('automatic waits use the requested levels and a tap at the deadline is assisted', () => {
  assert.deepEqual(levels.map(lowerDelay), [null, null, null, 10_000, 10_000, 5_000, 5_000, 2_000, 2_000, 400]);
  for (const level of [4, 6, 8, 10] as const) {
    const game = stopAt(standard(level), 'waiting');
    const target = currentCard(game).poem.poemId;
    const due = game.lastShown! + lowerDelay(level)!;
    assert.equal(game.due, due);
    assert.equal(advance(game, at('hint', due - 1)), game);
    assert.equal(advance(game, tap(target, due - 1)).attempts[0].acquiredAt, 'waiting');
    const exact = advance(game, tap(target, due));
    assert.equal(exact.attempts[0].acquiredAt, 'lower');
    assert.equal(exact.attempts[0].lowerStartedBy, 'automatic');
    assert.equal(advance(exact, tap(target, due)), exact);
  }
});

test('reading preserves its remaining time after suspension, then allows acquisition or answer review', () => {
  const upper = advance(standard(4), at('timer', 1));
  assert.equal(advance(upper, tap(currentCard(upper).poem.poemId, 2)).attempts[0].acquiredAt, 'upper');
  const waiting = stopAt(upper, 'waiting');
  const paused = advance(waiting, at('pause', waiting.due! - 700));
  assert.equal(advance(paused, at('timer', waiting.due! + 50)), paused);
  const resumed = advance(paused, at('resume', 30_000));
  assert.equal(resumed.due, 30_700);
  assert.equal(resumed.shown, waiting.shown);
  const lower = stopAt(resumed, 'lower');
  const pausedLower = advance(lower, at('pause', 30_800));
  const recheck = advance(pausedLower, at('recheck', 31_000));
  const reflowResume = advance(recheck, at('start', 31_100));
  assert.equal(reflowResume.lowerShown, lower.lowerShown);
  assert.equal(reflowResume.due, 31_800);
  const complete = stopAt(reflowResume, 'complete');
  assert.equal(complete.due, null);
  assert.equal(complete.lowerShown, currentCard(complete).lowerLength);
  assert.equal(advance(complete, tap(currentCard(complete).poem.poemId, 100_000)).attempts[0].acquiredAt, 'complete');
  const reviewed = advance(complete, at('answer', 100_000));
  assert.equal(reviewed.attempts[0].outcome, 'revealed');
  assert.equal(reviewed.attempts[0].acquiredAt, 'none');
  assert.equal(advance(complete, at('skip', 100_000)).attempts[0].outcome, 'skipped');
});

test('round-trips the current archive and records both clue settings', () => {
  const full = stopAt(stopAt(standard(4), 'waiting'), 'complete');
  const attempt = advance(full, tap(currentCard(full).poem.poemId, 100_000)).attempts[0];
  const next = { ...attempt, settings: full.round.settings, range: full.round.range };
  const free = advance(reveal(advance(make(), at('start', 0)), 1), at('skip', 2));
  const freeRecord = { ...free.attempts[0], settings: free.round.settings, range: free.round.range };
  const updated = archiveText({ practice: [freeRecord, { ...next, id: 'other:0', roundId: 'other' }], recall: [] });
  assert.equal(JSON.parse(updated).version, 5);
  assert.equal(archiveText(parseArchive(updated)), updated);
  assert.throws(() => parseArchive(updated.replace('"version":5', '"version":1')));
  // 正答時に読めた文字数を新しい記録に残す（APP-007 Q6）。フェード中の文字を含む `shown` を超えない。
  assert.equal(typeof attempt.readable, 'number');
  assert.ok(attempt.readable! <= attempt.shown);
  // 版 3 までの記録（`readable` を持たない）はそのまま読める。補わない。
  const legacy = JSON.parse(updated);
  legacy.version = 3;
  for (const row of legacy.practice) delete row.readable;
  const restored = parseArchive(JSON.stringify(legacy));
  assert.equal(restored.practice.every(row => !('readable' in row)), true);
  legacy.practice[0].readable = legacy.practice[0].shown + 1;
  assert.throws(() => parseArchive(JSON.stringify(legacy)));
});

test('promotion uses two latest completed rounds, distinct first attempts, and excludes the last card', () => {
  const game = standard(1);
  const possible = advance(advance(game, at('timer', 1)), tap(currentCard(game).poem.poemId, 2)).attempts[0];
  function round(id: string, day: number, poems: string[]): Attempt[] {
    return poems.map((poemId, ordinal) => ({
      ...possible, id: `${id}:${ordinal}`, roundId: id, roundSize: poems.length, ordinal, poemId,
      remaining: poems.length - ordinal, date: `2026-11-${day}T09:00:00.000Z`,
    }));
  }
  const first = round('one', 24, ['a', 'b', 'c', 'd', 'z']);
  const second = round('two', 25, ['a', 'b', 'e', 'f', 'y']);
  const unrated = round('unrated', 26, ['a', 'b', 'c', 'd', 'e']).map(item => ({ ...item, rated: undefined }));
  const abandoned = round('abandoned', 27, ['q', 'b', 'c', 'd', 'e']);
  abandoned[2] = { ...abandoned[2], outcome: 'aborted', firstCorrect: false, acquiredAt: 'none' };
  first[0] = { ...first[0], acquiredAt: 'lower', usedHint: true, lowerStartedBy: 'manual' };
  const evidence = [...first, ...second, ...unrated, ...abandoned];
  const result = promotionProgress(evidence, 1);
  assert.equal(latestLevel(evidence), 1);
  assert.deepEqual([result.rounds, result.poems, result.correct, result.passed], [2, 6, 5, true]);
  assert.deepEqual([...result.previousPoems], ['a', 'b', 'e', 'f']);
  second[3].firstCorrect = false;
  assert.equal(promotionProgress([...first, ...second], 1).passed, false);
  assert.equal(promotionProgress(first, 1).passed, false);
  const exact = [...round('exact-first', 24, ['a','b','c','d','e','z']), ...round('exact-last', 25, ['f','g','h','i','j','y'])];
  exact[0].firstCorrect = false;
  exact[1].firstCorrect = false;
  assert.equal(promotionProgress(exact, 1).passed, true);
  exact[2].firstCorrect = false;
  assert.equal(promotionProgress(exact, 1).passed, false);
});

test('difficulty unlocks use one rule, retaining out-of-order clears and proved clears after records merge', () => {
  function round(level: Level, id: string, date: string, offset: number, correct = true) {
    return cards.slice(offset, offset + 5).map((card, ordinal): Attempt => ({
      id: `${id}:${ordinal}`, roundId: id, ordinal, poemId: card.poem.poemId, roundSize: 5,
      remaining: 5 - ordinal, outcome: 'taken', level, rated: true, mistakes: correct ? 0 : 1,
      firstCorrect: correct, acquiredAt: 'upper', date, shown: 2, fixedLength: 1, fieldLength: 1,
      elapsed: null, afterPrefix: null,
    }));
  }
  const first = round(1, 'first', '2026-11-25T09:00:00.000Z', 0);
  const second = round(1, 'second', '2026-11-26T09:00:00.000Z', 5);
  const laterFailure = round(1, 'third', '2026-11-27T09:00:00.000Z', 10, false);
  const ahead = [
    ...round(3, 'ahead-first', '2026-11-25T10:00:00.000Z', 0),
    ...round(3, 'ahead-second', '2026-11-26T10:00:00.000Z', 5),
  ];
  assert.equal(difficultyAccess([]).limit, 3);
  assert.equal(difficultyAccess(ahead).limit, 3);
  assert.equal(difficultyAccess(ahead).cleared.has(3), true);
  assert.equal(difficultyAccess([...first, ...second, ...laterFailure]).limit, 4);
  assert.equal(promotionProgress([...first, ...second], 1).passed, true);
  const interleaved = round(1, 'interleaved', '2026-11-26T08:00:00.000Z', 10, false);
  assert.equal(difficultyAccess([...first, ...second, ...interleaved]).limit, 3);
  second[4] = { ...second[4], clearedWith: 'first' };
  assert.equal(difficultyAccess([...first, ...second, ...interleaved]).limit, 4);
  const beginner = round(2, 'beginner', '2026-11-25T11:00:00.000Z', 0);
  const nextBeginner = round(2, 'next-beginner', '2026-11-26T11:00:00.000Z', 5);
  assert.equal(promotionProgress([...beginner, ...nextBeginner], 2).passed, true);
  assert.equal(difficultyAccess([...first, ...second, ...beginner, ...nextBeginner, ...ahead, ...first]).limit, 6);
  assert.deepEqual(levels.map(level => levelSettings(level).cardClue), ['always', 'memorize', 'memorize', 'memorize', ...Array(6).fill('none')]);
  const file = archiveText({ practice: [...first.map(row => ({ ...row, settings: levelSettings(1), range: 'all' })),
    ...second.map(row => ({ ...row, settings: levelSettings(1), range: 'all' }))], recall: [] });
  const restored = parseArchive(file).practice;
  assert.deepEqual(restored.map(row => row.settings.cardClue), Array(10).fill('always'));
  assert.equal(restored[9].clearedWith, 'first');
  assert.equal(difficultyAccess(restored).limit, 4);
});

test('difficulty 2 card clues disappear when reading starts and stay hidden after rechecking', () => {
  const setup = createGame(cards, levelSettings(2), 'all', 'clues', () => 0.4, 0, true, 2);
  assert.equal(setup.phase, 'memorize');
  assert.equal(showsCardClue(setup), true);
  assert.equal(setup.round.settings.readingClue, true);
  assert.equal(setup.round.settings.highlight, 'visible');
  const question = advance(setup, at('timer', setup.due!));
  assert.equal(question.phase, 'question');
  assert.equal(showsCardClue(question), false);
  const recheck = advance(advance(question, at('pause', setup.due! + 100)), at('recheck', setup.due! + 200));
  assert.equal(recheck.phase, 'memorize');
  assert.equal(showsCardClue(recheck), false);
  assert.equal(showsCardClue(advance(recheck, at('start', setup.due! + 400))), false);
  assert.equal(showsCardClue(make({ cardClue: 'memorize', start: 'immediate' })), false);
  assert.equal(showsCardClue(make({ cardClue: 'always', start: 'immediate' })), true);
});

test('a second rated deal includes enough new assessable songs even in a six-song range', () => {
  const previous = new Set(cards.slice(0, 4).map(card => card.poem.poemId));
  for (const random of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
    const game = createGame(cards.slice(0, 6), levelSettings(1), '1-6', 'standard', () => random, 0, true, 1,
      { previousPoems: previous });
    assert.equal(game.round.rated, true);
    assert.equal(new Set([...previous, ...game.round.questions.slice(0, -1).map(card => card.poem.poemId)]).size, 6);
  }
});


test('study holds the clock, keeps slots, records extension and gates promotion', () => {
  // 段階表示（下の句→全体）を明示する。級4の標準は 2026-12 から全体表示（eed8401a）。
  let game = createGame(cards, { ...levelSettings(4), memorizeReview: 'step' }, 'all', 'study', () => .4, 0, true, 4, { previousPoems: new Set() });
  const slots = game.round.slots;
  assert.equal(game.round.hintIds?.length, 4);
  const id = slots[0].card.poem.poemId;
  game = advance(game, { type: 'inspect-study', poemId: id, now: 1000, date });
  assert.equal(game.study?.full, false);
  assert.equal(game.due, null);
  assert.equal(advance(game, at('timer', 20000)), game);
  game = advance(game, { type: 'inspect-study', poemId: id, reveal: true, now: 2000, date });
  assert.equal(game.study?.full, true);
  game = advance(game, at('close-study', 3000));
  assert.equal(game.due, 17000);
  game = advance(game, at('extend', 3100));
  assert.equal(game.due, 27000);
  game = advance(game, at('start', 4000));
  assert.equal(game.phase, 'question');
  assert.equal(game.round.slots, slots);
  assert.equal(game.studySupport?.eligible, false);
  assert.equal(game.studySupport?.extensions, 1);
  assert.equal(game.studySupport?.extraUpper, true);
  assert.equal(game.round.rated, false);
  assert.equal(game.studySupport?.views.length, 2);
});
test('off and deadline cannot open a poem; early or delayed automatic start stays eligible', () => {
  const game = createGame(cards, levelSettings(7), 'all', 'off', () => .4, 0, true, 7, { previousPoems: new Set() });
  assert.equal(advance(game, {type:'inspect-study', poemId:game.round.slots[0].card.poem.poemId, now:100, date}),game);
  const next = advance(game,at('start',1000));
  assert.equal(next.studySupport?.eligible,true);
  assert.equal(next.round.rated,true);
  assert.equal(next.studySupport?.early,true);
  const late=advance(game,at('timer',game.due!+500));
  assert.equal(late.studySupport?.eligible,true);
  assert.equal(late.studySupport?.early,false);
  assert.equal(late.due,game.due!+500);
});
test('old practice archive remains readable', () => {
  const game = advance(reveal(advance(make({start:'immediate'}), at('start',0)),1), at('skip',2));
  const record = {...game.attempts[0], settings:game.round.settings, range:game.round.range};
  const encoded=archiveText({practice:[record],recall:[]});
  const old=JSON.parse(encoded);old.version=2;
  assert.deepEqual(parseArchive(JSON.stringify(old)).practice,[record]);
});
