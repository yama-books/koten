import tags from './cpu/tags.json' with { type: 'json' };

// The poems a battle draws from. Themes are the rough groups the CPU characters use, for play only.
const table = tags as Record<string, string[]>;
export const MIN_CARDS = 4;
export const battleThemes = [
  { key: 'haru', label: '春', tags: ['theme.haru'] },
  { key: 'natsu', label: '夏', tags: ['theme.natsu'] },
  { key: 'aki', label: '秋', tags: ['theme.aki'] },
  { key: 'fuyu', label: '冬', tags: ['theme.fuyu'] },
  { key: 'koi', label: '恋', tags: ['theme.koi'] },
  { key: 'tabi', label: '旅・別れ', tags: ['theme.tabi', 'theme.wakare'] },
  { key: 'yo', label: '世の中', tags: ['theme.yo'] },
  { key: 'women', label: '女性歌人', tags: ['author.women'] },
] as const;
export type ThemeKey = typeof battleThemes[number]['key'];
export const themeKeys: readonly ThemeKey[] = battleThemes.map(({ key }) => key);
export const themeOf = (key: ThemeKey) => battleThemes.find((theme) => theme.key === key)!;

export type BattleRange = { scope: 'number' | 'theme'; rangeFrom: number; rangeTo: number; theme: ThemeKey };

/** The poem numbers in play, in order. */
export function rangeNumbers({ scope, rangeFrom, rangeTo, theme }: BattleRange): number[] {
  if (scope === 'number') return Array.from({ length: rangeTo - rangeFrom + 1 }, (_, i) => rangeFrom + i);
  const ids = new Set(themeOf(theme).tags.flatMap((tag) => table[tag]));
  return [...ids].map((id) => Number(id.slice(1))).sort((a, b) => a - b);
}

/** What the choice of characters should know about a narrowed battle; nothing when all hundred are in play. */
export function rangeContext(range: BattleRange, random: () => number): { range?: number[]; theme?: string } {
  const numbers = rangeNumbers(range);
  if (numbers.length === 100) return {};
  if (range.scope === 'number') return { range: numbers };
  const { tags: names } = themeOf(range.theme);
  return { range: numbers, theme: names[Math.floor(random() * names.length)] };
}
