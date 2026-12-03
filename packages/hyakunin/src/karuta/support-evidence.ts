import type { PracticeRecord, RecallRecord } from './records.ts';
import { assessment, jstDay, missionById, type CardsByNumber, type MissionEvent } from './tomofuda-model.ts';
import { evaluateLearningTrial, isExamMission, type TakeStage } from './learning-policy.ts';
import type { Level } from './engine.ts';

/**
 * かるた系の記録から補助習熟度 K と累計ポイントを導く（APP-007 習熟度相互加点の裁定・2026-11-29）。
 *
 * - **保存しない。** 毎回、記録から導出する。規則を変えたら版を上げる。
 * - 暗記の M・A とその計算には触れない。K は表示の統合（`integrate.ts`）にだけ使う。
 * - 裁定文書 §5〜§7・§12 の数値をそのまま写す。係数を変えるときは裁定文書を先に直す。
 */
export const SUPPORT_RULES_VERSION = 1;

/** 証拠の段。強い順。`zero` は加点しない（ポイントは付くことがある）。 */
export type EvidenceClass = 'global' | 'board' | 'select' | 'assisted' | 'weak' | 'selfKnown' | 'selfHard' | 'zero';
export type EvidenceSource = 'practice' | 'recall' | 'mission';

export type Evidence = Readonly<{
  source: EvidenceSource;
  id: string;
  poemId: string;
  /** 日本時間の暦日（`jstDay`）。 */
  day: number;
  cls: EvidenceClass;
  /** 誤答日にする証拠（お手つき、友札の選択誤り）。 */
  error: boolean;
  /** ポイントの基礎点（Lv 係数・弱点倍率・反復係数を掛ける前）。 */
  basePoints: number;
  /** Lv 係数。Lv のない記録は 1。 */
  levelFactor: number;
}>;

export const SUPPORT_INCREMENT: Readonly<Record<EvidenceClass, number>> = {
  global: 12, board: 8, select: 6, assisted: 4, weak: 2, selfKnown: 3, selfHard: 1, zero: 0,
};
export const SUPPORT_CAP: Readonly<Record<EvidenceClass, number>> = {
  global: 85, board: 70, select: 50, assisted: 35, weak: 20, selfKnown: 30, selfHard: 20, zero: 0,
};
/** 同じ日・同じ首の証拠に掛ける重み（強い順）。4 件目からは K に数えない。 */
export const DAY_WEIGHTS = [1, 0.5, 0.25] as const;
export const ERROR_PENALTY = 4;
/** 85→100 は別の日の全首基準でだけ +5（1 日 1 回）。 */
export const SPACED_GATE = 85;
export const SPACED_INCREMENT = 5;
/** 同じ日の 4 件目以降のポイントに掛ける係数。 */
export const SUPPORT_REPEAT_FACTOR = 0.5;

const POINTS: Readonly<Record<'global' | 'board' | 'select' | 'assisted' | 'weak', number>> = {
  global: 12, board: 10, select: 8, assisted: 6, weak: 4,
};
const ATTEMPT_POINTS = 3;
const VIEW_POINTS = 3;
const RECALL_POINTS = { known: 8, hard: 6, again: 3 } as const;
const LEVEL_FACTOR: Readonly<Record<Level, number>> = { 1: 0.7, 2: 0.8, 3: 0.9, 4: 1.0, 5: 1.1, 6: 1.2, 7: 1.3, 8: 1.4, 9: 1.5, 10: 1.6 };

/** 段下げの順。自己評価は段下げの対象にしない。 */
const LADDER = ['global', 'board', 'select', 'assisted', 'weak', 'zero'] as const;
type LadderClass = (typeof LADDER)[number];

function lower(cls: LadderClass, steps: number): LadderClass {
  return LADDER[Math.min(LADDER.length - 1, LADDER.indexOf(cls) + steps)]!;
}
function atMost(cls: LadderClass, ceiling: LadderClass): LadderClass {
  return LADDER.indexOf(cls) >= LADDER.indexOf(ceiling) ? cls : ceiling;
}
function earned(cls: LadderClass): number {
  return cls === 'zero' ? 0 : POINTS[cls];
}

const poemIdOf = (no: number) => 'p' + String(no).padStart(3, '0');

/** 支援の有無を除いた全首の対比（盤面の境界が百首の決まり字長と一致し、物理条件を満たす）。 */
function contrastOf(event: MissionEvent, cards: CardsByNumber): boolean {
  const target = cards.get(event.target);
  return target !== undefined && assessment(event, cards).physical && event.boundary === target.length;
}

