import test from 'node:test';
import assert from 'node:assert/strict';
import poems from '../../packages/hyakunin/src/data/generated/poems.json' with { type: 'json' };
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import type { PublishedQuestion } from '../../packages/hyakunin/src/data/question-schema.ts';
import { defaults, makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { PracticeRecord } from '../../packages/hyakunin/src/karuta/records.ts';
import {
  assessmentVersion, boundary, curriculumVersion, jstDay, missionProgress, missions, readingVersion, studyAssessmentVersion, type MissionEvent,
} from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import { computeSupport, classifyMissions } from '../../packages/hyakunin/src/karuta/support-evidence.ts';
import { karutaReviewAdapter } from '../../packages/hyakunin/src/domain/review-queue-karuta.ts';
import { buildReviewList, reviewCoverageNotice, toRecordReviewRows, type ReviewQueueInput } from '../../packages/hyakunin/src/domain/review-queue.ts';
import { prepareReviewView } from '../../packages/hyakunin/src/ui/record-view/review-presentation.ts';
import { reviewCounts } from '../../packages/hyakunin/src/ui/record-view/record-view-model.ts';
import { computeMastery } from '../../packages/shared/src/domain/mastery/compute.ts';
import { poemMastery } from '../../packages/shared/src/domain/mastery/poem.ts';
import type { Event } from '../../packages/shared/src/domain/event.ts';
import type { StudySummary } from '../../packages/hyakunin/src/karuta/study-support.ts';

/* 要確認の統合判定（review-queue-ruling-2026-11-29 §11、R1〜R30）。今日は 12/10。 */
const cards = new Map(makeCards(poems as Poem[]).map(card => [card.poem.cardNo, card]));
const poemIds = Array.from({ length: 100 }, (_, i) => `p${String(i + 1).padStart(3, '0')}`);
const todayLocal = '2026-12-10';
const todayJst = jstDay('2026-12-10T03:00:00.000Z');
const q = (questionId: string, poemId: string, blankedKu: number[]) => ({ questionId, poemId, blankedKu }) as unknown as PublishedQuestion;
const questions = [q('q5-up', 'p005', [1]), q('q5-low', 'p005', [4]), q('q40-up', 'p040', [2])];
let n = 0;
const answer = (poemId: string, localDate: string, outcome: Event['outcome'], extra: Partial<Event> = {}): Event => ({
  eventId: `e${++n}`, product: 'hyakunin', poemId, questionId: poemId === 'p005' ? 'q5-up' : undefined, sessionId: `s${n}`, itemKey: `${poemId}:text`,
  kind: 'answer', method: 'free-input', outcome, hintUsed: false, effectiveMethod: 'free-input', delta: 0, localDate,
  sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1, ...extra,
});
const practice = (poemId: string, date: string, extra: Partial<PracticeRecord> = {}): PracticeRecord => ({
  id: `pr${++n}`, roundId: 'r', poemId, ordinal: 1, outcome: 'taken', mistakes: 0, firstCorrect: true, shown: 6, readable: 6,
  fixedLength: 1, fieldLength: 1, remaining: 5, elapsed: 900, afterPrefix: 100, date, settings: defaults, range: '1-100', ...extra,
});
const mission = (target: number, board: number[], date: string, extra: Partial<MissionEvent> = {}): MissionEvent => {
  const gate = boundary(cards.get(target)!, board.map(no => cards.get(no)!));
  return { id: `m${++n}`, runId: `run${n}`, date, missionId: missions[0]!.id, stage: 'none', curriculumVersion, readingVersion, assessmentVersion,
    target, board, picks: [target], readable: gate, boundary: gate, early: 0, errors: 0, lower: false, revealed: false, interrupted: false, outcome: 'taken', ...extra };
};
const clean: StudySummary = { version: 1, standardMs: 5000, elapsedMs: 3000, extensions: 0, early: false, extraUpper: false, views: [], eligible: true };
const ok = <T>(records: readonly T[]) => ({ status: records.length ? 'ok' as const : 'empty' as const, records });
function build(input: Partial<{ recite: Event[]; practice: PracticeRecord[]; mission: MissionEvent[] }> & Partial<ReviewQueueInput> = {}) {
  const source = <T>(value: unknown) => (Array.isArray(value) || value === undefined ? ok((value ?? []) as T[]) : value);
  return buildReviewList({ questions, poemIds, cards, todayLocal, todayJst, karuta: karutaReviewAdapter,
    recite: source(input.recite), practice: source(input.practice), mission: source(input.mission) } as ReviewQueueInput);
}
const reasons = (list: ReturnType<typeof build>, poemId: string, filter: 'all' | 'recite' | 'karuta' = 'all') =>
  list.lists[filter].find(item => item.poemId === poemId)?.reasons ?? [];
const ids = (list: ReturnType<typeof build>, poemId: string) => reasons(list, poemId).map(reason => reason.id);
const D = (day: string) => `2026-12-${day}T03:00:00.000Z`;

test('R1 上の句の誤答', () => {
  const list = build({ recite: [answer('p005', '2026-12-09', 'incorrect')] });
  const item = list.lists.all.find(row => row.poemId === 'p005')!;
  assert.deepEqual([item.reasons[0]!.id, item.band, item.reasons[0]!.progress], ['recite:upper:miss', 'miss', 'none']);
});
test('R2 下の句の「わからない！」／R3 設問の無い閲覧は数えるだけ', () => {
  assert.deepEqual(ids(build({ recite: [answer('p005', '2026-12-08', 'viewed', { kind: 'view', method: 'view', effectiveMethod: 'view', questionId: 'q5-low' })] }), 'p005'), ['recite:lower:unknown']);
  const home = build({ recite: [answer('p005', '2026-12-08', 'viewed', { kind: 'view', method: 'view', effectiveMethod: 'view', questionId: undefined })] });
  assert.equal(home.counts.all, 0);
  assert.equal(home.legacy.unclassifiedViews, 1);
});
test('R4 同じ日の正答は外さない（並び順に依存しない）', () => {
  const rows = [answer('p005', '2026-12-09', 'incorrect'), answer('p005', '2026-12-09', 'correct')];
  for (const order of [rows, [...rows].reverse(), [rows[1]!, rows[0]!]]) {
    assert.equal(reasons(build({ recite: order }), 'p005')[0]!.progress, 'corrected-same-day');
  }
});
test('R5 後の日の無補助の正答で外れる／R6 ヒントあり・△では残る／R7 別の学習内容では外れない', () => {
  const miss = answer('p005', '2026-12-09', 'incorrect');
  assert.equal(build({ recite: [miss, answer('p005', '2026-12-10', 'correct')] }).counts.all, 0);
  assert.equal(reasons(build({ recite: [miss, answer('p005', '2026-12-10', 'correct', { hintUsed: true })] }), 'p005')[0]!.progress, 'assisted-later');
  assert.equal(reasons(build({ recite: [miss, answer('p005', '2026-12-10', 'correct', { effectiveMethod: 'kanji-to-kana' })] }), 'p005')[0]!.progress, 'assisted-later');
  const other = build({ recite: [miss, answer('p005', '2026-12-10', 'correct', { questionId: 'q5-low' }), answer('p005', '2026-12-10', 'correct', { itemKey: 'p005:author', questionId: undefined })] });
  assert.deepEqual(ids(other, 'p005'), ['recite:upper:miss']);
});
test('R8 設問の無い誤答は本文（部位不明）で、上の句の正答でも外れる', () => {
  const miss = answer('p005', '2026-12-09', 'incorrect', { questionId: undefined });
  assert.deepEqual(ids(build({ recite: [miss] }), 'p005'), ['recite:text:miss']);
  assert.equal(build({ recite: [miss, answer('p005', '2026-12-10', 'correct')] }).counts.all, 0);
});
test('R9 学習方法をまたいで外さない', () => {
  assert.deepEqual(ids(build({ recite: [answer('p005', '2026-12-09', 'incorrect')], practice: [practice('p005', D('10'))] }), 'p005'), ['recite:upper:miss']);
});
test('R10 通常かるたのお手つき・時間切れ・答えを見た／R11 偶然の正答・中断は出ない', () => {
  assert.deepEqual(ids(build({ practice: [practice('p007', D('09'), { mistakes: 1 })] }), 'p007'), ['karuta:take:miss']);
  assert.deepEqual(ids(build({ practice: [practice('p007', D('09'), { outcome: 'timeout' })] }), 'p007'), ['karuta:take:unknown']);
  assert.deepEqual(ids(build({ practice: [practice('p007', D('09'), { outcome: 'revealed' })] }), 'p007'), ['karuta:take:unknown']);
  assert.equal(build({ practice: [practice('p007', D('09'), { remaining: 1 }), practice('p007', D('09'), { readable: 0, shown: 0 }), practice('p007', D('09'), { outcome: 'aborted' })] }).counts.all, 0);
});
test('R12 お手つきの後：無補助で解除、札の確認・延長・下の句の後は「ヒントありで正解」', () => {
  const miss = practice('p007', D('09'), { mistakes: 1 });
  assert.equal(build({ practice: [miss, practice('p007', D('10'))] }).counts.all, 0);
  const viewed = { ...clean, views: [{ poemId: 'p007', mode: 'full' as const, count: 1 }], eligible: true };
  for (const later of [practice('p007', D('10'), { fieldLength: 2, fixedLength: 1, studySupport: viewed }), practice('p007', D('10'), { studySupport: { ...clean, extensions: 1, eligible: false } }),
    practice('p007', D('10'), { acquiredAt: 'lower' })]) {
    assert.equal(reasons(build({ practice: [miss, later] }), 'p007')[0]!.progress, 'assisted-later');
  }
});
test('R13 頭の音を共有する札との混同／R14 共有しない誤りはお手つき', () => {
  const list = build({ mission: [mission(21, [21, 63], D('09'), { picks: [63, 21], errors: 1 })] });
  assert.deepEqual(ids(list, 'p021'), ['karuta:pair:confusion:63']);
  assert.equal(list.lists.all.some(item => item.poemId === 'p063'), false);
  assert.deepEqual(ids(build({ mission: [mission(21, [5, 21], D('09'), { picks: [5, 21], errors: 1 })] }), 'p021'), ['karuta:take:miss']);
});
test('R15 混同の解除は共通の音数 + 1 以上の盤面だけ', () => {
  const confusion = mission(21, [21, 63], D('09'), { picks: [63, 21], errors: 1 });
  assert.deepEqual(ids(build({ mission: [confusion], practice: [practice('p021', D('10'), { fieldLength: 2, fixedLength: 2, readable: 6 })] }), 'p021'), ['karuta:pair:confusion:63']);
  assert.equal(build({ mission: [confusion, mission(21, [21, 63], D('10'))] }).counts.all, 0);
});
test('R16 期限の来た札は全件／R17 判定は何も書き換えない', () => {
  const pairs: [number, number[]][] = [];
  for (const m of missions) for (const no of m.targetNos) if (boundary(cards.get(no)!, m.boardNos.map(b => cards.get(b)!)) === cards.get(no)!.length && !pairs.some(p => p[0] === no)) pairs.push([no, m.boardNos]);
  const rows = pairs.slice(0, 9).map(([no, board]) => ({ ...mission(no, board, '2026-12-01T03:00:00.000Z'), missionId: missions.find(m => m.boardNos === board)!.id }));
  const before = missionProgress(rows, cards, todayJst);
  const beforeSupport = computeSupport({ evidences: classifyMissions(rows, cards), today: todayJst });
  const list = build({ mission: rows });
  assert.equal(list.counts.karuta, 9);
  assert.ok(list.lists.karuta.every(item => item.reasons[0]!.id === 'karuta:take:due'));
  assert.ok(before.review.length <= 5 && before.review.length < before.due.length);
  assert.equal(before.due.length, 9);
  const after = missionProgress(rows, cards, todayJst);
  assert.deepEqual([[...after.confirmed], [...after.retained], after.review.length, [...after.states].map(([id, s]) => [id, s.complete])],
    [[...before.confirmed], [...before.retained], before.review.length, [...before.states].map(([id, s]) => [id, s.complete])]);
  assert.equal(computeSupport({ evidences: classifyMissions(rows, cards), today: todayJst }).points, beforeSupport.points);
});
test('R18 期限の後に札を確認してから対比：期限が残り「ヒントありで正解」で後ろへ', () => {
  const m = missions.find(x => x.targetNos.some(no => boundary(cards.get(no)!, x.boardNos.map(b => cards.get(b)!)) === cards.get(no)!.length))!;
  const no = m.targetNos.find(t => boundary(cards.get(t)!, m.boardNos.map(b => cards.get(b)!)) === cards.get(t)!.length)!;
  const viewed = { ...clean, views: [{ poemId: `p${String(no).padStart(3, '0')}`, mode: 'full' as const, count: 1 }] };
  const rows = [{ ...mission(no, m.boardNos, '2026-12-01T03:00:00.000Z'), missionId: m.id },
    { ...mission(no, m.boardNos, D('05'), { stage: 'review', assessmentVersion: studyAssessmentVersion, studySupport: viewed, role: 'check' }), missionId: m.id }];
  const reason = build({ mission: rows }).lists.karuta[0]!.reasons[0]!;
  assert.deepEqual([reason.kind, reason.progress], ['due', 'assisted-later']);
});
test('R19 役割なし assessment-2 の延長付き正答は解除しない／R20 assessment-1 の valid は解除／R21 exam の独立正答は解除', () => {
  const miss = practice('p021', D('09'), { mistakes: 1 });
  const extended = mission(21, [21, 63], D('10'), { assessmentVersion: studyAssessmentVersion, studySupport: { ...clean, extensions: 1, eligible: false } });
  assert.equal(reasons(build({ practice: [miss], mission: [extended] }), 'p021')[0]!.progress, 'assisted-later');
  assert.equal(build({ practice: [miss], mission: [mission(21, [21, 63], D('10'))] }).counts.all, 0);
  const exam = missions.find(m => m.id === 'v02-c1-final')!;
  const target = exam.targetNos[0]!;
  const examRow = { ...mission(target, exam.boardNos, D('10'), { assessmentVersion: studyAssessmentVersion, studySupport: clean, role: 'exam' }), missionId: exam.id };
  assert.equal(build({ practice: [practice(`p${String(target).padStart(3, '0')}`, D('09'), { mistakes: 1 })], mission: [examRow] }).counts.all, 0);
});
test('R22 暗唱の期限：青・緑だけ、統合値は使わない', () => {
  const answers = (poemId: string, day: string, count: number, item: 'text' | 'author' = 'text') =>
    Array.from({ length: count }, () => answer(poemId, day, 'correct', { itemKey: `${poemId}:${item}` }));
  const recite = [
    ...answers('p031', D('02').slice(0, 10), 10),
    ...answers('p032', '2026-11-26', 10), ...answers('p032', '2026-11-26', 10, 'author'),
    ...answers('p033', '2026-11-01', 6), ...answers('p033', '2026-11-01', 1, 'author'),
  ];
  const scores = computeMastery(recite).scores;
  assert.deepEqual(['p031', 'p032', 'p033', 'p099'].map(id => poemMastery(id, recite, scores).score), [72, 90, 45, 0]);
  const deadlines = (list: ReturnType<typeof build>) => ['p031', 'p032', 'p033', 'p099'].map(id =>
    reasons(list, id, 'recite').map(reason => [reason.id, reason.dueOn, reason.overdueDays]));
  const expected = [[['recite:text:due', '2026-12-09', 2]], [['recite:text:due', '2026-12-10', 1]], [], []];
  assert.deepEqual(deadlines(build({ recite })), expected);
  const karuta = ['p031', 'p032', 'p033', 'p099'].flatMap(id => [practice(id, D('08')), practice(id, D('09'))]);
  assert.deepEqual(deadlines(build({ recite, practice: karuta })), expected);
});
test('R23 帯と並び：期限＋誤答 → 期限（進みなし→ヒントあり、遅れの大きい順）→ 誤答（なし→ヒントあり→同じ日、新しい順）', () => {
  // 期限は暗唱の青・緑から作れないため、帯の比較は表示用の並べ替え関数と同じ規則を持つ実データで確かめる。
  const miss = (p: string, d: string) => answer(p, d, 'incorrect', { questionId: undefined });
  const list = build({ recite: [miss('p010', '2026-12-09'), miss('p011', '2026-12-07'), miss('p012', '2026-12-09'), answer('p012', '2026-12-09', 'correct', { questionId: undefined }),
    miss('p013', '2026-12-09'), answer('p013', '2026-12-10', 'correct', { questionId: undefined, hintUsed: true })] });
  assert.deepEqual(list.lists.all.map(item => item.poemId), ['p010', 'p011', 'p013', 'p012']);
});
test('R24 絞り込みごとに帯を求める', () => {
  const m = missions.find(x => x.targetNos.includes(40) && boundary(cards.get(40)!, x.boardNos.map(b => cards.get(b)!)) === cards.get(40)!.length);
  assert.ok(m);
  const list = build({ recite: [answer('p040', '2026-12-09', 'incorrect', { questionId: 'q40-up' })], mission: [{ ...mission(40, m.boardNos, '2026-12-01T03:00:00.000Z'), missionId: m.id }] });
  assert.deepEqual([list.lists.all[0]!.band, list.lists.recite[0]!.band, list.lists.karuta[0]!.band], ['due-and-miss', 'miss', 'due']);
  assert.deepEqual(list.counts, { all: 1, recite: 1, karuta: 1 });
});
test('R25 ミッションの器の失敗：読めた分で一覧を作り、注記を出す', () => {
  const list = build({ recite: [answer('p005', '2026-12-09', 'incorrect')], mission: { status: 'failed' } as never });
  assert.ok(list.lists.all.some(item => item.poemId === 'p005'));
  assert.equal(list.sources.mission, 'failed');
  assert.equal(list.emptyState.karuta, 'incomplete');
  assert.equal(typeof reviewCoverageNotice(list, 'all'), 'string');
  assert.equal(reviewCoverageNotice(list, 'recite'), null);
});
test('R26 空の状態：記録なし／理由なし／かるた無効', () => {
  assert.equal(build().emptyState.all, 'no-history');
  assert.equal(build({ recite: [answer('p005', '2026-12-09', 'correct')] }).emptyState.all, 'none');
  const off = build({ practice: { status: 'unavailable' } as never, mission: { status: 'unavailable' } as never });
  assert.equal(off.emptyState.all, 'no-history');
  assert.equal(reviewCoverageNotice(off, 'all'), null);
});
test('R27 旧記録：旧版の誤答・旧 skipped・設問一覧に無い問', () => {
  assert.deepEqual(ids(build({ recite: [answer('p005', '2026-12-09', 'incorrect', { masteryRulesVersion: 0 })] }), 'p005'), ['recite:upper:miss']);
  assert.deepEqual(ids(build({ recite: [answer('p005', '2026-12-09', 'skipped')] }), 'p005'), ['recite:upper:miss']);
  assert.deepEqual(ids(build({ recite: [answer('p005', '2026-12-09', 'incorrect', { questionId: 'gone' })] }), 'p005'), ['recite:text:miss']);
});
test('R28 早取り・中断は理由にも解除にも使わない', () => {
  assert.equal(build({ mission: [mission(21, [21, 63], D('09'), { early: 1, outcome: 'interrupted', interrupted: true })] }).counts.all, 0);
  const miss = practice('p021', D('09'), { mistakes: 1 });
  assert.equal(build({ practice: [miss], mission: [mission(21, [21, 63], D('10'), { early: 1 })] }).counts.all, 1);
});
test('R29 凍結した入力でも例外なく、2 回呼んで同じ結果', () => {
  const deepFreeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; };
  const recite = deepFreeze([answer('p005', '2026-12-09', 'incorrect')]);
  const a = build({ recite: recite as Event[] }), b = build({ recite: recite as Event[] });
  assert.deepEqual(a, b);
});
test('R30 表示行の件数・id の重複なし・並び、表示側の検査（prepareReviewView）を通る', () => {
  const list = build({ recite: [answer('p005', '2026-12-09', 'incorrect'), answer('p006', '2026-12-08', 'incorrect', { questionId: undefined })],
    practice: [practice('p005', D('09'), { mistakes: 1 })] });
  const poemMap = new Map((poems as Poem[]).map(poem => [poem.poemId, poem]));
  const rows = toRecordReviewRows(list, 'all', poemMap);
  assert.deepEqual(reviewCounts(rows.map(row => ({ poem: row.poem, reasons: row.reasons }))), { all: list.counts.all, recitation: list.counts.recite, karuta: list.counts.karuta });
  assert.deepEqual(rows.map(row => row.poem.poemId), list.lists.all.map(item => item.poemId));
  for (const row of rows) assert.equal(new Set(row.reasons.map(r => r.id)).size, row.reasons.length);
  const view = prepareReviewView(list, (l, f) => toRecordReviewRows(l, f, poemMap), reviewCoverageNotice);
  assert.equal(view.filters.all.rows.length, list.counts.all);
});
test('R23 帯と並び（期限を含む）：A 期限＋誤答 → B・C 期限（遅れの大きい順）→ D 期限・ヒントあり → E・F 誤答 → H ヒントあり → G 同じ日', () => {
  const pairs: { no: number; mission: typeof missions[number] }[] = [];
  for (const m of missions) for (const no of m.targetNos) {
    if (boundary(cards.get(no)!, m.boardNos.map(b => cards.get(b)!)) === cards.get(no)!.length && !pairs.some(p => p.no === no)) pairs.push({ no, mission: m });
  }
  const [a, b, c, d] = pairs;
  const contrast = (p: typeof a, date: string, extra: Partial<MissionEvent> = {}) => ({ ...mission(p!.no, p!.mission.boardNos, date, extra), missionId: p!.mission.id });
  const pid = (no: number) => `p${String(no).padStart(3, '0')}`;
  const viewed = { ...clean, views: [{ poemId: pid(d!.no), mode: 'full' as const, count: 1 }] };
  const rows = [contrast(a, D('05')), contrast(b, D('03')), contrast(c, D('07')), contrast(d, '2026-12-01T03:00:00.000Z'),
    contrast(d, D('06'), { stage: 'review', assessmentVersion: studyAssessmentVersion, studySupport: viewed, role: 'check' })];
  const miss = (p: string, day: string) => answer(p, day, 'incorrect', { questionId: undefined });
  const list = build({ mission: rows, practice: [practice(pid(a!.no), D('09'), { mistakes: 1 })],
    recite: [miss('p090', '2026-12-09'), miss('p091', '2026-12-07'), miss('p092', '2026-12-09'), answer('p092', '2026-12-09', 'correct', { questionId: undefined }),
      miss('p093', '2026-12-09'), answer('p093', '2026-12-10', 'correct', { questionId: undefined, hintUsed: true })] });
  const order = [a, b, c, d].map(p => pid(p!.no)).concat(['p090', 'p091', 'p093', 'p092']);
  assert.deepEqual(list.lists.all.map(item => item.poemId), order);
  const [first, second, third, fourth] = list.lists.all;
  assert.deepEqual([first!.band, second!.band, third!.band, fourth!.band], ['due-and-miss', 'due', 'due', 'due']);
  const due = (item: typeof first) => item!.reasons.find(reason => reason.kind === 'due')!;
  assert.ok(due(second).overdueDays! > due(third).overdueDays!);
  assert.deepEqual([due(second).progress, due(third).progress, due(fourth).progress], ['none', 'none', 'assisted-later']);
});
