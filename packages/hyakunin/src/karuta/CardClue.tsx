/** 札の書き出しの上に出す決まり字の吹き出し。札の文字を隠さず、上から続けて読める（2026-12-22 利用者指示）。 */
export function CardClue({ text }: { text: string }) {
  return <small class="karuta-card-clue" data-long={text.length > 4 || undefined} aria-hidden="true">{text}</small>;
}
