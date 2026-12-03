import curriculum from './tomofuda-curriculum.json' with { type: 'json' };
import { uniquePrefixLength, type Card } from './engine.ts';
import { validStudySummary, type StudySummary } from './study-support.ts';
import { isExamMission, learningTasks, studyConditions, type TrialRole } from './learning-policy.ts';

export const curriculumVersion = 'tomofuda-curriculum-0.2';
export const readingVersion = 'karuta-comparison-1';
export const assessmentVersion = 'tomofuda-assessment-1';
export const studyAssessmentVersion = 'tomofuda-assessment-2';

export const chapters = ['はじめの七首', '二枚札', '三枚札', '大山札', '紛らわしい札', '百首を網羅', '総仕上げ'];

type Hint = 'both' | 'poem' | 'none';
export type Stage = 'compare' | 'match' | 'reverse' | 'find' | 'flow' | 'wait' | Hint;
export type Mission = (typeof curriculum)[number];
export type Task = { stage: Stage; targets: number[]; board: number[] };
export type MissionEvent = {
  id: string; runId: string; date: string; missionId: string; stage: Stage | 'shortcut' | 'review';
  curriculumVersion: typeof curriculumVersion; readingVersion: typeof readingVersion; assessmentVersion: typeof assessmentVersion | typeof studyAssessmentVersion;
  studySupport?: StudySummary;
  /** 取る段階の新しい記録だけに付く役割（採点の再裁定 段C）。無い記録は旧規則で判定する。 */
  role?: TrialRole;
  target: number; board: number[]; picks: number[]; readable: number; boundary: number;
  early: number; errors: number; lower: boolean; revealed: boolean; interrupted: boolean;
  outcome: 'taken' | 'skipped' | 'viewed' | 'correct' | 'wrong' | 'interrupted';
};

const eventStages = ['compare', 'match', 'reverse', 'find', 'flow', 'wait', 'both', 'poem', 'none', 'shortcut', 'review'] as const;
const roles = ['practice', 'check', 'exam'] as const;
const outcomes = ['taken', 'skipped', 'viewed', 'correct', 'wrong', 'interrupted'] as const;
export const missionEventLimit = 50_000;
export const missions: readonly Mission[] = curriculum;
export const missionById = new Map(missions.map(mission => [mission.id, mission]));

export function boundary(target: Card, board: readonly Card[]): number {
  const length = uniquePrefixLength(target.reading, board.filter(card => card !== target).map(card => card.reading));
  if (!board.includes(target) || length === null) throw new Error('Invalid mission board.');
  return length;
}

export function missionTasks(mission: Mission): Task[] {
  const { template, targetNos, newNos, boardNos } = mission;
  const whole = (stage: Stage): Task => ({ stage, targets: targetNos, board: boardNos });
  if (mission.optional) return [whole('flow')];
  const tasks: Task[] = [];
  const introduction = { targets: newNos, board: boardNos };
  if (template === 'branch') tasks.push(whole('compare'));
  if (newNos.length > 0) {
    const prefix = (stage: Stage) => ({ ...introduction, stage });
    if (template !== 'first') tasks.push(prefix('compare'));
    if (template === 'match' || template === 'link') tasks.push(prefix('match'));
    if (template === 'reverse' || template === 'find' || template === 'flow' || template === 'wait') tasks.push(prefix(template));
    tasks.push(prefix('both'), prefix('poem'));
  }
  tasks.push(whole('none'));
  // 初回の課題は both の 3 対象だけ（Q13）。旧記録で 3 対象が済んでいればクリアになる。
  return [...learningTasks(mission, tasks)];
}

export type CardsByNumber = ReadonlyMap<number, Card>;

/** 札取りで並べられる札の上限（2026-12-04 札を増やす指示で10から20へ）。 */
export const maxMissionBoard = 20;
const shared = (a: readonly string[], b: readonly string[]) => {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) length++;
  return length;
};

