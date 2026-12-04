import test from 'node:test';
import assert from 'node:assert/strict';
import poems from '../../packages/hyakunin/src/data/generated/poems.json' with { type: 'json' };
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import type { Event } from '../../packages/shared/src/domain/event.ts';
import { defaults, makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { PracticeRecord, RecallRecord } from '../../packages/hyakunin/src/karuta/records.ts';
import {
  assessment, assessmentVersion, boundary, curriculumVersion, jstDay, missionProgress, missions, readingVersion, type MissionEvent,
} from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import {
  classifyMissions, classifyPractice, classifyRecall, computeSupport, supportEvidences, type Evidence, type EvidenceClass,
} from '../../packages/hyakunin/src/karuta/support-evidence.ts';
import { promotionProgress } from '../../packages/hyakunin/src/karuta/promotion.ts';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import { summarizeSession } from '../../packages/hyakunin/src/domain/result.ts';

/*
 * APP-007 習熟度相互加点（裁定 2026-11-29）。補助習熟度 K とかるた系ポイントの規則（§5〜§7・§12）。
 */
const cards = new Map(makeCards(poems as Poem[]).map(card => [card.poem.cardNo, card]));
const DATE = '2026-11-29T01:00:00.000Z';
const TODAY = jstDay(DATE);

function practice(extra: Partial<PracticeRecord> = {}): PracticeRecord {
  return {
    id: 'r1:0', roundId: 'r1', poemId: 'p001', ordinal: 0, outcome: 'taken', mistakes: 0, firstCorrect: true,
    shown: 3, readable: 3, fixedLength: 3, fieldLength: 3, remaining: 5, elapsed: 1200, afterPrefix: 400,
    level: 5, acquiredAt: 'upper', roundSize: 5, date: DATE, settings: { ...defaults }, range: 'all', ...extra,
  };
}

test('support: 通常かるたの段（§5.2）', () => {
  const cls = (extra: Partial<PracticeRecord>) => classifyPractice(practice(extra)).cls;
  assert.equal(cls({}), 'global');
  assert.equal(cls({ fieldLength: 2 }), 'board');
  assert.equal(cls({ acquiredAt: 'lower', usedHint: true, lowerStartedBy: 'manual', elapsed: null, afterPrefix: null }), 'weak');
  assert.equal(cls({ studySupport: { version: 1, standardMs: 10_000, elapsedMs: 9000, extensions: 0, early: false, extraUpper: false, eligible: true,
    views: [{ poemId: 'p001', mode: 'full', count: 1 }] } }), 'select');
  assert.equal(cls({ studySupport: { version: 1, standardMs: 10_000, elapsedMs: 9000, extensions: 0, early: false, extraUpper: false, eligible: true,
    views: [{ poemId: 'p001', mode: 'lower', count: 2 }, { poemId: 'p002', mode: 'full', count: 1 }] } }), 'board');
  assert.equal(cls({ elapsed: null, afterPrefix: null }), 'board');
  assert.equal(cls({ settings: { ...defaults, cardClue: 'always' } }), 'weak');
  assert.equal(cls({ settings: { ...defaults, readingClue: true } }), 'assisted');
  assert.equal(cls({ settings: { ...defaults, reading: 'instant' } }), 'board');
  // 暗記中だけの手がかり（Lv3・4）と暗記時間の延長は下げない（Q5）。
  assert.equal(cls({ settings: { ...defaults, cardClue: 'memorize' } }), 'global');
  assert.equal(cls({ studySupport: { version: 1, standardMs: 10_000, elapsedMs: 20_000, extensions: 1, early: false, extraUpper: false, eligible: false, views: [] } }), 'global');
});

test('support: 加点しない記録とポイント（§5.1・§7）', () => {
  const zero = (extra: Partial<PracticeRecord>) => {
    const evidence = classifyPractice(practice(extra));
    return [evidence.cls, evidence.error, evidence.basePoints];
  };
  assert.deepEqual(zero({ mistakes: 1, firstCorrect: false }), ['zero', true, 3]);
  assert.deepEqual(zero({ remaining: 1 }), ['zero', false, 0]);
  assert.deepEqual(zero({ readable: 2 }), ['zero', false, 3]);
  assert.deepEqual(zero({ outcome: 'skipped', firstCorrect: false, acquiredAt: 'none' }), ['zero', false, 0]);
  assert.deepEqual(zero({ outcome: 'timeout', firstCorrect: false, acquiredAt: 'none' }), ['zero', false, 0]);
});

test('support: 旧記録は shown、新記録は readable で決まり字の到達を判定する（Q6、新旧比較）', () => {
  // フェード中の 1 文字を含む shown=3。読めたのは 2 文字。
  const fresh = practice({ shown: 3, readable: 2 });
  const { readable: _drop, ...legacy } = fresh;
  assert.equal(classifyPractice(fresh).cls, 'zero');
  assert.equal(classifyPractice(legacy).cls, 'global');
  // 読めた文字数が境界以上なら、新旧で結果は同じ。
  const { readable: _same, ...legacyReached } = practice();
  assert.equal(classifyPractice(practice()).cls, classifyPractice(legacyReached).cls);
});

test('support: 決まり字練習の自己評価', () => {
  const recall = (rating: RecallRecord['rating']) => classifyRecall({ id: 'k-' + rating, poemId: 'p002', direction: 'prefix', rating, date: DATE });
  assert.deepEqual([recall('known').cls, recall('known').basePoints], ['selfKnown', 8]);
  assert.deepEqual([recall('hard').cls, recall('hard').basePoints], ['selfHard', 6]);
  assert.deepEqual([recall('again').cls, recall('again').basePoints], ['zero', 3]);
});

let missionId = 0;
function mission(stage: MissionEvent['stage'], no: number, extra: Partial<MissionEvent> = {}): MissionEvent {
  const plan = missions[0]!;
  const gate = boundary(cards.get(no)!, plan.boardNos.map(n => cards.get(n)!));
  const outcome = ['compare', 'flow'].includes(stage) ? 'viewed' : ['find', 'match', 'reverse'].includes(stage) ? 'correct' : 'taken';
  return { id: 'm-' + ++missionId, runId: 'run-1', date: new Date(Date.parse(DATE) + missionId * 1000).toISOString(), missionId: plan.id,
    curriculumVersion, readingVersion, assessmentVersion, target: no, board: plan.boardNos, picks: [no], readable: gate, boundary: gate,
    stage, early: 0, errors: 0, lower: false, revealed: false, interrupted: false, outcome, ...extra };
}

test('support: 友札の段と、同じ回で導入段階の後に来た独立段階の段下げ（§5.2）', () => {
  const no = missions[0]!.newNos[0]!;
  const rows = [mission('compare', no), mission('both', no), mission('poem', no), mission('none', no),
    mission('review', no, { runId: 'run-2' }), mission('match', no, { errors: 1, outcome: 'correct' })];
  const strong: EvidenceClass = assessment(rows[3]!, cards).contrast ? 'global' : 'board';
  const lowered: EvidenceClass = strong === 'global' ? 'board' : 'select';
  const result = classifyMissions(rows, cards);
  assert.deepEqual(result.map(evidence => evidence.cls), ['zero', 'weak', 'assisted', lowered, strong, 'zero']);
  assert.deepEqual(result.map(evidence => evidence.basePoints), [3, 4, 6, lowered === 'board' ? 10 : 8, strong === 'global' ? 12 : 10, 3]);
  assert.equal(result[5]!.error, true);
  assert.equal(result[3]!.poemId, 'p' + String(no).padStart(3, '0'));
  // 取り込み順を変えても判定は同じ（記録の日時で並べてから判定する）。
  assert.deepEqual(classifyMissions([...rows].reverse(), cards).map(evidence => evidence.cls).sort(), result.map(evidence => evidence.cls).sort());
});

let evidenceId = 0;
function ev(day: number, cls: EvidenceClass, extra: Partial<Evidence> = {}): Evidence {
  return { source: 'practice', id: 'e' + ++evidenceId, poemId: 'p001', day, cls, error: false, basePoints: 12, levelFactor: 1, ...extra };
}
const K = (evidences: Evidence[], today?: number) => computeSupport({ evidences, today }).byPoem.get('p001')!;

test('support: K の伸び方は試算（§8.3 推奨案）と一致する', () => {
  assert.equal(K([ev(0, 'global'), ev(0, 'global'), ev(0, 'global'), ev(0, 'global')]).K, 21);
  const daily = Array.from({ length: 11 }, (_, day) => ev(day, 'global'));
  assert.equal(K(daily.slice(0, 7)).K, 84);
  assert.equal(K(daily.slice(0, 8)).K, 85);
  assert.equal(K(daily).K, 100);
  assert.equal(K(Array.from({ length: 30 }, (_, day) => ev(day, 'board'))).K, 70);
  assert.equal(K(Array.from({ length: 30 }, (_, day) => ev(day, 'weak'))).K, 20);
  assert.equal(K(Array.from({ length: 30 }, (_, day) => ev(day, 'assisted'))).K, 35);
});

test('support: 誤答日は −4 し、85→100 の別日加点を受けない（§6.3）', () => {
  const ninety = Array.from({ length: 9 }, (_, day) => ev(day, 'global'));
  assert.equal(K(ninety).K, 90);
  const errorDay = [ev(9, 'global'), ev(9, 'zero', { error: true })];
  assert.equal(K([...ninety, ...errorDay]).K, 86);
  const month = Array.from({ length: 21 }, (_, i) => [ev(9 + i, 'global'), ev(9 + i, 'zero', { error: true })]).flat();
  assert.ok(K([...ninety, ...month]).K <= 86);
  assert.equal(K([ev(0, 'zero', { error: true })]).K, 0);
});

test('support: 同日・同強度の証拠は取り込み順で K もポイントも変わらない（確認事項 4）', () => {
  const day = [1.6, 1.1, 0.7, 1.1, 1.4].map((levelFactor, i) => ev(0, 'global', { id: 'same-' + i, levelFactor }));
  const base = computeSupport({ evidences: day });
  let seed = 7;
  for (let round = 0; round < 30; round++) {
    const shuffled = [...day].sort(() => ((seed = (seed * 48271) % 2147483647) % 3) - 1);
    const again = computeSupport({ evidences: [...shuffled, ...shuffled.slice(0, 2)] });
    assert.equal(again.byPoem.get('p001')!.K, base.byPoem.get('p001')!.K);
    assert.equal(again.points, base.points);
    assert.deepEqual([...again.pointsById].sort(), [...base.pointsById].sort());
  }
  // 上位 3 件は Lv 係数の高い順に全額、4 件目からは ×0.5（K=0 なので弱点倍率 2）。
  assert.equal(base.points, Math.round(12 * 1.6 * 2) + Math.round(12 * 1.4 * 2) + Math.round(12 * 1.1 * 2) + Math.round(12 * 1.1 * 2 * 0.5) + Math.round(12 * 0.7 * 2 * 0.5));
});

test('support: 3 件を数えた後でも、より強い証拠なら置き換わって伸びる（確認事項 2）', () => {
  const boards = [ev(0, 'board'), ev(0, 'board'), ev(0, 'board')];
  assert.equal(K(boards).K, 14);
  assert.equal(K([...boards, ev(0, 'board')]).K, 14);
  assert.equal(K([...boards, ev(0, 'global')]).K, 18);
});

test('support: 案内は当日上限・段の上限・別日条件・暗記 80 以上・K 満点を区別する（確認事項 5）', () => {
  // 伸びる余地があれば何も出さない。
  assert.equal(K([ev(TODAY, 'global')], TODAY).guidance, null);
  // 当日上限。より強い取り方の余地の有無も返す。
  const globals = K([ev(TODAY, 'global'), ev(TODAY, 'global'), ev(TODAY, 'global')], TODAY);
  assert.deepEqual([globals.guidance, globals.strongerToday], ['daily', false]);
  const boards = K([ev(TODAY, 'board'), ev(TODAY, 'board'), ev(TODAY, 'board')], TODAY);
  assert.deepEqual([boards.guidance, boards.strongerToday], ['daily', true]);
  // 段の上限（盤面基準 70）。
  const board = K(Array.from({ length: 10 }, (_, i) => ev(TODAY - 9 + i, 'board')), TODAY);
  assert.deepEqual([board.K, board.guidance, board.ceilingClass], [70, 'ceiling', 'board']);
  // 別日条件（85 以上で今日の +5 を使った、または誤答日）。
  const spaced = K(Array.from({ length: 9 }, (_, i) => ev(TODAY - 8 + i, 'global')), TODAY);
  assert.deepEqual([spaced.K, spaced.guidance], [90, 'spaced']);
  const spacedError = K([...Array.from({ length: 9 }, (_, i) => ev(TODAY - 9 + i, 'global')), ev(TODAY, 'global'), ev(TODAY, 'zero', { error: true })], TODAY);
  assert.deepEqual([spacedError.K, spacedError.guidance], [86, 'spaced']);
  // K 満点。「暗記ずみ」は暗唱 M=100 のときだけ（受入 T3）。
  assert.equal(K(Array.from({ length: 11 }, (_, i) => ev(TODAY - 10 + i, 'global')), TODAY).guidance, 'full');
  assert.equal(computeSupport({ evidences: [ev(TODAY, 'global')], today: TODAY, masteredText: { p001: 100 } }).byPoem.get('p001')!.guidance, 'memorized');
  assert.notEqual(computeSupport({ evidences: [ev(TODAY, 'global')], today: TODAY, masteredText: { p001: 99 } }).byPoem.get('p001')!.guidance, 'memorized');
  // 基準日より後の記録は数えない。
  assert.equal(K([ev(TODAY + 1, 'global')], TODAY), undefined);
});

test('support: 弱点倍率はその日の始めの K で固定し、Lv 係数を掛ける（§7）', () => {
  const first = computeSupport({ evidences: [ev(0, 'global', { levelFactor: 1.1 })] });
  assert.equal(first.points, Math.round(12 * 1.1 * 2));
  const second = computeSupport({ evidences: [ev(0, 'global', { id: 'a' }), ev(1, 'global', { id: 'b' })] });
  assert.equal(second.pointsById.get('practice:b'), Math.round(12 * (1 + (100 - 12) / 100)));
});

test('support: 重複した記録・再取り込みで K とポイントが変わらない', () => {
  const rows = supportEvidences({
    practice: [practice(), practice({ id: 'r1:1', ordinal: 1, poemId: 'p002', fieldLength: 2 })],
    recall: [{ id: 'k1', poemId: 'p001', direction: 'shimo', rating: 'known', date: DATE }],
    missions: [mission('none', missions[0]!.newNos[0]!)], cards,
  });
  const once = computeSupport({ evidences: rows });
  const twice = computeSupport({ evidences: [...rows, ...rows].reverse() });
  assert.deepEqual([...twice.byPoem].sort(), [...once.byPoem].sort());
  assert.equal(twice.points, once.points);
});

function memo(overrides: Partial<Event> = {}): Event {
  return {
    eventId: 'ev-1', product: 'hyakunin', poemId: 'p001', questionId: 'q1', sessionId: 's1', itemKey: 'p001:text', kind: 'answer',
    method: 'free-input', outcome: 'correct', hintUsed: false, effectiveMethod: 'free-input', delta: 9, localDate: '2026-11-29',
    sameSessionRepeat: false, appVersion: 'test', dataVersion: 1, masteryRulesVersion: 1, ...overrides,
  };
}

test('support: 記録一覧は補助を渡さなければ従来と同じ。渡すと 2 層の内訳が付き、制御には効かない（非干渉）', () => {
  const events = [memo(), memo({ eventId: 'ev-2', poemId: 'p002', itemKey: 'p002:text', outcome: 'incorrect' })];
  const poemIds = ['p001', 'p002', 'p003'];
  const plain = summarizeHistory({ events, poemIds });
  const empty = summarizeHistory({ events, poemIds, support: { byPoem: new Map(), points: 0 } });
  assert.deepEqual(empty.entries.map(({ memorizedPercent: _m, supportPercent: _s, ...rest }) => rest), plain.entries);
  assert.equal(plain.entries.some(entry => 'memorizedPercent' in entry), false);
  const withSupport = summarizeHistory({ events, poemIds, support: { byPoem: new Map([['p002', { K: 60 }], ['p003', { K: 100 }]]), points: 41 } });
  const [p1, p2, p3] = withSupport.entries;
  assert.deepEqual([p1!.percent, p1!.supportPercent], [plain.entries[0]!.percent, 0]);
  assert.ok(p2!.percent > plain.entries[1]!.percent);
  assert.deepEqual([p3!.percent, p3!.memorizedPercent, p3!.supportPercent, p3!.untouched], [64, 0, 64, false]);
  // 要復習・完全制覇は暗記の記録だけで決まる。
  assert.deepEqual(withSupport.entries.map(entry => [entry.needsReview, entry.conquered]), plain.entries.map(entry => [entry.needsReview, entry.conquered]));
  assert.equal(withSupport.points, plain.points + 41);
  assert.equal(summarizeHistory({ events: [], poemIds, support: { byPoem: new Map([['p003', { K: 12 }]]), points: 26 } }).isEmpty, false);
});

test('support: 結果画面の伸びは統合後の値で示し、暗記で確かめた分を添える（Q7・§12.2 E）', () => {
  const input = { sessionId: 's2', range: { from: 1, to: 1 }, outcomes: [{ questionId: 'q2', poemId: 'p001', kind: 'correct' as const }],
    allEvents: [memo({ sessionId: 's1' }), memo({ eventId: 'ev-2', sessionId: 's2', questionId: 'q2' })], poemIds: ['p001'], today: '2026-11-30' };
  const plain = summarizeSession(input);
  const supported = summarizeSession({ ...input, support: new Map([['p001', 100]]) });
  const change = supported.changes[0]!;
  assert.equal(change.memorizedBefore, plain.changes[0]!.before);
  assert.equal(change.memorizedAfter, plain.changes[0]!.after);
  assert.ok(change.after - change.before < change.memorizedAfter! - change.memorizedBefore!);
  assert.deepEqual(summarizeSession({ ...input, support: new Map() }).changes, plain.changes);
  assert.deepEqual(supported.recommendation, plain.recommendation);
  assert.equal(supported.points, plain.points);
});

test('support: readable の追加は昇級と友札の達成に影響しない（非干渉）', () => {
  const rows = Array.from({ length: 10 }, (_, i) => practice({ id: 'r' + (i < 5 ? 'a' : 'b') + ':' + (i % 5), roundId: 'r' + (i < 5 ? 'a' : 'b'),
    ordinal: i % 5, poemId: 'p' + String(i + 1).padStart(3, '0'), remaining: 5 - (i % 5), rated: true, level: 1,
    date: i < 5 ? '2026-11-28T01:00:00.000Z' : DATE }));
  const withoutReadable = rows.map(({ readable: _r, ...rest }) => rest);
  assert.deepEqual(promotionProgress(rows, 1), promotionProgress(withoutReadable, 1));
  const events = [mission('compare', missions[0]!.newNos[0]!), mission('none', missions[0]!.newNos[0]!)];
  const progress = missionProgress(events, cards, TODAY);
  supportEvidences({ missions: events, cards });
  assert.deepEqual(missionProgress(events, cards, TODAY), progress);
});

test('support: 暗唱が満点でない歌には、K=100 でも両方満点の印が付かない（Q10）', () => {
  const events = [memo()];
  const entry = summarizeHistory({ events, poemIds: ['p001'], support: { byPoem: new Map([['p001', { K: 100 }]]), points: 0 } }).entries[0]!;
  assert.equal('bothFull' in entry, false);
});
