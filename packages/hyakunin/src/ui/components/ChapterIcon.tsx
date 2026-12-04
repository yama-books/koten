// Approved chapter pictograms. The numeral is a visual fallback, not a new curriculum ID.
const images = [
  new URL('./chapter-icons/01-first-seven.webp', import.meta.url).href,
  new URL('./chapter-icons/02-two.webp', import.meta.url).href,
  new URL('./chapter-icons/03-three.webp', import.meta.url).href,
  new URL('./chapter-icons/04-ooyama.webp', import.meta.url).href,
  new URL('./chapter-icons/05-similar.webp', import.meta.url).href,
  new URL('./chapter-icons/06-expanding.webp', import.meta.url).href,
  new URL('./chapter-icons/07-final.webp', import.meta.url).href,
] as const;

export function ChapterIcon({ chapter }: { chapter: number }) {
  const src = images[chapter - 1];
  return src ? <img class="chapter-icon" src={src} width={192} height={192} alt="" aria-hidden="true" draggable={false} decoding="async" />
    : <span class="chapter-icon chapter-icon-fallback" aria-hidden="true">{chapter}</span>;
}
