/** Words the simple rule below would cut in two. */
const KEEP = ['決まり字', '取り札', '読み札', '引き分け', 'お手つき', '入れます', '合わせ直す'];
const hiragana = /[ぁ-ゖ]/;
const word = /[一-龠々〆ァ-ヺーA-Za-z0-9０-９★]/;
const closing = /[、。・）」？！]/;
const opening = /[（「]/;

/**
 * Cuts Japanese text where a line may end: after punctuation, before an opening bracket, and where hiragana
 * gives way to kanji, katakana or a number, and after を and が. Safari has no such rule of its own (word-break: auto-phrase).
 */
export function splitPhrases(text: string): string[] {
  const parts: string[] = [];
  let from = 0;
  for (let i = 1; i < text.length; i++) {
    const cur = text[i]!;
    const prev = text[i - 1] === ' ' ? text[i - 2] ?? '' : text[i - 1]!;
    if (cur === ' ' || closing.test(cur)) continue;
    const prefix = /^[おご]$/.test(text.slice(from, i));
    const cut = (closing.test(prev) && !(/[」）]/.test(prev) && hiragana.test(cur))) || (opening.test(cur) && !opening.test(prev)) || (hiragana.test(prev) && word.test(cur) && !prefix)
      || (hiragana.test(prev) && text.startsWith('とき', i)) || prev === 'を' || (prev === 'が' && /[ぁ-ゖ]/.test(cur) && !/[らめりるとっ]/.test(cur));
    if (!cut || KEEP.some((kept) => { const at = text.lastIndexOf(kept, i); return at >= 0 && at < i && i < at + kept.length; })) continue;
    parts.push(text.slice(from, i));
    from = i;
  }
  parts.push(text.slice(from));
  return parts;
}

/** Cuts a name after の, or else once, at the change of script nearest its middle. */
export function splitName(name: string): string[] {
  const parts = name.split(/(?<=の)(?=.)/u);
  if (parts.length > 1) return parts;
  const letters = Array.from(name);
  let best = 0;
  for (let i = 2; i < letters.length - 1; i++) {
    if (hiragana.test(letters[i - 1]!) !== hiragana.test(letters[i]!) && Math.abs(i - letters.length / 2) < Math.abs(best - letters.length / 2)) best = i;
  }
  return best ? [letters.slice(0, best).join(''), letters.slice(best).join('')] : [name];
}
