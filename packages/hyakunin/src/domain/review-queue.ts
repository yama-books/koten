import type { Event } from '@koten/shared/domain/event';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import { computeMastery } from '@koten/shared/domain/mastery/compute';
import { poemMastery } from '@koten/shared/domain/mastery/poem';
import { isViewOnly } from '@koten/shared/domain/mastery/rules.v1';
import { REVIEW_INTERVAL_DAYS } from '@koten/shared/domain/recommend/rules.v1';
import type { PublishedQuestion } from '../data/question-schema.ts';
import type { PracticeRecord } from '../karuta/records.ts';
import type { CardsByNumber, MissionEvent } from '../karuta/tomofuda-model.ts';
import type { TakeStage } from '../karuta/learning-policy.ts';
import type { KarutaReviewAdapter } from './review-queue-karuta.ts';

/**
 * 要確認の統合判定（APP-007、review-queue-ruling-2026-11-29 §8.1）。純粋関数。時計・保存・乱数を読まない。
 * 習熟度・K・ポイント・取れた札・日程は読むだけで、書き換えない。
 */
export const REVIEW_RULES_VERSION = 1;

export type ReviewMethod = 'recite' | 'karuta';
export type ReviewFacet = 'upper' | 'lower' | 'text' | 'author' | 'take' | 'pair';
export type ReviewReasonKind = 'due' | 'miss' | 'unknown' | 'confusion';
export type ReviewProgress = 'none' | 'assisted-later' | 'corrected-same-day';
export type ReviewBand = 'due-and-miss' | 'due' | 'miss';
export type ReviewFilter = 'all' | 'recite' | 'karuta';
export type ReviewSourceStatus = 'ok' | 'empty' | 'failed' | 'unavailable';

export const REVIEW_BAND_ORDER: readonly ReviewBand[] = ['due-and-miss', 'due', 'miss'];
const FACET_ORDER: readonly ReviewFacet[] = ['upper', 'lower', 'text', 'author', 'take', 'pair'];
const PROGRESS_ORDER: readonly ReviewProgress[] = ['none', 'assisted-later', 'corrected-same-day'];

export type ReviewReason = Readonly<{
  id: string;
  method: ReviewMethod;
  facet: ReviewFacet;
  kind: ReviewReasonKind;
  partner?: number;
  lastMissOn?: string;
  dueOn?: string;
  overdueDays?: number;
  progress: ReviewProgress;
  evidenceIds: readonly string[];
  /** かるたの誤りが選ぶ段階（match・reverse・find）だけのとき。文言を「選びまちがえ」にする。 */
  selection?: true;
}>;

export type ReviewItem = Readonly<{ poemId: string; cardNo: number; methods: readonly ReviewMethod[]; band: ReviewBand; reasons: readonly ReviewReason[] }>;

type Source<T> = Readonly<{ status: 'ok' | 'empty'; records: readonly T[] }> | Readonly<{ status: 'failed' | 'unavailable' }>;

export type ReviewQueueInput = Readonly<{
  recite: Source<Event>;
  practice: Source<PracticeRecord>;
  mission: Source<MissionEvent>;
  questions: readonly PublishedQuestion[];
  poemIds: readonly string[];
  cards: CardsByNumber;
  todayLocal: string;
  todayJst: number;
  /** かるたの判定部品（`review-queue-karuta.ts`）。かるたの器を渡すときは必須。公開版で読み込まないよう注入する。 */
  karuta?: KarutaReviewAdapter;
}>;

export type ReviewList = Readonly<{
  rulesVersion: typeof REVIEW_RULES_VERSION;
  lists: Readonly<Record<ReviewFilter, readonly ReviewItem[]>>;
  counts: Readonly<Record<ReviewFilter, number>>;
  sources: Readonly<{ recite: ReviewSourceStatus; practice: ReviewSourceStatus; mission: ReviewSourceStatus }>;
  emptyState: Readonly<Record<ReviewFilter, 'incomplete' | 'no-history' | 'none' | null>>;
  legacy: Readonly<{ unclassifiedViews: number }>;
}>;

const records = <T>(source: Source<T>): readonly T[] => ('records' in source ? source.records : []);
const localDay = (date: string) => Math.floor(Date.parse(date + 'T00:00:00Z') / 86_400_000);
const dayString = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
const poemIdOf = (no: number) => 'p' + String(no).padStart(3, '0');

