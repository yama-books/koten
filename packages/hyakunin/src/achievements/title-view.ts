import type { Category, Tier } from './model.ts';

export type TitleView = { /** The word inside the medal. */ mark: string; /** The full name, shown once a medal is opened. */ name: string; group: string };
const groupOf: Record<Category, string> = { '文法・語彙': '文法・語彙', '表現技法': '表現技法', '学習技能': '決まり字', '文学・作者': '歌のことば' };

/** How a title appears. Ledger labels carry notes such as 「鹿（本文表記）」; those are for reviewers, not for players. */
export function titleView(tag: { tagId: string; label: string; category: Category }): TitleView {
  const word = tag.label.replace(/（.*?）/g, '');
  if (tag.tagId.startsWith('kimariji.')) return { mark: word.replace('決まり', ''), name: word, group: '決まり字' };
  // A note stays in the name when it is what tells two titles apart, as with the two なり.
  const name = tag.category === '文学・作者' ? `${word}の歌` : tag.label;
  return { mark: word, name, group: tag.tagId.startsWith('author.') ? '歌人' : groupOf[tag.category] };
}

/** Steps reached, out of three. The last tier fills all three and adds a ring. */
export const tierSteps: Record<Tier, number> = { none: 0, bronze: 1, silver: 2, gold: 3, goldPlus: 3 };
