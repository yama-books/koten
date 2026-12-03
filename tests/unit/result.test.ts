import test from 'node:test';
import assert from 'node:assert/strict';
import type { Event } from '../../packages/shared/src/domain/event.ts';
import { summarizeSession } from '../../packages/hyakunin/src/domain/result.ts';

function event(overrides: Partial<Event> = {}): Event {
  return {
    eventId: 'event-a', product: 'hyakunin', poemId: 'p010', questionId: 'q-a', sessionId: 'session-a',
    itemKey: 'p010:text', kind: 'answer', method: 'free-input', outcome: 'correct', hintUsed: false,
    effectiveMethod: 'free-input', delta: 9, localDate: '2026-09-01', sameSessionRepeat: false,
    appVersion: 'test', dataVersion: 1, masteryRulesVersion: 1, ...overrides,
  };
}

function input(overrides: Partial<Parameters<typeof summarizeSession>[0]> = {}) {
  return {
    sessionId: 'session-a', range: { from: 10, to: 12 }, outcomes: [], allEvents: [],
    poemIds: ['p010', 'p011', 'p012'], today: '2026-09-02', ...overrides,
  };
}

test('0問の回に花丸が出ない', () => {
  assert.equal(summarizeSession(input()).allCorrect, false);
});

test('閲覧だけの回に花丸が出ない', () => {
  assert.equal(summarizeSession(input({ allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: undefined })] })).allCorrect, false);
});

test('全問正解の回に花丸が出る', () => {
  assert.equal(summarizeSession(input({ outcomes: [{ poemId: 'p010', kind: 'correct' }] })).allCorrect, true);
});

test('部分正解を含む回に花丸が出ない', () => {
  assert.equal(summarizeSession(input({ outcomes: [{ poemId: 'p010', kind: 'correct' }, { poemId: 'p011', kind: 'partial' }] })).allCorrect, false);
});

test('答えを閲覧した問があれば回答した問が正答でも花丸は出ない', () => {
  const result = summarizeSession(input({
    outcomes: [{ poemId: 'p010', kind: 'correct' }],
    allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: undefined })],
  }));
  assert.equal(result.allCorrect, false);
});

test('5区分の内訳とquestionCountが一致する', () => {
  const result = summarizeSession(input({
    outcomes: [{ poemId: 'p010', kind: 'correct' }, { poemId: 'p011', kind: 'partial' }, { poemId: 'p012', kind: 'needs-review' }, { poemId: 'p012', kind: 'incorrect' }],
    allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: undefined, itemKey: 'p010:view' })],
  }));
  assert.deepEqual(result.breakdown, { viewed: 1, correct: 1, partial: 1, needsReview: 1, incorrect: 1 });
  assert.equal(result.questionCount, result.breakdown.viewed + result.breakdown.correct + result.breakdown.partial + result.breakdown.needsReview + result.breakdown.incorrect);
});

test('閲覧イベントを閲覧の内訳へ入れる', () => {
  assert.equal(summarizeSession(input({ allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: undefined })] })).breakdown.viewed, 1);
});

test('習熟度が回の前後で変化する首だけを返す', () => {
  const result = summarizeSession(input({ allEvents: [event()] }));
  assert.deepEqual(result.changes, [{ poemId: 'p010', before: 0, after: 7.2 }]);
});

test('同じ回以外のイベントは習熟度の前の値に含める', () => {
  const result = summarizeSession(input({ allEvents: [event({ eventId: 'before', sessionId: 'before' }), event()] }));
  assert.deepEqual(result.changes, [{ poemId: 'p010', before: 7.2, after: 14.4 }]);
});

test('作者の素点は20%の配点で習熟度へ入る', () => {
  const result = summarizeSession(input({ allEvents: [event(), event({ eventId: 'author', questionId: 'q-author', itemKey: 'p010:author', method: 'choice', effectiveMethod: 'choice', delta: 5 })] }));
  assert.equal(result.poems[0].percent, 8);
});

