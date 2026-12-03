import test from 'node:test';
import assert from 'node:assert/strict';
import poems from '../../packages/hyakunin/src/data/generated/poems.json' with { type: 'json' };
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import {
  assessmentVersion, boundary, curriculumVersion, jstDay, mergeSameEvent, missionProgress, missions, missionTasks,
  parseMissionEvents, readingVersion, studyAssessmentVersion, type Mission, type MissionEvent,
} from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import { missionArchive, parseMissionArchive } from '../../packages/hyakunin/src/karuta/tomofuda-records.ts';
import { computeSupport, classifyMissions } from '../../packages/hyakunin/src/karuta/support-evidence.ts';
import type { StudySummary } from '../../packages/hyakunin/src/karuta/study-support.ts';

/*
 * 採点の再裁定 段C（Q11・Q12・Q15）。役割のある新しい記録だけを新しい規則で判定する。
 * 受入 T5・T6・T11・T12・T13・T15。
 */
const cards = new Map(makeCards(poems as Poem[]).map(card => [card.poem.cardNo, card]));
const day0 = '2026-11-27T10:00:00.000Z';
const dayAt = (offset: number) => new Date(Date.parse(day0) + offset * 86_400_000).toISOString();
let id = 0;

const clean: StudySummary = { version: 1, standardMs: 5000, elapsedMs: 3000, extensions: 0, early: false, extraUpper: false, views: [], eligible: true };
const viewed = (no: number, mode: 'full' | 'lower' = 'full'): StudySummary =>
  ({ ...clean, views: [{ poemId: 'p' + String(no).padStart(3, '0'), mode, count: 1 }] });

function event(mission: Mission, stage: MissionEvent['stage'], no: number, extra: Partial<MissionEvent> = {}): MissionEvent {
  const gate = boundary(cards.get(no)!, mission.boardNos.map(n => cards.get(n)!));
  const outcome = ['compare', 'flow'].includes(stage) ? 'viewed' : ['find', 'match', 'reverse'].includes(stage) ? 'correct' : 'taken';
  return { id: 'ev-' + ++id, runId: 'run-' + id, date: day0, missionId: mission.id, curriculumVersion, readingVersion, assessmentVersion,
    target: no, board: mission.boardNos, picks: [no], readable: gate, boundary: gate, stage,
    early: 0, errors: 0, lower: false, revealed: false, interrupted: false, outcome, ...extra };
}
const roled = (mission: Mission, stage: MissionEvent['stage'], no: number, role: MissionEvent['role'], study = clean, extra: Partial<MissionEvent> = {}) =>
  event(mission, stage, no, { assessmentVersion: studyAssessmentVersion, studySupport: study, role, ...extra });

/** 全首の対比が成り立つ（境界が百首の決まり字長と一致する）課題と札。 */
function contrastPair(): [Mission, number] {
  for (const mission of missions) for (const no of mission.targetNos) {
    if (boundary(cards.get(no)!, mission.boardNos.map(n => cards.get(n)!)) === cards.get(no)!.length) return [mission, no];
  }
  throw new Error('no contrast pair');
}
const [cm, cno] = contrastPair();
const today = jstDay(dayAt(60));

test('T12 役割の検査：段・版・試験課題に合わない記録は読み込みで拒む', () => {
  const exam = missions.find(m => m.id === 'v02-c1-final')!;
  const start = missions.find(m => m.id === 'v02-c1-start')!;
  const ok = [roled(start, 'both', start.targetNos[0]!, 'practice'), roled(start, 'none', start.targetNos[0]!, 'check'),
    roled(exam, 'none', exam.targetNos[0]!, 'exam')];
  assert.equal(parseMissionEvents(ok).length, 3);
  const bad = [
    roled(start, 'none', start.targetNos[0]!, 'practice'),
    roled(start, 'both', start.targetNos[0]!, 'check'),
    roled(start, 'none', start.targetNos[0]!, 'exam'),
    roled(exam, 'both', exam.targetNos[0]!, 'exam'),
    roled(start, 'compare', start.targetNos[0]!, 'check', clean, { outcome: 'viewed' }),
    event(start, 'none', start.targetNos[0]!, { role: 'check' }),
    roled(start, 'none', start.targetNos[0]!, 'bogus' as never),
  ];
  for (const row of bad) assert.throws(() => parseMissionEvents([row]), /Invalid mission records/);
  // 写しは役割を落とさず、項目の位置が固定される。
  const [copy] = parseMissionEvents([ok[1]]);
  assert.equal(copy!.role, 'check');
  assert.equal(Object.keys(copy!).at(-1), 'role');
});

