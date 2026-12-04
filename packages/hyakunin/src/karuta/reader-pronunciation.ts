/** Reading-card display follows the existing modern-kana source.
 * In particular, particles は・へ・を retain their written forms.
 * Keep this display boundary separate from comparison units and answer keys.
 * The legacy filename is retained for a minimal integration diff.
 */
export function readerKana(modern: readonly string[]): string[] {
  return [...modern];
}
