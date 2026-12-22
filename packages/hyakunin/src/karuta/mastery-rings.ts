/**
 * 習得の輪（2026-12-04 利用者指示）。
 * 1重目「習得」：ヒントなしで取れた札（missionProgress の confirmed）の数。
 * 100首そろうと2重目「修練」：10回取った札の数。それも100首そろうと3重目「熟達」：30回取った札の数。
 * 取った回数は、かるた練習と対戦で取った回数と、決まり字の習得で取った回数（中断を除く）の合計。採点には使わない。
 */
export type MasteryRing = { kind: '習得' | '修練' | '熟達'; count: number };

export function takeCounts(
  practice: readonly { poemId: string; outcome: string }[],
  events: readonly { target: number; outcome: string; interrupted: boolean }[],
): Map<number, number> {
  const counts = new Map<number, number>();
  const add = (no: number) => { if (Number.isInteger(no) && no >= 1 && no <= 100) counts.set(no, (counts.get(no) ?? 0) + 1); };
  for (const row of practice) if (row.outcome === 'taken') add(Number(row.poemId.slice(1)));
  for (const row of events) if (row.outcome === 'taken' && !row.interrupted) add(row.target);
  return counts;
}

export function masteryRings(mastered: number, counts: ReadonlyMap<number, number>): MasteryRing[] {
  const atLeast = (times: number) => [...counts.values()].filter(count => count >= times).length;
  const rings: MasteryRing[] = [{ kind: '習得', count: Math.min(100, mastered) }];
  if (rings[0].count < 100) return rings;
  rings.push({ kind: '修練', count: Math.min(100, atLeast(10)) });
  if (rings[1].count < 100) return rings;
  rings.push({ kind: '熟達', count: Math.min(100, atLeast(30)) });
  return rings;
}