/** 1 つの観測。day は暗唱なら端末の日付、かるたなら日本時間の暦日。at は同じ日の前後（かるたのみ）。 */
type Observation = { id: string; day: number; at?: string; facet: ReviewFacet; kind: 'miss' | 'unknown' | 'confusion'; partner?: number; selection: boolean };
type Correct = { day: number; at?: string; facet: ReviewFacet; unaided: boolean; reach?: number };
type Draft = { method: ReviewMethod; facet: ReviewFacet; kind: ReviewReasonKind; partner?: number; observations: Observation[]; dueDay?: number; dueAssisted?: boolean };

/** 解除に使える正答の学習内容。本文（部位不明）は上・下・本文のどれでも解ける。 */
function clears(reason: ReviewFacet, correct: ReviewFacet): boolean {
  if (reason === 'text') return correct === 'upper' || correct === 'lower' || correct === 'text';
  if (reason === 'pair') return correct === 'take';
  return reason === correct;
}

export function buildReviewList(input: ReviewQueueInput): ReviewList {
  const known = new Set(input.poemIds);
  const blanks = new Map(input.questions.map(question => [question.questionId, question.blankedKu]));
  const drafts = new Map<string, Map<string, Draft>>();
  const corrects = new Map<string, { recite: Correct[]; karuta: Correct[] }>();
  const correctOf = (poemId: string) => {
    let entry = corrects.get(poemId);
    if (!entry) corrects.set(poemId, entry = { recite: [], karuta: [] });
    return entry;
  };
  const add = (poemId: string, method: ReviewMethod, observation: Observation) => {
    if (!known.has(poemId)) return;
    const key = `${method}:${observation.facet}:${observation.kind}${observation.partner ? ':' + observation.partner : ''}`;
    let byPoem = drafts.get(poemId);
    if (!byPoem) drafts.set(poemId, byPoem = new Map());
    let draft = byPoem.get(key);
    if (!draft) byPoem.set(key, draft = { method, facet: observation.facet, kind: observation.kind, ...(observation.partner && { partner: observation.partner }), observations: [] });
    draft.observations.push(observation);
  };
  const addDue = (poemId: string, method: ReviewMethod, facet: ReviewFacet, dueDay: number, assisted = false) => {
    if (!known.has(poemId)) return;
    let byPoem = drafts.get(poemId);
    if (!byPoem) drafts.set(poemId, byPoem = new Map());
    byPoem.set(`${method}:${facet}:due`, { method, facet, kind: 'due', observations: [], dueDay, dueAssisted: assisted });
  };

  // ---- 暗唱
  let unclassifiedViews = 0;
  const reciteFacet = (event: Event): ReviewFacet => {
    if (event.itemKey === `${event.poemId}:author`) return 'author';
    const ku = event.questionId === undefined ? undefined : blanks.get(event.questionId);
    if (!ku || ku.length === 0) return 'text';
    if (ku.every(n => n >= 1 && n <= 3)) return 'upper';
    if (ku.every(n => n >= 4 && n <= 5)) return 'lower';
    return 'text';
  };
  const reciteEvents = records(input.recite).filter(event => known.has(event.poemId) &&
    (event.itemKey === `${event.poemId}:text` || event.itemKey === `${event.poemId}:author`));
  for (const event of reciteEvents) {
    const day = localDay(event.localDate);
    if (event.method === 'view') {
      if (event.questionId === undefined) { unclassifiedViews++; continue; }
      add(event.poemId, 'recite', { id: event.eventId, day, facet: reciteFacet(event), kind: 'unknown', selection: false });
      continue;
    }
    if (event.kind !== 'answer') continue;
    if (event.outcome === 'incorrect' || event.outcome === 'skipped') {
      add(event.poemId, 'recite', { id: event.eventId, day, facet: reciteFacet(event), kind: 'miss', selection: false });
    } else if (event.outcome === 'correct') {
      correctOf(event.poemId).recite.push({ day, facet: reciteFacet(event), unaided: !event.hintUsed && event.effectiveMethod === event.method });
    }
  }
  // 暗唱の期限：暗記の M・A から求めた首の値が青・緑の歌（統合値 T は使わない）。
  const scores = computeMastery(reciteEvents).scores;
  const todayLocal = localDay(input.todayLocal);
  for (const poemId of input.poemIds) {
    const own = reciteEvents.filter(event => event.poemId === poemId);
    if (!own.length) continue;
    const color = masteryDisplay(poemMastery(poemId, own, scores).score).color;
    if (color !== 'blue' && color !== 'green') continue;
    const last = own.filter(event => !isViewOnly(event.method)).reduce<number | undefined>((latest, event) => {
      const day = localDay(event.localDate);
      return latest === undefined || day > latest ? day : latest;
    }, undefined);
    if (last === undefined) continue;
    const due = last + REVIEW_INTERVAL_DAYS[color];
    if (due <= todayLocal) addDue(poemId, 'recite', 'text', due);
  }

  const k = input.karuta;
  if (!k && (records(input.practice).length || records(input.mission).length)) throw new Error('Karuta review adapter is required.');
  // ---- 通常かるた
  for (const record of k ? records(input.practice) : []) {
    const day = k!.jstDay(record.date);
    if (record.mistakes > 0) {
      add(record.poemId, 'karuta', { id: record.id, day, at: record.date, facet: 'take', kind: 'miss', selection: false });
      continue;
    }
    if (record.outcome === 'timeout' || record.outcome === 'skipped' || record.outcome === 'revealed') {
      add(record.poemId, 'karuta', { id: record.id, day, at: record.date, facet: 'take', kind: 'unknown', selection: false });
      continue;
    }
    if (record.outcome !== 'taken') continue;
    const evidence = k!.classifyPractice(record);
    if (evidence.cls === 'zero') continue;
    const study = record.studySupport;
    const clean = !study || (study.views.length === 0 && !study.extraUpper && study.extensions === 0 &&
      (study.standardMs === null || study.elapsedMs <= study.standardMs + 250));
    const afterLower = record.usedHint === true || record.acquiredAt === 'lower' || record.acquiredAt === 'complete';
    const unaided = (evidence.cls === 'global' || evidence.cls === 'board') && clean && !afterLower;
    correctOf(record.poemId).karuta.push({ day, at: record.date, facet: 'take', unaided, reach: record.fieldLength ?? undefined });
  }

  // ---- ミッション
  const missionRows = k ? records(input.mission) : [];
  const takeStages = new Set(['both', 'poem', 'none', 'wait', 'shortcut', 'review']);
  const selectStages = new Set(['match', 'reverse', 'find']);
  for (const event of missionRows) {
    const poemId = poemIdOf(event.target);
    const day = k!.jstDay(event.date);
    const take = takeStages.has(event.stage), select = selectStages.has(event.stage);
    if (!take && !select) continue;
    if (event.interrupted || event.outcome === 'interrupted') continue;
    if (event.errors > 0 || event.outcome === 'wrong') {
      const target = input.cards.get(event.target);
      const partners = [...new Set(event.picks.filter(no => no !== event.target))].filter(no => {
        const other = input.cards.get(no);
        return target && other && target.reading[0] === other.reading[0];
      });
      if (partners.length) {
        for (const partner of partners) add(poemId, 'karuta', { id: event.id, day, at: event.date, facet: 'pair', kind: 'confusion', partner, selection: select });
      } else {
        add(poemId, 'karuta', { id: event.id, day, at: event.date, facet: 'take', kind: 'miss', selection: select });
      }
      continue;
    }
    if (!take) continue;
    if (event.outcome === 'skipped') {
      add(poemId, 'karuta', { id: event.id, day, at: event.date, facet: 'take', kind: 'unknown', selection: false });
      continue;
    }
    if (event.outcome !== 'taken') continue;
    const scored = k!.assessment(event, input.cards);
    if (!scored.physical) continue;
    let unaided: boolean;
    if (event.role !== undefined && event.studySupport) {
      const mission = k!.missionById.get(event.missionId);
      const target = input.cards.get(event.target);
      unaided = k!.evaluateLearningTrial({ role: event.role, stage: event.stage as TakeStage, physicalValid: true,
        contrast: target !== undefined && event.boundary === target.length, targetPoemId: poemId, afterIntro: false,
        study: event.studySupport, examMission: mission !== undefined && k!.isExamMission(mission) }).independentProof;
    } else {
      const independentStage = event.stage === 'none' || event.stage === 'wait' || event.stage === 'shortcut' || event.stage === 'review';
      unaided = independentStage && scored.valid && (event.stage !== 'shortcut' || scored.contrast);
    }
    correctOf(poemId).karuta.push({ day, at: event.date, facet: 'take', unaided, reach: event.boundary });
  }
  // かるたの期限：Q15 後の日程を全件（5 件で切らない）。
  if (k && (input.mission.status === 'ok' || input.mission.status === 'empty')) {
    const progress = k!.missionProgress(missionRows, input.cards, input.todayJst);
    for (const [no, schedule] of progress.schedule) {
      if (schedule.due > input.todayJst) continue;
      // 期限の後に、独立でない対比しかしていない（Q15 で日程が動かない）札は「ヒントありで正解」。
      const assisted = missionRows.some(event => event.target === no && event.role !== undefined && k!.jstDay(event.date) >= schedule.due &&
        k!.assessment(event, input.cards).contrast && !k!.studyConditions(event.studySupport).independent);
      addDue(poemIdOf(no), 'karuta', 'take', schedule.due, assisted);
    }
  }

  // ---- 理由の確定（解除・進み具合）
  const today = (method: ReviewMethod) => (method === 'recite' ? todayLocal : input.todayJst);
  const items: { poemId: string; cardNo: number; reasons: ReviewReason[] }[] = [];
  for (const [poemId, byPoem] of drafts) {
    const reasons: ReviewReason[] = [];
    for (const draft of byPoem.values()) {
      const id = `${draft.method}:${draft.facet}:${draft.kind}${draft.partner ? ':' + draft.partner : ''}`;
      if (draft.kind === 'due') {
        reasons.push({ id, method: draft.method, facet: draft.facet, kind: 'due', dueOn: dayString(draft.dueDay!),
          overdueDays: today(draft.method) - draft.dueDay! + 1, progress: draft.dueAssisted ? 'assisted-later' : 'none', evidenceIds: [] });
        continue;
      }
      const ordered = [...draft.observations].sort((a, b) => b.day - a.day || (b.at ?? '').localeCompare(a.at ?? '') || b.id.localeCompare(a.id));
      const last = ordered[0]!;
      const pool = correctOf(poemId)[draft.method].filter(correct => clears(draft.facet, correct.facet));
      // 混同の解除は、相手との共通の音数 + 1 以上まで聞き分けた盤面での無補助の正答に限る。
      const confusionReach = (correct: Correct) => draft.kind !== 'confusion' || (correct.reach !== undefined && correct.reach >= sharedSounds(input.cards, poemId, draft.partner!) + 1);
      const later = pool.filter(correct => correct.day > last.day);
      if (later.some(correct => correct.unaided && confusionReach(correct))) continue;
      const sameDay = pool.some(correct => correct.unaided && confusionReach(correct) && correct.day === last.day &&
        (draft.method === 'recite' || (correct.at ?? '') > (last.at ?? '')));
      const progress: ReviewProgress = later.length ? 'assisted-later' : sameDay ? 'corrected-same-day' : 'none';
      const selection = draft.method === 'karuta' && draft.kind === 'miss' && draft.observations.every(observation => observation.selection);
      reasons.push({ id, method: draft.method, facet: draft.facet, kind: draft.kind, ...(draft.partner && { partner: draft.partner }),
        lastMissOn: dayString(last.day), progress, evidenceIds: ordered.slice(0, 3).map(observation => observation.id), ...(selection && { selection: true as const }) });
    }
    if (!reasons.length) continue;
    reasons.sort((a, b) => Number(a.kind !== 'due') - Number(b.kind !== 'due') || FACET_ORDER.indexOf(a.facet) - FACET_ORDER.indexOf(b.facet) ||
      ['due', 'miss', 'unknown', 'confusion'].indexOf(a.kind) - ['due', 'miss', 'unknown', 'confusion'].indexOf(b.kind) || (a.partner ?? 0) - (b.partner ?? 0));
    items.push({ poemId, cardNo: Number(poemId.replace(/^\D+/, '')), reasons });
  }

  const listFor = (filter: ReviewFilter): ReviewItem[] => items.flatMap(item => {
    const reasons = item.reasons.filter(reason => filter === 'all' || reason.method === filter);
    if (!reasons.length) return [];
    const due = reasons.filter(reason => reason.kind === 'due'), misses = reasons.filter(reason => reason.kind !== 'due');
    const band: ReviewBand = due.length && misses.length ? 'due-and-miss' : due.length ? 'due' : 'miss';
    const methods = (['recite', 'karuta'] as const).filter(method => reasons.some(reason => reason.method === method));
    return [{ poemId: item.poemId, cardNo: item.cardNo, methods, band, reasons }];
  }).sort((a, b) => compareItems(a, b));

  const lists = { all: listFor('all'), recite: listFor('recite'), karuta: listFor('karuta') };
  const sources = { recite: statusOf(input.recite), practice: statusOf(input.practice), mission: statusOf(input.mission) };
  const relevant = (filter: ReviewFilter) => filter === 'all' ? [sources.recite, sources.practice, sources.mission]
    : filter === 'recite' ? [sources.recite] : [sources.practice, sources.mission];
  const emptyState = Object.fromEntries((['all', 'recite', 'karuta'] as const).map(filter => {
    const statuses = relevant(filter);
    const state = lists[filter].length > 0 ? null : statuses.includes('failed') ? 'incomplete'
      : statuses.every(status => status === 'empty' || status === 'unavailable') ? 'no-history' : 'none';
    return [filter, state];
  })) as Record<ReviewFilter, 'incomplete' | 'no-history' | 'none' | null>;
  return { rulesVersion: REVIEW_RULES_VERSION, lists, counts: { all: lists.all.length, recite: lists.recite.length, karuta: lists.karuta.length },
    sources, emptyState, legacy: { unclassifiedViews } };
}