/**
 * 通常かるたの 1 枚（§5.2）。
 *
 * 決まり字の判定は `readable`（正答時に読めた文字数。新しい記録だけが持つ）を使い、
 * 持たない旧記録は保存された `shown` を使う（Q6）。旧記録を推測で補わない。
 */
export function classifyPractice(record: PracticeRecord): Evidence {
  const base = { source: 'practice' as const, id: record.id, poemId: record.poemId, day: jstDay(record.date),
    levelFactor: record.level === undefined ? 1 : LEVEL_FACTOR[record.level] };
  const none = (basePoints: number, error = false): Evidence => ({ ...base, cls: 'zero', error, basePoints });
  if (record.outcome !== 'taken' || record.remaining <= 1) return none(0);
  if (record.mistakes > 0) return none(ATTEMPT_POINTS, true);
  const readable = record.readable ?? record.shown;
  if (record.fieldLength === null || readable < record.fieldLength) return none(ATTEMPT_POINTS);

  const afterLower = record.usedHint === true || record.acquiredAt === 'lower' || record.acquiredAt === 'complete';
  let cls: LadderClass = afterLower ? 'weak' : record.fieldLength === record.fixedLength ? 'global' : 'board';

  const view = record.studySupport?.views.filter(item => item.poemId === record.poemId) ?? [];
  const viewSteps = view.some(item => item.mode === 'full') ? 2 : view.some(item => item.mode === 'lower') ? 1 : 0;
  const timingSteps = record.elapsed === null && !afterLower ? 1 : 0;
  cls = lower(cls, viewSteps + timingSteps);

  const { settings } = record;
  if (settings.cardClue === 'always') cls = atMost(cls, 'weak');
  if (settings.readingClue) cls = atMost(cls, 'assisted');
  if (settings.reading === 'instant') cls = atMost(cls, 'board');
  return { ...base, cls, error: false, basePoints: earned(cls) };
}

/** 決まり字練習の自己評価（§5.2）。方向で差を付けない。 */
export function classifyRecall(record: RecallRecord): Evidence {
  const cls: EvidenceClass = record.rating === 'known' ? 'selfKnown' : record.rating === 'hard' ? 'selfHard' : 'zero';
  return { source: 'recall', id: record.id, poemId: record.poemId, day: jstDay(record.date), cls, error: false,
    basePoints: RECALL_POINTS[record.rating], levelFactor: 1 };
}

const INTRO_STAGES: ReadonlySet<MissionEvent['stage']> = new Set(['compare', 'match', 'reverse', 'find', 'both', 'poem']);
const INDEPENDENT_STAGES: ReadonlySet<MissionEvent['stage']> = new Set(['none', 'wait', 'shortcut', 'review']);

/**
 * 友札の記録（§5.2）。同じ `runId` の中で、導入段階の後に来た同じ札の独立段階は 1 段下げる
 * （予習を含みうるため。予習の有無は保存されないので、回の構造から判定する）。
 * 課題・章の達成は加点しない。
 */
export function classifyMissions(events: readonly MissionEvent[], cards: CardsByNumber): Evidence[] {
  const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const introduced = new Set<string>();
  return ordered.map(event => {
    const key = event.runId + '\u0000' + event.target;
    const afterIntro = introduced.has(key);
    if (INTRO_STAGES.has(event.stage)) introduced.add(key);
    return classifyMission(event, cards, afterIntro);
  });
}

function classifyMission(event: MissionEvent, cards: CardsByNumber, afterIntro: boolean): Evidence {
  const base = { source: 'mission' as const, id: event.id, poemId: poemIdOf(event.target), day: jstDay(event.date), levelFactor: 1 };
  const none = (basePoints: number, error = false): Evidence => ({ ...base, cls: 'zero', error, basePoints });
  if (event.interrupted || event.outcome === 'interrupted') return none(0);
  if (event.stage === 'compare' || event.stage === 'flow') return none(event.outcome === 'viewed' ? VIEW_POINTS : 0);
  if (event.stage === 'match' || event.stage === 'reverse' || event.stage === 'find') {
    if (event.errors > 0 || event.outcome === 'wrong') return none(ATTEMPT_POINTS, true);
    return event.outcome === 'correct' ? { ...base, cls: 'select', error: false, basePoints: earned('select') } : none(0);
  }
  // 取る段階（both・poem・none・wait・shortcut・review）。札の取り違えはお手つきと同じく誤答日にする。
  if (event.outcome !== 'taken') return none(0);
  if (event.errors > 0) return none(ATTEMPT_POINTS, true);
  const scored = assessment(event, cards);
  // 役割のある新しい記録（段C、Q11・E1）：支援付きでも物理条件を満たせば数え、札の確認に応じて段を下げる。
  if (event.role !== undefined && event.studySupport) {
    const mission = missionById.get(event.missionId);
    const trial = evaluateLearningTrial({ role: event.role, stage: event.stage as TakeStage, physicalValid: scored.physical,
      contrast: contrastOf(event, cards),
      targetPoemId: poemIdOf(event.target), afterIntro, study: event.studySupport,
      examMission: mission !== undefined && isExamMission(mission) });
    if (trial.evidence) return { ...base, cls: trial.evidence.cls, error: false, basePoints: earned(trial.evidence.cls) };
    return none(event.early > 0 ? ATTEMPT_POINTS : 0);
  }
  if (!scored.valid) return none(event.early > 0 ? ATTEMPT_POINTS : 0);
  let cls: LadderClass = event.stage === 'both' ? 'weak' : event.stage === 'poem' ? 'assisted'
    : scored.contrast ? 'global' : 'board';
  if (INDEPENDENT_STAGES.has(event.stage) && afterIntro) cls = lower(cls, 1);
  return { ...base, cls, error: false, basePoints: earned(cls) };
}

