export type Result = 'win' | 'lose' | 'draw';
export const RESULT_WORD: Record<Result, string> = { win: '勝', lose: '負', draw: '分' };

/** One match as a round stamp with its word, so the mark needs no key. The row around it carries the spoken result. */
export function ResultStamp({ result }: { result: Result }) {
  return <span class="karuta-stamp" data-result={result} aria-hidden="true">{RESULT_WORD[result]}</span>;
}