function statusOf(source: Source<unknown>): ReviewSourceStatus {
  return source.status;
}

/** 対象と相手の札の先頭から共通する音の数。 */
function sharedSounds(cards: CardsByNumber, poemId: string, partner: number): number {
  const a = cards.get(Number(poemId.replace(/^\D+/, '')))?.reading ?? [], b = cards.get(partner)?.reading ?? [];
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

function compareItems(a: ReviewItem, b: ReviewItem): number {
  const band = REVIEW_BAND_ORDER.indexOf(a.band) - REVIEW_BAND_ORDER.indexOf(b.band);
  if (band) return band;
  const progress = (item: ReviewItem, kinds: (reason: ReviewReason) => boolean) =>
    Math.min(...item.reasons.filter(kinds).map(reason => PROGRESS_ORDER.indexOf(reason.progress)));
  const overdue = (item: ReviewItem) => Math.max(...item.reasons.filter(reason => reason.kind === 'due').map(reason => reason.overdueDays ?? 0));
  const lastMiss = (item: ReviewItem) => item.reasons.filter(reason => reason.kind !== 'due').map(reason => reason.lastMissOn ?? '').sort().at(-1) ?? '';
  if (a.band === 'due-and-miss') return overdue(b) - overdue(a) || a.cardNo - b.cardNo;
  if (a.band === 'due') {
    return progress(a, reason => reason.kind === 'due') - progress(b, reason => reason.kind === 'due') || overdue(b) - overdue(a) || a.cardNo - b.cardNo;
  }
  return progress(a, reason => reason.kind !== 'due') - progress(b, reason => reason.kind !== 'due') ||
    lastMiss(b).localeCompare(lastMiss(a)) || a.cardNo - b.cardNo;
}

// ---- 表示側への受け渡し（§8.2・§8.3。文言は文言監査の対象）
const FACET_LABEL: Readonly<Record<ReviewFacet, string>> = { upper: '上の句', lower: '下の句', text: '本文', author: '作者', take: '', pair: '' };

export function reviewReasonLabel(reason: ReviewReason): string {
  if (reason.kind === 'due') return '再確認の時期';
  if (reason.kind === 'confusion') return `${reason.partner}番と混同`;
  if (reason.method === 'karuta') return reason.kind === 'miss' ? (reason.selection ? '選びまちがえ' : 'お手つき') : '取れなかった';
  return `${reason.kind === 'miss' ? '前回まちがえた' : 'わからなかった'}（${FACET_LABEL[reason.facet]}）`;
}

export function toRecordReviewRows(list: ReviewList, filter: ReviewFilter, poems: ReadonlyMap<string, Readonly<{ ku: readonly string[] }>>) {
  return list.lists[filter].map(item => ({
    poem: { poemId: item.poemId, cardNo: item.cardNo, title: poems.get(item.poemId)?.ku[0] ?? `${item.cardNo}番` },
    reasons: item.reasons.map(reason => ({ id: reason.id, method: reason.method === 'recite' ? '暗唱' as const : 'かるた' as const,
      label: reviewReasonLabel(reason),
      ...(reason.progress !== 'none' && { note: reason.progress === 'assisted-later' ? 'ヒントありで正解' : '同じ日に正解あり' }) })),
  }));
}

export function reviewCoverageNotice(list: ReviewList, filter: ReviewFilter): string | null {
  const failed = [
    filter !== 'karuta' && list.sources.recite === 'failed' && '暗唱の記録',
    filter !== 'recite' && list.sources.practice === 'failed' && 'かるたの記録',
    filter !== 'recite' && list.sources.mission === 'failed' && '決まり字の習得の記録',
  ].filter(Boolean);
  return failed.length ? `${failed.join('・')}を読めなかったため、その分は入っていません。` : null;
}