/** 足しても、課題の札それぞれの決まり字の境目が変わらない札か。採点の基準（境目・対比）を保つための条件。 */
export function fitsCore(extra: Card, core: readonly Card[], gates?: ReadonlyMap<Card, number>): boolean {
  if (core.includes(extra)) return false;
  return core.every(card => shared(extra.reading, card.reading) < (gates?.get(card) ?? boundary(card, core)));
}

/** 記録の札が、課題の札に「境目を変えない札」だけを足したものか（増やす前の記録は課題の札と同じ並び）。 */
export function boardMatchesMission(board: readonly number[], mission: Mission, cards: CardsByNumber): boolean {
  if (board.length < mission.boardNos.length || board.length > maxMissionBoard || new Set(board).size !== board.length) return false;
  if (!mission.boardNos.every(no => board.includes(no))) return false;
  const extras = board.filter(no => !mission.boardNos.includes(no));
  if (!extras.length) return true;
  const core = mission.boardNos.map(no => cards.get(no));
  if (core.some(card => !card)) return false;
  return extras.every(no => { const card = cards.get(no); return !!card && fitsCore(card, core as Card[]); });
}


const sameNumbers = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every(no => b.includes(no));
export const jstDay = (date: string) => Math.floor((Date.parse(date) + 9 * 3_600_000) / 86_400_000);

export function validateCurriculum(cards: CardsByNumber): void {
  if (cards.size !== 100 || missionById.size !== 79) throw new Error('Unexpected curriculum size.');
  const introduced = new Set<number>();
  const prior = new Map<string, Set<number>>();
  const finals: number[] = [];
  for (const mission of missions) {
    const { id, newNos, targetNos, boardNos, focusGroup, prerequisites } = mission;
    const available = new Set(prerequisites.flatMap(key => {
      const previous = prior.get(key);
      if (!previous || missionById.get(key)?.optional) throw new Error('Invalid mission prerequisite: ' + id);
      return [...previous];
    }));
    if (boardNos.length > 10 || boardNos.length < 2 || new Set(boardNos).size !== boardNos.length ||
        new Set(targetNos).size !== targetNos.length || new Set(newNos).size !== newNos.length ||
        newNos.length > 3 || newNos.some(no => introduced.has(no) || !targetNos.includes(no)) ||
        targetNos.some(no => !boardNos.includes(no)) ||
        boardNos.some(no => !cards.has(no) || (!available.has(no) && !newNos.includes(no)))) {
      throw new Error('Invalid mission board: ' + id);
    }
    const board = boardNos.map(no => cards.get(no)!);
    if (focusGroup && board.some(card => !card.reading.join('').startsWith(focusGroup))) {
      throw new Error('Invalid focus group: ' + id);
    }
    if (mission.chapter === 7) {
      if (board.length !== 10 || !sameNumbers(targetNos, boardNos) ||
          board.some(card => boundary(card, board) !== card.length)) {
        throw new Error('Missing final comparison card: ' + id);
      }
      finals.push(...targetNos);
    }
    for (const no of newNos) introduced.add(no);
    prior.set(id, new Set([...available, ...newNos]));
  }
  if (introduced.size !== 100 || finals.length !== 100 || new Set(finals).size !== 100) throw new Error('Incomplete curriculum.');
}

