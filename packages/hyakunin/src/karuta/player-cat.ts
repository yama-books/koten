import { CAT_COUNT, validCat } from '../../../../services/karuta-battle/player-names.mjs';
import { myNameCode } from './player-name.ts';

const KEY = 'hyakunin.karuta.player-cat.v1';

/** The 30 profile cats, in number order (assets/mascot/cats). Opponents receive only the number. */
export const CAT_NAMES: readonly string[] = ['白猫', 'クリーム', '茶色', '赤茶', 'ミルクティー', 'こげ茶', '墨色', '青灰', '銀灰', '薄紫灰',
  '砂色', '薄桃茶', '茶トラ', 'キジトラ', 'サバトラ', '白黒', '三毛', 'サビ', '茶白', 'ポイント柄',
  '黒ハチワレ', '茶ハチワレ', 'パンダ風', '虎柄', '白虎柄', '牛柄', '片目ぶち', '青灰の背柄', '赤茶白', '三毛ハチワレ'];

/**
 * CPU には、プロフィールの猫の毛色（1〜30）に花の猫（1〜50）の花を合わせた絵を出す（assets/mascot/flower-coats、1500 枚）。
 * 番号は毛色 + 100 × 花で表す。1〜30 はふつうの猫で、自分の猫と対戦相手に送る番号はこちらだけ。
 */
export const FLOWER_COUNT = 50;
export const flowerCat = (coat: number, flower: number) => coat + 100 * flower;
export const catParts = (cat: number) => ({ coat: cat % 100, flower: Math.floor(cat / 100) });
/** 1500 枚は画面のコードに名前を持たせず、ビルドが固定のパスへ写す（vite.config.ts）。 */
export const flowerCatPath = (coat: number, flower: number) => `mascot/flower-coats/p${String(coat).padStart(2, '0')}-f${String(flower).padStart(2, '0')}.webp`;
export function catUrl(cat: number): string {
  const { coat, flower } = catParts(cat);
  if (flower) return import.meta.env.BASE_URL + flowerCatPath(coat, flower);
  return new URL(`../../../../assets/mascot/cats/${String(cat).padStart(2, '0')}.webp`, import.meta.url).href;
}

/** The same id always gives the same cat, so a CPU keeps its face and a new player starts with one. */
export function catFor(id: string): number {
  let hash = 2166136261;
  for (const letter of id) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) % CAT_COUNT + 1;
}

/** The same id always gives the same flower. */
export function flowerFor(id: string): number {
  let hash = 2166136261;
  for (const letter of 'flower:' + id) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) % FLOWER_COUNT + 1;
}

/** One flower cat for each CPU at the table. No two coats alike, and none the player's own coat. */
export function cpuCats(ids: readonly string[], mine: number): number[] {
  const used = new Set([catParts(mine).coat]);
  return ids.map((id) => {
    let coat = catFor(id);
    while (used.has(coat)) coat = coat % CAT_COUNT + 1;
    used.add(coat);
    return flowerCat(coat, flowerFor(id));
  });
}

let session = 0;
const watchers = new Set<() => void>();
/** Calls back whenever a cat is chosen, so every place that shows it agrees. */
export function watchCat(changed: () => void): () => void {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
}
export function myCat(): number {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v?: unknown; cat?: unknown } | null;
    if (stored?.v === 1 && validCat(stored.cat)) return stored.cat;
  } catch { /* Unreadable storage falls back to the first cat given. */ }
  return session || catFor(myNameCode());
}
export function chooseCat(cat: number): void {
  session = cat;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, cat })); } catch { /* The choice lasts for this visit. */ }
  for (const changed of watchers) changed();
}
