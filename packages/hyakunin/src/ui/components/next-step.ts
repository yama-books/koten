import type { EvidenceClass, PoemSupport } from '../../karuta/support-evidence.ts';

/** Presentation only: scores are the existing raw item scores, not integrated T. */
export type MemoryStepFacts = Readonly<{
  text: number;
  author: number;
  textDaily: boolean;
  authorDaily: boolean;
}>;
export type KarutaDayFacts = Readonly<{ globalToday: boolean; errorToday: boolean }>;
export type NextStepInput = Readonly<{
  memory?: MemoryStepFacts;
  support?: PoemSupport;
  karutaDay?: KarutaDayFacts;
}>;
export type NextStepCopy = Readonly<{ heading: string; action: string }>;
const authorAction = '次は「作者」の問題です。';
const textAction = '次は「歌本文」の問題です。';
const textLater = '別の日に「歌本文」の問題で確認します。';
const authorLater = '別の日に「作者」の問題に進みます。';
const karutaLater = '別の日にもう一度この札を取ります。';
const friendNow = '「決まり字を習得する」で、紛らわしい札をヒントなしで取ります。';
const friendLater = '別の日に、「決まり字を習得する」でヒントなし・お手つきなしで取ります。';
const lessHint = 'かるた練習で、決まり字のヒントを減らします。';

const CEILING: Readonly<Partial<Record<EvidenceClass, NextStepCopy>>> = {
  weak: { heading: 'ヒント付き練習の上限達成', action: lessHint },
  assisted: { heading: 'ヒント付き練習の上限達成', action: lessHint },
  select: { heading: '選択式練習の上限達成', action: 'かるた練習で、ヒントなしで取ります。' },
  board: { heading: 'かるたでの識別の上限達成', action: friendNow },
  selfKnown: { heading: '決まり字練習の上限達成', action: '次はかるた練習です。' },
  selfHard: { heading: '決まり字練習の上限達成', action: '次はかるた練習です。' },
};

function availableMemory(memory: MemoryStepFacts | undefined): string | undefined {
  if (!memory) return undefined;
  if (memory.text < 80 && !memory.textDaily) return textAction;
  if (memory.author < 100 && !memory.authorDaily) return authorAction;
  if (memory.text < 100 && !memory.textDaily) return textAction;
  return undefined;
}

function laterMemory(memory: MemoryStepFacts | undefined): string | undefined {
  if (memory?.textDaily) return textLater;
  if (memory?.authorDaily) return authorLater;
  return undefined;
}

function dailyHeading(memory: MemoryStepFacts | undefined, karutaDaily: boolean): string {
  const names = [memory?.textDaily ? '本文' : '', memory?.authorDaily ? '作者' : '', karutaDaily ? 'かるた' : ''].filter(Boolean);
  return names.join('・') + 'の当日上限達成';
}

/**
 * One heading, one action; no storage, point calculation or promotion rules.
 * Undefined memory means not loaded, never an assumed zero.
 * 'memorized' is the current engine's display-only support cutoff, not mastery 100.
 * If a future scoring policy changes that cutoff, the caller's guidance changes;
 * this component does not set the cutoff.
 */
export function nextStepCopy({ memory, support, karutaDay }: NextStepInput): NextStepCopy | null {
  const guidance = support?.guidance;
  const memoryDaily = Boolean(memory?.textDaily || memory?.authorDaily);
  const todayMemory = availableMemory(memory);
  const fullMemory = memory?.text === 100 && memory.author === 100;
  const fullKaruta = support?.K === 100;
  if (fullMemory && fullKaruta) return null;

  // A stronger valid kind can still replace today's weaker evidence. Never call
  // this the whole karuta daily ceiling.
  if (guidance === 'daily' && support?.strongerToday) {
    return { heading: '同じ取り方の当日上限達成', action: friendNow };
  }
  if (guidance === 'daily') {
    return { heading: dailyHeading(memory, true), action: todayMemory ?? karutaLater };
  }
  if (guidance === 'spaced') {
    // The upstream 'spaced' alone does not prove today's +5 was used.
    if (karutaDay?.errorToday) return { heading: 'かるたの別日確認', action: todayMemory ?? friendLater };
    if (karutaDay?.globalToday) return { heading: dailyHeading(memory, true), action: todayMemory ?? friendLater };
    if (karutaDay) return { heading: 'かるたの別日確認', action: friendNow };
    return { heading: 'かるたの別日確認', action: friendLater };
  }
  if (guidance === 'ceiling') {
    return CEILING[support?.ceilingClass ?? 'zero'] ??
      { heading: 'かるた練習の確認', action: friendNow };
  }
  if (fullKaruta || guidance === 'full') {
    if (fullMemory) return null;
    return { heading: 'かるたの上限達成', action: todayMemory ?? laterMemory(memory) ??
      '次は「歌本文」「作者」の問題です。' };
  }
  if (memoryDaily) {
    return { heading: dailyHeading(memory, false), action: todayMemory ??
      (support && guidance === null && !fullKaruta ? '次はかるた練習で確認します。' : laterMemory(memory)!) };
  }
  if (guidance === 'memorized') {
    // No claim of full memorization or K=100. An unresolved high-band scoring
    // proposal must not leak into the presentation rules.
    return { heading: fullMemory ? '本文・作者の習熟度100%' : '本文の習熟が進んでいます',
      action: todayMemory ?? (fullMemory ? '次はかるた練習で確認します。' :
        '次は「歌本文」「作者」の問題で確認します。') };
  }
  if (memory?.text === 100 && memory.author < 100) {
    return { heading: '本文の習熟度100%', action: authorAction };
  }
  return null;
}