function isVersionedEvent(row: unknown): row is MissionEvent {
  if (!row || typeof row !== 'object') return false;
  const event = row as MissionEvent;
  const number = (value: unknown, min: number, max: number) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
  return event.curriculumVersion === curriculumVersion && event.readingVersion === readingVersion &&
    ((event.assessmentVersion === assessmentVersion && event.studySupport === undefined) ||
      (event.assessmentVersion === studyAssessmentVersion && validStudySummary(event.studySupport))) &&
    /^[a-zA-Z0-9-]{1,100}$/.test(event.id) && typeof event.id === 'string' &&
    /^[a-zA-Z0-9-]{1,100}$/.test(event.runId) && typeof event.runId === 'string' &&
    typeof event.date === 'string' && Number.isFinite(Date.parse(event.date)) && new Date(event.date).toISOString() === event.date &&
    typeof event.missionId === 'string' && eventStages.includes(event.stage) && outcomes.includes(event.outcome) &&
    number(event.target, 1, 100) && Array.isArray(event.board) && event.board.length >= 2 && event.board.length <= maxMissionBoard &&
    new Set(event.board).size === event.board.length && event.board.every(no => number(no, 1, 100)) &&
    event.board.includes(event.target) && Array.isArray(event.picks) && event.picks.length <= 20 &&
    event.picks.every(no => event.board.includes(no)) &&
    number(event.readable, 0, 100) && number(event.boundary, 1, 100) &&
    number(event.early, 0, 20) && number(event.errors, 0, 20) &&
    [event.lower, event.revealed, event.interrupted].every(flag => typeof flag === 'boolean') && validRole(event);
}

/**
 * 役割の検査（段C）。役割は札の確認の記録（assessment-2）を持つ取る段階だけに付く。
 * practice は both・poem、check は none・wait・shortcut・review、exam は試験課題の none だけ。
 */
function validRole(event: MissionEvent): boolean {
  if (event.role === undefined) return !('role' in event);
  if (!roles.includes(event.role) || event.assessmentVersion !== studyAssessmentVersion || !event.studySupport) return false;
  if (event.role === 'practice') return event.stage === 'both' || event.stage === 'poem';
  if (event.role === 'check') return event.stage === 'none' || event.stage === 'wait' || event.stage === 'shortcut' || event.stage === 'review';
  const mission = missionById.get(event.missionId);
  return event.stage === 'none' && mission !== undefined && isExamMission(mission);
}

/** 役割を除いた写し。 */
function withoutRole(event: MissionEvent): MissionEvent {
  const rest = { ...event };
  delete rest.role;
  return rest;
}

/**
 * 同じ id の 2 つの記録を同じ記録とみなせるか（段C、T13）。完全一致か、片方だけに役割があり、ほかが同一のとき。
 * 旧版の端末を経て役割の落ちた記録を取り込み直しても衝突にしない。戻り値は残す記録（役割のある方）。
 */
export function mergeSameEvent(stored: MissionEvent, incoming: MissionEvent): MissionEvent | undefined {
  const a = JSON.stringify(stored), b = JSON.stringify(incoming);
  if (a === b) return stored;
  if (stored.role !== undefined && incoming.role === undefined && JSON.stringify(withoutRole(stored)) === b) return stored;
  if (incoming.role !== undefined && stored.role === undefined && JSON.stringify(withoutRole(incoming)) === a) return incoming;
  return undefined;
}

export function parseMissionEvents(rows: unknown): MissionEvent[] {
  if (!Array.isArray(rows) || rows.length > missionEventLimit || !rows.every(isVersionedEvent)) {
    throw new TypeError('Invalid mission records.');
  }
  return rows.map(event => {
    const { id, runId, date, missionId, stage, target, board, picks, readable, boundary, early, errors,
      lower, revealed, interrupted, outcome, studySupport, role } = event;
    return { id, runId, date, missionId, stage, curriculumVersion, readingVersion, assessmentVersion: event.assessmentVersion, target,
      board, picks, readable, boundary, early, errors, lower, revealed, interrupted, outcome,
      ...(studySupport && { studySupport }), ...(role && { role }) };
  });
}

export function assessment(event: MissionEvent, cards: CardsByNumber) {
  const target = cards.get(event.target);
  const board = event.board.map(no => cards.get(no));
  if (!target || board.some(card => !card)) return { valid: false, contrast: false, physical: false };
  const gate = boundary(target, board as Card[]);
  const independent = event.stage === 'none' || event.stage === 'shortcut' || event.stage === 'review' || event.stage === 'wait';
  // physical：支援の有無を除いた物理条件（正しい札、境界まで聞いた、お手つき・早取りなし、追加表示なし、中断なし）。
  const physical = event.outcome === 'taken' && event.picks.length === 1 && event.picks[0] === event.target &&
    event.readable >= gate && event.readable <= target.reading.length && event.boundary === gate &&
    event.early === 0 && event.errors === 0 && !event.lower && !event.revealed && !event.interrupted;
  const valid = (!independent || event.studySupport?.eligible !== false) && physical;
  return { valid, contrast: valid && gate === target.length, physical };
}

