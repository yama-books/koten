// Decorative, approved woodblock-style menu artwork. Labels remain real UI text.
const sources = {
  poem: new URL('./menu-icons/poem.webp', import.meta.url).href,
  author: new URL('./menu-icons/author.webp', import.meta.url).href,
  blank: new URL('./menu-icons/blank.webp', import.meta.url).href,
  exam: new URL('./menu-icons/exam.webp', import.meta.url).href,
  kimariji: new URL('./menu-icons/kimariji.webp', import.meta.url).href,
  two: new URL('./menu-icons/two.webp', import.meta.url).href,
  three: new URL('./menu-icons/three.webp', import.meta.url).href,
  karuta: new URL('./menu-icons/karuta.webp', import.meta.url).href,
  battle: new URL('./menu-icons/battle.webp', import.meta.url).href,
} as const;

export type MenuIconName = keyof typeof sources;

export function MenuIcon({ name }: { name: MenuIconName }) {
  return <img class="menu-icon" src={sources[name]} width={192} height={192} alt="" aria-hidden="true" draggable={false} decoding="async" />;
}
