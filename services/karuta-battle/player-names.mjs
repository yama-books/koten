// Names other players see. A device is given one at random and sends only its four-digit code, so no
// text a player typed can ever reach an opponent. Provisional: the title design in progress may replace
// these lists. A code must keep its meaning, so add entries only at the end.
export const NAME_ANIMALS = Object.freeze(['猫', '犬', 'うさぎ', 'きつね', 'りす', 'くま', 'しか', 'かわうそ', 'はりねずみ', 'ひつじ',
  'ペンギン', 'らっこ', 'いるか', 'つる', 'すずめ', 'つばめ', 'ふくろう', 'うぐいす', '千鳥', 'かもめ',
  'ほととぎす', 'めじろ', 'かめ', 'ほたる', 'とんぼ', 'ちょう', 'すずむし', 'やまね', 'ももんが', 'おしどり']);
export const NAME_RANKS = Object.freeze(['少将', '中将', '大将', '少納言', '中納言', '大納言', '侍従', '蔵人',
  '少輔', '大輔', '右近', '左近', '式部', '兵部', '大夫', '参議']);

/** The name of a code, or null when it is not one from the lists. */
export function playerName(code) {
  const digits = typeof code === 'string' ? /^(\d{2})(\d{2})$/.exec(code) : null;
  const animal = digits && NAME_ANIMALS[Number(digits[1])];
  const rank = digits && NAME_RANKS[Number(digits[2])];
  return animal && rank ? animal + 'の' + rank : null;
}

export function drawNameCode() {
  const pick = (size) => {
    const limit = 0x1_0000_0000 - 0x1_0000_0000 % size;
    const draw = new Uint32Array(1);
    do crypto.getRandomValues(draw); while (draw[0] >= limit);
    return String(draw[0] % size).padStart(2, '0');
  };
  return pick(NAME_ANIMALS.length) + pick(NAME_RANKS.length);
}