export type SupportGuidance =
  /** 暗記で 80 以上。かるたは習熟度に効かず、ポイントになる。 */
  | 'memorized'
  /** K=100。かるたの分は満点。 */
  | 'full'
  /** K が 85 以上。別の日に、誤答なしで全首基準で取ると +5。 */
  | 'spaced'
  /** いま使っている段の上限にある。より強い取り方が要る。 */
  | 'ceiling'
  /** 同じ取り方の今日の算入を使い切った。別の日にまた伸びる。 */
  | 'daily';

export type PoemSupport = Readonly<{
  /** 補助習熟度（0..100、小数を含む）。 */
  K: number;
  /** 終了画面の案内。伸びる余地がその場にあるときは null。 */
  guidance: SupportGuidance | null;
  /** `ceiling` のとき、K を止めている段。 */
  ceilingClass?: EvidenceClass;
  /** `daily` のとき、より強い取り方なら今日もまだ伸びるか。 */
  strongerToday?: boolean;
}>;

export type SupportComputation = Readonly<{
  byPoem: ReadonlyMap<string, PoemSupport>;
  /** かるた系の累計ポイント。 */
  points: number;
  /** 記録ごとのポイント（鍵は `source:id`）。終了画面の「今回のポイント」は、その回の記録の分を足す。 */
  pointsById: ReadonlyMap<string, number>;
}>;

/** 強い順。同じ段の中では Lv 係数の高い順、続いて記録の種類と id で並べ、取り込み順に依存させない。 */
function strongerFirst(a: Evidence, b: Evidence): number {
  return SUPPORT_INCREMENT[b.cls] - SUPPORT_INCREMENT[a.cls] || b.levelFactor - a.levelFactor ||
    a.source.localeCompare(b.source) || a.id.localeCompare(b.id);
}

function dedupe(evidences: readonly Evidence[]): Evidence[] {
  const seen = new Map<string, Evidence>();
  for (const evidence of evidences) {
    const key = evidence.source + '\u0000' + evidence.id;
    const prior = seen.get(key);
    if (!prior || JSON.stringify(evidence) < JSON.stringify(prior)) seen.set(key, evidence);
  }
  return [...seen.values()];
}

type DayResult = { K: number; gateDay: number | undefined };

/** 1 日分を適用する。`gateDay` は K が初めて 85 に届いた日。 */
function applyDay(start: DayResult, day: number, list: readonly Evidence[]): DayResult {
  let K = start.K;
  const errorDay = list.some(evidence => evidence.error);
  const ranked = list.filter(evidence => !evidence.error && evidence.cls !== 'zero').sort(strongerFirst);
  if (errorDay) K = Math.max(0, K - ERROR_PENALTY);
  const spaced = !errorDay && start.gateDay !== undefined && day > start.gateDay && K >= SPACED_GATE && ranked[0]?.cls === 'global';
  if (spaced) K = Math.min(100, K + SPACED_INCREMENT);
  else ranked.slice(0, DAY_WEIGHTS.length).forEach((evidence, index) => {
    const room = Math.max(0, SUPPORT_CAP[evidence.cls] - K);
    K += Math.min(SUPPORT_INCREMENT[evidence.cls] * DAY_WEIGHTS[index]!, room);
  });
  K = Math.round(K * 100) / 100;
  const gateDay = start.gateDay ?? (K >= SPACED_GATE ? day : undefined);
  return { K, gateDay };
}

const STRENGTH: readonly EvidenceClass[] = ['global', 'board', 'select', 'assisted', 'selfKnown', 'weak', 'selfHard'];