test('作者の問だけを解いた回も習熟度を動かす', () => {
  const result = summarizeSession(input({ allEvents: [event({ itemKey: 'p010:author', method: 'choice', effectiveMethod: 'choice', delta: 5 })] }));
  assert.deepEqual(result.changes, [{ poemId: 'p010', before: 0, after: 1 }]);
});

test('未着手と作者未確認を首の状態へ返す', () => {
  const result = summarizeSession(input({ allEvents: [event()] }));
  assert.deepEqual(
    result.poems.map(({ poemId, untouched, authorUnconfirmed }) => ({ poemId, untouched, authorUnconfirmed })),
    [
      { poemId: 'p010', untouched: false, authorUnconfirmed: true },
      { poemId: 'p011', untouched: true, authorUnconfirmed: true },
      { poemId: 'p012', untouched: true, authorUnconfirmed: true },
    ],
  );
});

test('回に出なかった首の状態はnullになる', () => {
  const result = summarizeSession(input({ outcomes: [{ poemId: 'p010', kind: 'correct' }] }));
  assert.equal(result.poems[1].kind, null);
});

test('首の状態は複数の判定のうち最も弱いものになる', () => {
  const result = summarizeSession(input({ outcomes: [{ poemId: 'p010', kind: 'correct' }, { poemId: 'p010', kind: 'partial' }, { poemId: 'p010', kind: 'needs-review' }] }));
  assert.equal(result.poems[0].kind, 'needs-review');
});

test('再確認には部分正解を含める', () => {
  assert.deepEqual(summarizeSession(input({ outcomes: [{ poemId: 'p011', kind: 'partial' }] })).retryCardNumbers, [11]);
});

test('再確認には正答を含めない', () => {
  assert.deepEqual(summarizeSession(input({ outcomes: [{ poemId: 'p010', kind: 'correct' }] })).retryCardNumbers, []);
});

// 依頼者裁定・2026-09-07：**答えを見たということは、解けなかったということである。**
// 発注057 は閲覧を再確認から外していたが、全問「わからない！」で終えると
// 「まちがえた歌だけをもう一度」が出ず、いちばん出し直してほしい問が落ちていた。
test('再確認には「わからない！」で答えを見た問を含める', () => {
  const result = summarizeSession(input({
    outcomes: [],
    allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: 'p010-blank-ku1' })],
  }));
  assert.deepEqual(result.retryCardNumbers, [10]);
  assert.deepEqual(result.retryQuestionIds, ['p010-blank-ku1']);
});

test('再確認は同じ問を二度並べない', () => {
  const result = summarizeSession(input({
    outcomes: [{ poemId: 'p010', kind: 'incorrect', questionId: 'p010-blank-ku1' } as never],
    allEvents: [event({ outcome: 'viewed', kind: 'view', questionId: 'p010-blank-ku1' })],
  }));
  assert.deepEqual(result.retryQuestionIds, ['p010-blank-ku1']);
});

test('再確認の番号は昇順かつ重複なしになる', () => {
  const result = summarizeSession(input({ outcomes: [{ poemId: 'p012', kind: 'incorrect' }, { poemId: 'p011', kind: 'needs-review' }, { poemId: 'p012', kind: 'partial' }] }));
  assert.deepEqual(result.retryCardNumbers, [11, 12]);
});

test('推薦は検証済みのrecommendNextの結果を返す', () => {
  assert.deepEqual(summarizeSession(input()).recommendation, { poemId: 'p010', tier: 4, reason: 'まだ確認していない歌です', percent: 0 });
});

test('範囲と首の番を保持する', () => {
  const result = summarizeSession(input());
  assert.deepEqual(result.range, { from: 10, to: 12 });
  assert.deepEqual(result.poems.map((poem) => poem.cardNo), [10, 11, 12]);
});

/**
 * 結果画面のポイントは**そのセッションぶんだけ**である。累計を出してしまうと、
 * 1回やっただけで「+1248」のような数字が出る。他セッションの記録を混ぜて確かめる。
 */