test('T6 取れた札：役割なしは今のまま、役割ありは札の確認なしのときだけ', () => {
  const m = missions[0]!; const no = m.targetNos[0]!;
  assert.ok(missionProgress([event(m, 'none', no)], cards, today).confirmed.has(no));
  assert.ok(missionProgress([roled(m, 'none', no, 'check')], cards, today).confirmed.has(no));
  assert.equal(missionProgress([roled(m, 'none', no, 'check', viewed(no))], cards, today).confirmed.has(no), false);
  assert.equal(missionProgress([roled(m, 'none', no, 'check', viewed(no, 'lower'))], cards, today).confirmed.has(no), false);
  // 既存の取れた札は、後の支援付きの記録で取り消されない。
  assert.ok(missionProgress([event(m, 'none', no), roled(m, 'none', no, 'check', viewed(no))], cards, today).confirmed.has(no));
});

test('T15 再確認済み：役割ありは独立の対比だけで日程を始め・進める。独立でない記録は進めも戻しもしない', () => {
  const start = roled(cm, 'none', cno, 'check', clean, { date: dayAt(0) });
  const assisted = roled(cm, 'review', cno, 'check', viewed(cno), { date: dayAt(2) });
  const p1 = missionProgress([start, assisted], cards, today);
  assert.equal(p1.retained.has(cno), false);
  assert.deepEqual([p1.schedule.get(cno)!.step, p1.schedule.get(cno)!.due], [0, jstDay(dayAt(0)) + 1]);
  const independent = roled(cm, 'review', cno, 'check', clean, { date: dayAt(3) });
  const p2 = missionProgress([start, assisted, independent], cards, today);
  assert.ok(p2.retained.has(cno));
  assert.equal(p2.schedule.get(cno)!.step, 1);
  // 支援付きで始めた日程はない。
  assert.equal(missionProgress([roled(cm, 'none', cno, 'check', viewed(cno), { date: dayAt(0) })], cards, today).schedule.has(cno), false);
  // 役割なしは札の確認の有無を見ない（今のまま）。
  const legacy = [event(cm, 'none', cno, { date: dayAt(0) }), event(cm, 'review', cno, { date: dayAt(2), assessmentVersion: studyAssessmentVersion, studySupport: viewed(cno) })];
  assert.ok(missionProgress(legacy, cards, today).retained.has(cno));
});

test('T5 支援付き正答：役割ありは物理条件で数え、札の確認で段を下げる。K は減らない', () => {
  const m = cm; const no = cno;
  const cls = (row: MissionEvent) => classifyMissions([row], cards)[0]!;
  assert.equal(cls(roled(m, 'none', no, 'check')).cls, 'global');
  assert.equal(cls(roled(m, 'none', no, 'check', viewed(no, 'lower'))).cls, 'board');
  assert.equal(cls(roled(m, 'none', no, 'check', viewed(no, 'full'))).cls, 'select');
  // 役割なしの支援付き（資格なし）は 0 点のまま。
  const legacyAssisted = event(m, 'none', no, { assessmentVersion: studyAssessmentVersion, studySupport: { ...viewed(no), eligible: false, extraUpper: true } });
  assert.deepEqual([cls(legacyAssisted).cls, cls(legacyAssisted).basePoints], ['zero', 0]);
  const roledAssisted = roled(m, 'none', no, 'check', { ...viewed(no), eligible: false, extraUpper: true });
  assert.notEqual(cls(roledAssisted).cls, 'zero');
  // 誤答は今のまま誤答日。
  assert.equal(cls(roled(m, 'none', no, 'check', clean, { errors: 1, picks: [m.boardNos.find(n => n !== no)!, no] })).error, true);
  const before = computeSupport({ evidences: classifyMissions([event(m, 'none', no)], cards), today }).byPoem.get(`p${String(no).padStart(3, '0')}`)!.K;
  const after = computeSupport({ evidences: classifyMissions([event(m, 'none', no), roled(m, 'none', no, 'check', viewed(no), { date: dayAt(1) })], cards), today })
    .byPoem.get(`p${String(no).padStart(3, '0')}`)!.K;
  assert.ok(after >= before);
});