export function missionProgress(events: readonly MissionEvent[], cards: CardsByNumber, today = jstDay(new Date().toISOString())) {
  const seen = new Map<string, MissionEvent>();
  for (const event of events) {
    if (!isVersionedEvent(event) || jstDay(event.date) > today) continue;
    const prior = seen.get(event.id);
    const kept = prior ? mergeSameEvent(prior, event) : event;
    if (!kept) throw new Error('Conflicting mission event ID.');
    seen.set(event.id, kept);
  }
  const byMission = new Map<string, MissionEvent[]>();
  const confirmed = new Set<number>();
  const retained = new Set<number>();
  const days = new Map<number, { due: number; step: number; latest: number; runId: string }>();
  const sorted = [...seen.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const event of sorted) {
    const mission = missionById.get(event.missionId);
    if (!mission || !mission.targetNos.includes(event.target) || !boardMatchesMission(event.board, mission, cards)) continue;
    if (!byMission.has(event.missionId)) byMission.set(event.missionId, []);
    byMission.get(event.missionId)!.push(event);
    if (event.stage !== 'none' && event.stage !== 'shortcut' && event.stage !== 'review') continue;
    const scored = assessment(event, cards);
    if (event.stage === 'shortcut' && !scored.contrast) continue;
    const day = jstDay(event.date);
    const previous = days.get(event.target);
    // 記録ごとに、作られたときの規則で判定する（段C、Q12・Q15）。役割のない記録は今の規則のまま。
    const independent = event.role === undefined || studyConditions(event.studySupport).independent;
    const contrast = scored.contrast && independent;
    if (scored.valid && independent && event.stage !== 'review') confirmed.add(event.target);
    // 対比は満たしたが札を確認した新しい記録は、日程を進めも戻しもしない。
    if (scored.contrast && !independent) continue;
    if (contrast && !previous && event.stage !== 'review') {
      days.set(event.target, { due: day + 1, step: 0, latest: day, runId: event.runId });
    } else if (previous && day >= previous.due && event.runId !== previous.runId) {
      if (contrast) {
        const step = Math.min(previous.step + 1, 4);
        retained.add(event.target);
        days.set(event.target, { due: day + [1, 3, 7, 14, 30][step], step, latest: day, runId: event.runId });
      } else if (event.stage === 'review' && event.studySupport?.eligible !== false && !event.interrupted && event.outcome !== 'interrupted') {
        days.set(event.target, { due: day + 1, step: 0, latest: day, runId: event.runId });
      }
    }
  }

  const states = new Map<string, { complete: boolean; unlocked: boolean; remaining: Task[]; shortened: ReadonlySet<number>;
    completedByStage: ReadonlyMap<Stage, ReadonlySet<number>>; passed: boolean; passedOn?: number }>();
  for (const mission of missions) {
    const evidence = byMission.get(mission.id) ?? [];
    const exam = isExamMission(mission);
    // 試験の合格の記録（Q14）：role exam・none・物理条件・札の確認なし。
    const examProof = (event: MissionEvent) => event.role === 'exam' && event.stage === 'none' &&
      assessment(event, cards).valid && studyConditions(event.studySupport).independent;
    const shortened = new Set(evidence.filter(event => event.stage === 'shortcut' && assessment(event, cards).contrast)
      .map(event => event.target));
    const completedByStage = new Map<Stage, ReadonlySet<number>>();
    const remaining = missionTasks(mission).map(task => {
      const completed = new Set(task.targets.filter(no => evidence.some(event => {
        if (event.stage !== task.stage || event.target !== no || event.interrupted) return false;
        if (task.stage === 'compare' || task.stage === 'flow') return event.outcome === 'viewed';
        if (task.stage === 'match' || task.stage === 'reverse' || task.stage === 'find') return event.outcome === 'correct';
        // 試験課題の none は、役割のある記録では試験の記録だけで進む（練習の記録で試験を素通りしない）。
        if (exam && task.stage === 'none' && event.role !== undefined) return examProof(event);
        return assessment(event, cards).valid;
      })));
      completedByStage.set(task.stage, completed);
      return { ...task, targets: task.targets.filter(no => !shortened.has(no) && !completed.has(no)) };
    }).filter(task => task.targets.length > 0);
    const unlocked = mission.prerequisites.every(key => {
      const previous = states.get(key);
      return previous?.complete && previous.unlocked;
    });
    // 合格は累積。課題の全対象に試験の記録がそろった日を合格日とする。旧クリアは合格にしない。
    let passedOn: number | undefined;
    const passed = exam && mission.targetNos.every(no => {
      const proof = evidence.filter(event => event.target === no && examProof(event)).map(event => jstDay(event.date));
      if (!proof.length) return false;
      passedOn = Math.max(passedOn ?? -Infinity, Math.min(...proof));
      return true;
    });
    states.set(mission.id, { complete: remaining.length === 0, unlocked, remaining, shortened, completedByStage, passed,
      ...(passed && { passedOn }) });
  }
  const recommended = missions.find(mission => {
    const state = states.get(mission.id)!;
    return !mission.optional && state.unlocked && !state.complete;
  });
  const review = [...days].filter(([, day]) => day.due <= today).sort((a, b) => a[1].due - b[1].due).slice(0, 5)
    .flatMap(([no]) => {
      const mission = [...missions].reverse().find(candidate => states.get(candidate.id)?.unlocked &&
        candidate.targetNos.includes(no) && boundary(cards.get(no)!, candidate.boardNos.map(n => cards.get(n)!)) === cards.get(no)!.length);
      return mission ? [{ no, mission }] : [];
    });
  // schedule：期日前も含む全件の復習日程（要確認の判定の接続口）。review は友札画面の候補 5 件で、記録画面には流用しない。
  const schedule: ReadonlyMap<number, Readonly<{ due: number; step: number; latest: number; runId: string }>> = days;
  // due：期限の来た札をすべて（要確認の判定用、§6.2）。review の 5 件とその意味は変えない。
  const due = [...days].filter(([, day]) => day.due <= today).sort((a, b) => a[1].due - b[1].due || a[0] - b[0])
    .map(([no, day]) => ({ no, due: day.due, step: day.step }));
  return { states, confirmed, retained, recommended, review, schedule, due };
}

export function recoveryFor(events: readonly MissionEvent[]) {
  const completed = events.filter(event => !event.interrupted && event.outcome !== 'interrupted');
  const last3 = completed.slice(-3);
  if (last3.filter(event => event.early > 0).length >= 2) return { kind: 'wait' as const };
  const pairs = new Map<string, { target: number; selected: number; count: number }>();
  for (const event of completed.slice(-5)) {
    for (const selected of new Set(event.errors > 0 ? event.picks.filter(no => no !== event.target) : [])) {
      const key = [event.target, selected].sort((a, b) => a - b).join(',');
      const prior = pairs.get(key);
      pairs.set(key, { target: event.target, selected, count: (prior?.count ?? 0) + 1 });
    }
  }
  const pair = [...pairs.values()].find(value => value.count >= 2);
  if (pair) return { kind: 'compare' as const, pair };
  if (last3.filter(event => event.lower).length >= 2) return { kind: 'hint' as const };
  const last10 = completed.slice(-10);
  if (last10.length >= 5 && last10.filter(event =>
    event.outcome === 'taken' && event.early === 0 && event.errors === 0 && !event.lower && !event.revealed).length <= last10.length / 2) {
    return { kind: 'hint' as const };
  }
}
