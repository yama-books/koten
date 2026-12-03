import { masteryDisplay } from './color.ts';
import { AUTHOR_WEIGHT, TEXT_WEIGHT } from './poem.ts';

/**
 * かるた由来の補助（K）を本文の表示へ重ねる（APP-007 習熟度相互加点の裁定・2026-11-29、Q1 確定）。
 *
 * **表示にだけ使う。** 自動の段、制覇、作者の難度、90 超え、弱点倍率、「次に確認する」は
 * 従来どおり本文の素点 M と作者の点 A だけで決める。ここで求めた値を制御へ渡してはならない。
 *
 * - 高帯の式 P2（採点の再裁定 Q8・2026-11-29）：T = M + 0.8·(K/100)·(100 − M)。
 * - K=0 なら T=M。T は M 以上で、M にも K にも単調に増える。かるただけ（M=0）では 80 が上限。
 * - 緑には暗唱とかるたの両方が要る。90 超えなどの制御は M だけで決める。
 */
export const SUPPORT_WEIGHT = 0.8;

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** 本文の表示用の値 T。K=0 なら M と完全に一致する。 */
export function integratedText(text: number, support: number): number {
  const m = clamp(text);
  return m + SUPPORT_WEIGHT * (clamp(support) / 100) * (100 - m);
}

/** 首の表示用の素点（丸めない）。K=0 なら `poemMastery().score` と同じ値になる。 */
export function integratedPoemScore(text: number, author: number, support: number): number {
  return integratedText(text, support) * TEXT_WEIGHT + clamp(author) * AUTHOR_WEIGHT;
}

/**
 * 2 層の帯の内訳（§12.3）。数字は総合の 1 つだけを出し、内訳は濃淡で見せる。
 * - `percent`：総合。色もこれで決まる。
 * - `memorized`：暗記で確かめた分（従来の首の値そのもの）。
 * - `support`：かるたで付いた分（総合 − 暗記の分）。
 * - `bothFull`：暗唱もかるたも満点（M=100 かつ K=100、Q10）。点数には関わらない印。
 */
export function supportLayers(text: number, author: number, support: number) {
  const total = masteryDisplay(integratedPoemScore(text, author, support));
  const memorized = masteryDisplay(clamp(text) * TEXT_WEIGHT + clamp(author) * AUTHOR_WEIGHT).percent;
  return { percent: total.percent, color: total.color, memorized, support: Math.max(0, total.percent - memorized),
    bothFull: clamp(text) >= 100 && clamp(support) >= 100 };
}