test('今回のポイントは、そのセッションで得たぶんだけを数える', () => {
  const mine = event({ eventId: 'e1', sessionId: 'session-a', questionId: 'q1', effectiveMethod: 'choice' });
  const other = event({ eventId: 'e2', sessionId: 'session-b', questionId: 'q2', effectiveMethod: 'choice' });
  const only = summarizeSession(input({ allEvents: [mine] })).points;
  const withOther = summarizeSession(input({ allEvents: [mine, other] })).points;
  assert.ok(only > 0, 'このセッションのぶんが入っていること');
  assert.equal(withOther, only, '他セッションのぶんが混ざらないこと');
});

test('自分のセッションにイベントが無ければ0ポイント', () => {
  const other = event({ eventId: 'e2', sessionId: 'session-b', questionId: 'q2' });
  assert.equal(summarizeSession(input({ allEvents: [other] })).points, 0);
});


/*
 * 2026-10-01・依頼者。**習熟度の変化に補足（当日上限・要作者）を付ける。**
 * 自由入力の正答は +9・天井 90。10 問で本文は 90 に届き、その日はもう上がらない。
 */
const textRun = (sessionId: string, localDate: string, count: number, poemId = 'p010') => Array.from({ length: count }, (_, index) => event({
  eventId: `${sessionId}-${poemId}-${index}`, questionId: `${sessionId}-q${index}`, sessionId, poemId, itemKey: `${poemId}:text`, localDate,
}));

test('補足: この回で本文が 90 に届いた歌に当日上限を付ける', () => {
  const result = summarizeSession(input({ allEvents: textRun('session-a', '2026-09-02', 10) }));
  assert.deepEqual(result.changes.find((change) => change.poemId === 'p010')?.notes, ['daily-cap']);
});

test('補足: 当日上限で止まった歌は、±0 でも変化の欄に出す', () => {
  // 前の回で 90 に届き、同じ日にもう一回解いた。習熟度は変わらない。
  const result = summarizeSession(input({ allEvents: [...textRun('earlier', '2026-09-02', 10), ...textRun('session-a', '2026-09-02', 2)] }));
  const change = result.changes.find((item) => item.poemId === 'p010');
  assert.ok(change, '止まった歌が欄から消えている');
  assert.equal(change.before, change.after);
  assert.deepEqual(change.notes, ['daily-cap']);
});

test('補足: 90 に届いたのが前の日なら、当日上限は付けない', () => {
  const result = summarizeSession(input({ allEvents: [...textRun('earlier', '2026-09-01', 10), ...textRun('session-a', '2026-09-02', 1)] }));
  const change = result.changes.find((item) => item.poemId === 'p010');
  assert.ok(change && change.after > change.before, '別の日なら 90 の先へ進む');
  assert.equal(change.notes, undefined);
});

test('補足: 作者が未確認で本文が満点（80%）の歌に要作者を付ける', () => {
  // 本文を 100 まで上げる：初日に 90、別の日に +2 を 5 回。
  const events = [...textRun('day1', '2026-09-01', 10), ...textRun('session-a', '2026-09-02', 5)];
  const change = summarizeSession(input({ allEvents: events })).changes.find((item) => item.poemId === 'p010');
  assert.equal(change?.after, 80);
  assert.deepEqual(change?.notes, ['author']);
});

test('補足: この回に解いていない歌には付けない', () => {
  const result = summarizeSession(input({ allEvents: textRun('earlier', '2026-09-02', 10) }));
  assert.deepEqual(result.changes, []);
});

test('作者の当日上限も独立して案内する', () => {
  const author = textRun('session-a','2026-09-02',10).map(row => ({ ...row, itemKey: 'p010:author' }));
  const change = summarizeSession(input({ allEvents: author })).changes.find(item => item.poemId === 'p010');
  assert.equal(change?.nextStep?.heading, '作者の当日上限達成');
  assert.match(change?.nextStep?.action ?? '', /歌本文/);
});