/**
 * 記録を首ごと・日ごとにまとめて K とポイントを求める（§6.3・§7・§12）。
 *
 * `today` は案内（`guidance`）の基準日（日本時間の暦日）。`masteredText` は首ごとの暗記の素点 M。
 * 案内は「同じ取り方をもう 1 件足したら K が伸びるか」を実際に計算し直して決める。
 * そのため、4 件目でもより強い証拠なら伸びる、という性質と食い違わない。
 */
export function computeSupport(input: Readonly<{
  evidences: readonly Evidence[];
  today?: number;
  masteredText?: Readonly<Record<string, number>>;
}>): SupportComputation {
  const byPoemDay = new Map<string, Map<number, Evidence[]>>();
  for (const evidence of dedupe(input.evidences)) {
    // 基準日より後の記録は数えない（友札の `missionProgress` と同じ扱い）。
    if (input.today !== undefined && evidence.day > input.today) continue;
    const days = byPoemDay.get(evidence.poemId) ?? new Map<number, Evidence[]>();
    (days.get(evidence.day) ?? days.set(evidence.day, []).get(evidence.day)!).push(evidence);
    byPoemDay.set(evidence.poemId, days);
  }

  const byPoem = new Map<string, PoemSupport>();
  const pointsById = new Map<string, number>();
  let points = 0;
  for (const [poemId, days] of byPoemDay) {
    let state: DayResult = { K: 0, gateDay: undefined };
    let beforeToday: DayResult | undefined;
    for (const day of [...days.keys()].sort((a, b) => a - b)) {
      const list = days.get(day)!;
      if (day === input.today) beforeToday = state;
      // 弱点倍率はその日の始めの K で固定する（既存の「回の初めで固定」に合わせる）。
      const multiplier = 1 + (100 - state.K) / 100;
      [...list].sort(strongerFirst).forEach((evidence, index) => {
        const earnedPoints = Math.round(evidence.basePoints * evidence.levelFactor * multiplier *
          (index < DAY_WEIGHTS.length ? 1 : SUPPORT_REPEAT_FACTOR));
        pointsById.set(evidence.source + ':' + evidence.id, earnedPoints);
        points += earnedPoints;
      });
      state = applyDay(state, day, list);
    }
    const masteredText = input.masteredText?.[poemId] ?? 0;
    byPoem.set(poemId, { K: state.K, ...guidanceFor(state, days, input.today, masteredText, beforeToday ?? state) });
  }
  return { byPoem, points, pointsById };
}

/** `beforeToday` は基準日の始めの状態（基準日に記録がなければ最後の状態）。 */
function guidanceFor(state: DayResult, days: ReadonlyMap<number, readonly Evidence[]>, today: number | undefined,
  masteredText: number, beforeToday: DayResult): Pick<PoemSupport, 'guidance' | 'ceilingClass' | 'strongerToday'> {
  if (masteredText >= 100) return { guidance: 'memorized' };
  if (state.K >= 100) return { guidance: 'full' };
  if (today === undefined) return { guidance: null };
  const todays = days.get(today) ?? [];
  const used = todays.length > 0 ? todays : [...days.values()].flat();
  const strongest = STRENGTH.find(cls => used.some(evidence => evidence.cls === cls && !evidence.error));
  if (!strongest) return { guidance: null };
  const gainWith = (cls: EvidenceClass) => {
    const extra: Evidence = { source: 'practice', id: '￿', poemId: '', day: today, cls, error: false, basePoints: 0, levelFactor: 0 };
    return applyDay(beforeToday, today, [...todays, extra]).K - state.K;
  };
  if (gainWith(strongest) > 0) return { guidance: null };
  if (state.K >= SPACED_GATE) return { guidance: 'spaced' };
  if (state.K >= SUPPORT_CAP[strongest]) return { guidance: 'ceiling', ceilingClass: strongest };
  const stronger = STRENGTH.slice(0, STRENGTH.indexOf(strongest));
  return { guidance: 'daily', strongerToday: stronger.some(cls => gainWith(cls) > 0) };
}

/** 3 種の記録をまとめて証拠にする。 */
export function supportEvidences(input: Readonly<{
  practice?: readonly PracticeRecord[];
  recall?: readonly RecallRecord[];
  missions?: readonly MissionEvent[];
  cards?: CardsByNumber;
}>): Evidence[] {
  return [
    ...(input.practice ?? []).map(classifyPractice),
    ...(input.recall ?? []).map(classifyRecall),
    ...(input.cards ? classifyMissions(input.missions ?? [], input.cards) : []),
  ];
}
