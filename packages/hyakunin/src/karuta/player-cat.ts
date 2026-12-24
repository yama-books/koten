import { CAT_COUNT, validCat } from '../../../../services/karuta-battle/player-names.mjs';
import { myNameCode } from './player-name.ts';

const KEY = 'hyakunin.karuta.player-cat.v1';

/** The 30 profile cats, in number order (assets/mascot/cats). Opponents receive only the number. */
export const CAT_NAMES: readonly string[] = ['白猫', 'クリーム', '茶色', '赤茶', 'ミルクティー', 'こげ茶', '墨色', '青灰', '銀灰', '薄紫灰',
  '砂色', '薄桃茶', '茶トラ', 'キジトラ', 'サバトラ', '白黒', '三毛', 'サビ', '茶白', 'ポイント柄',
  '黒ハチワレ', '茶ハチワレ', 'パンダ風', '虎柄', '白虎柄', '牛柄', '片目ぶち', '青灰の背柄', '赤茶白', '三毛ハチワレ'];

export const catUrl = (cat: number) => new URL(`../../../../assets/mascot/cats/${String(cat).padStart(2, '0')}.webp`, import.meta.url).href;

/** The same id always gives the same cat, so a CPU keeps its face and a new player starts with one. */
export function catFor(id: string): number {
  let hash = 2166136261;
  for (const letter of id) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) % CAT_COUNT + 1;
}

/** One cat for each CPU at the table, none of them the player's own or used twice. */
export function cpuCats(ids: readonly string[], mine: number): number[] {
  const used = new Set([mine]);
  return ids.map((id) => {
    let cat = catFor(id);
    while (used.has(cat)) cat = cat % CAT_COUNT + 1;
    used.add(cat);
    return cat;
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