test('T11 更新前後の完全一致：役割のない既存の記録だけなら、取れた札・再確認済み・日程・課題・K・ポイントが変わらない', () => {
  // 既存の記録を模した、役割なしの記録の流れ（全課題の完了と、日を空けた復習）。
  const rows: MissionEvent[] = missions.filter(m => !m.optional).flatMap(m =>
    missionTasks(m).flatMap(task => task.targets.map(no => event(m, task.stage, no, { date: dayAt(0) }))));
  rows.push(event(cm, 'review', cno, { date: dayAt(2) }), event(cm, 'review', cno, { date: dayAt(5), errors: 1, picks: [cm.boardNos.find(n => n !== cno)!, cno] }));
  const p = missionProgress(rows, cards, today);
  // 期待値は旧実装の規則（役割を見ない）で手計算した不変量。
  assert.equal(p.confirmed.size, 100);
  assert.ok(p.retained.has(cno));
  assert.equal([...p.states.values()].filter(s => s.complete).length, 78);
  // 記録の書き出し・取り込みを経ても同じ値になる。
  const again = missionProgress(parseMissionArchive(missionArchive(rows)), cards, today);
  assert.deepEqual([...again.confirmed].sort(), [...p.confirmed].sort());
  assert.deepEqual([...again.schedule], [...p.schedule]);
  const support = computeSupport({ evidences: classifyMissions(rows, cards), today });
  const supportAgain = computeSupport({ evidences: classifyMissions(parseMissionEvents(rows), cards), today });
  assert.equal(support.points, supportAgain.points);
});

test('T13 役割の落ちた記録の取り込み直し：同じ記録とみなし、保存済み（役割付き）を残す', () => {
  const m = missions[0]!; const no = m.targetNos[0]!;
  const withRole = roled(m, 'none', no, 'check');
  const { role: _r, ...dropped } = withRole;
  assert.equal(mergeSameEvent(withRole, dropped as MissionEvent), withRole);
  assert.equal(mergeSameEvent(dropped as MissionEvent, withRole), withRole);
  assert.equal(mergeSameEvent(withRole, { ...withRole, picks: [m.boardNos.find(n => n !== no)!] }), undefined);
  // 同じ id で役割違いは同じ記録ではない。
  assert.equal(mergeSameEvent(withRole, { ...withRole, role: 'practice' }), undefined);
  const p = missionProgress([withRole, dropped as MissionEvent], cards, today);
  assert.ok(p.confirmed.has(no));
  // 書き出しの版は変えない。
  assert.equal(JSON.parse(missionArchive([withRole])).version, 2);
  assert.equal(parseMissionArchive(missionArchive([withRole]))[0]!.role, 'check');
});

test('T7 初回の課題は both の 3 対象だけ。旧記録で 3 対象が済んでいればクリア', () => {
  const start = missions.find(m => m.id === 'v02-c1-start')!;
  const tasks = missionTasks(start);
  assert.deepEqual(tasks.map(task => task.stage), ['both']);
  assert.equal(tasks[0]!.targets.length, 3);
  const legacy = start.targetNos.map(no => event(start, 'both', no));
  assert.equal(missionProgress(legacy, cards, today).states.get(start.id)!.complete, true);
  // 取れた札には入れない（both は練習）。
  assert.equal(missionProgress(legacy, cards, today).confirmed.size, 0);
});

test('T14 試験：exam の記録だけが合格。check は試験課題の進行に数えないが、取れた札には入る。旧クリアは合格にしない', () => {
  const exam = missions.find(m => m.id === 'v02-c1-final')!;
  const noneTargets = exam.targetNos;
  const examRows = noneTargets.map(no => roled(exam, 'none', no, 'exam', clean, { date: dayAt(1) }));
  const checkRows = noneTargets.map(no => roled(exam, 'none', no, 'check', clean, { date: dayAt(1) }));
  const ofState = (rows: MissionEvent[]) => missionProgress(rows, cards, today).states.get(exam.id)!;
  assert.equal(ofState(examRows).passed, true);
  assert.equal(ofState(examRows).passedOn, jstDay(dayAt(1)));
  assert.ok(ofState(examRows).remaining.every(task => task.stage !== 'none'));
  assert.equal(ofState(checkRows).passed, false);
  assert.ok(ofState(checkRows).remaining.some(task => task.stage === 'none'));
  assert.equal(missionProgress(checkRows, cards, today).confirmed.size, new Set(noneTargets).size);
  // 札を確認した試験の記録は合格にならない。
  assert.equal(ofState(noneTargets.map(no => roled(exam, 'none', no, 'exam', viewed(no)))).passed, false);
  // 旧記録の none はクリアに数えるが、合格ではない。
  const legacy = noneTargets.map(no => event(exam, 'none', no));
  assert.ok(ofState(legacy).remaining.every(task => task.stage !== 'none'));
  assert.equal(ofState(legacy).passed, false);
  // 試験課題は 11 件・対象は延べ 107。
  const examMissions = missions.filter(m => !m.optional && m.template === 'final' && (m.id === 'v02-c1-final' || m.chapter === 7));
  assert.equal(examMissions.length, 11);
  assert.equal(examMissions.reduce((n, m) => n + m.targetNos.length, 0), 107);
});
