/**
 * Candidate policy: APP-007 learning / independent check / exam.
 * Not connected to persistence, missionProgress, promotion or support-evidence.
 * Inputs must be validated against the existing mission/board and record schema.
 * A caller must never infer absence of assistance from missing legacy metadata.
 */
export const LEARNING_POLICY_VERSION = 1;
export type TrialRole = 'practice' | 'check' | 'exam';
export type TakeStage = 'both' | 'poem' | 'none' | 'wait' | 'shortcut' | 'review';
export type MissionShape = Readonly<{
  id: string; chapter: number; template: string; optional: boolean;
  targetNos: readonly number[];
}>;
export type LearningTask = Readonly<{ stage: string; targets: readonly number[]; board: readonly number[] }>;
export type StudyFacts = Readonly<{
  standardMs: number | null; elapsedMs: number; extensions: number; extraUpper: boolean;
  views: readonly Readonly<{ poemId: string; mode: 'full' | 'lower'; count: number }>[];
  eligible: boolean;
}>;
export type ProofClass = 'global' | 'board' | 'select' | 'assisted' | 'weak' | 'zero';
const ladder: readonly ProofClass[] = ['global', 'board', 'select', 'assisted', 'weak', 'zero'];
const points: Readonly<Record<ProofClass, number>> = { global: 12, board: 10, select: 8, assisted: 6, weak: 4, zero: 3 };

export function isFirstLesson(mission: MissionShape): boolean {
  return !mission.optional && mission.id === 'v02-c1-start' && mission.template === 'first';
}
/** No added missions. Only existing first chapter summary and final chapter. */
export function isExamMission(mission: MissionShape): boolean {
  return !mission.optional && mission.template === 'final' &&
    (mission.id === 'v02-c1-final' || mission.chapter === 7);
}
/** Short first lesson: one guided take per target. Other tasks stay unchanged.
 * Never use this to reinterpret a legacy record stream or grant album proof.
 */
export function learningTasks<T extends LearningTask>(mission: MissionShape, currentTasks: readonly T[]): readonly T[] {
  return isFirstLesson(mission) ? currentTasks.filter(task => task.stage === 'both') : currentTasks;
}
export function studyControls(role: TrialRole) {
  return { review: role === 'exam' ? 'off' : 'full', canExtend: role !== 'exam' } as const;
}
export function studyConditions(study: StudyFacts | undefined) {
  if (!study) return { noReview: null, noExtension: null, withinBudget: null, independent: false } as const;
  const noReview = study.views.length === 0 && !study.extraUpper;
  const noExtension = study.extensions === 0;
  const withinBudget = study.standardMs !== null && study.elapsedMs <= study.standardMs + 250;
  return { noReview, noExtension, withinBudget,
    independent: noReview && noExtension && withinBudget && study.eligible };
}
export type TrialInput = Readonly<{
  role: TrialRole;
  stage: TakeStage;
  /** Existing physical proof: correct target, boundary reached, no early/wrong,
   * lower/reveal/interruption absent; DOES NOT include study eligibility. */
  physicalValid: boolean;
  /** Existing full-catalogue contrast condition. */
  contrast: boolean;
  targetPoemId: string;
  afterIntro: boolean;
  study?: StudyFacts;
  /** True only when the mission is designated as an exam by the current policy. */
  examMission: boolean;
}>;
/** Independent proof and learning credit are intentionally separate.
 * Only for NEW trials carrying an explicit role and validated support metadata.
 * A null result for evidence means the existing failed-take policy is used.
 */
export function evaluateLearningTrial(input: TrialInput) {
  const conditions = studyConditions(input.study);
  const guided = input.stage === 'both' || input.stage === 'poem';
  const check = !guided && input.role === 'check' &&
    !(input.examMission && (input.stage === 'none' || input.stage === 'shortcut'));
  const exam = input.role === 'exam' && input.examMission && input.stage === 'none';
  const supported = input.study !== undefined;
  const independentProof = supported && input.physicalValid && conditions.independent &&
    (check || exam) && (input.stage !== 'shortcut' || input.contrast);
  const practiceProof = supported && input.physicalValid && input.role === 'practice' && guided;
  const examPassed = exam && independentProof;
  const shortcutProof = independentProof && input.stage === 'shortcut';
  const reviewProof = independentProof && input.stage === 'review';
  const completeStage = practiceProof || (independentProof && !shortcutProof && !reviewProof);
  // Full-catalogue proof in the final chapter is already enforced by curriculum.
  // 取れた札は「無補助で取れた」こと。試験とは別なので、試験課題の none でも check の独立記録は入れる（採点裁定 §3.4）。
  const albumProof = supported && input.physicalValid && conditions.independent && !guided &&
    (input.role === 'check' || exam) && (input.stage === 'none' || (input.stage === 'shortcut' && input.contrast));
  let evidence: { cls: ProofClass; basePoints: number } | null = null;
  if (supported && input.physicalValid) {
    // Known correct supported performance is not treated as a wrong answer.
    // Reuse existing class ladder, target-specific view downgrade and intro rule.
    const base: ProofClass = input.stage === 'both' ? 'weak' : input.stage === 'poem' ? 'assisted' :
      input.contrast ? 'global' : 'board';
    const views = input.study!.views.filter(view => view.poemId === input.targetPoemId);
    const fullView = views.some(view => view.mode === 'full');
    const lowerView = views.some(view => view.mode === 'lower');
    // Guided stages already have a low evidence ceiling. Do not double-penalize
    // the first guided success for looking at information already on screen.
    const viewSteps = input.stage === 'both' ? 0 : input.stage === 'poem' ? Number(fullView) : fullView ? 2 : Number(lowerView);
    const downgrade = viewSteps + (!guided && input.afterIntro ? 1 : 0);
    const cls = ladder[Math.min(ladder.length - 1, ladder.indexOf(base) + downgrade)]!;
    evidence = { cls, basePoints: points[cls] };
  }
  return { conditions, practiceProof, independentProof, completeStage, examPassed, albumProof, shortcutProof, reviewProof, evidence };
}
/** Read-only readiness. An exam reuses the existing none targets; no extra set.
 * All previously credited legacy targets must be supplied by the migration
 * adapter. Never use this function to revoke an earlier cleared mission.
 */
export function examReadiness(mission: MissionShape, input: Readonly<{
  unlocked: boolean; legacyComplete: boolean; remaining: readonly LearningTask[];
}>) {
  if (!isExamMission(mission) || !input.unlocked || input.legacyComplete) return null;
  if (input.remaining.some(task => task.stage !== 'none')) return null;
  const targets = [...new Set(input.remaining.flatMap(task => task.targets))];
  if (!targets.length || targets.some(no => !mission.targetNos.includes(no))) return null;
  return { targets, count: targets.length };
}
