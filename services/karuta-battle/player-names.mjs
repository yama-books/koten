import nameMaster from './name-master.json' with { type: 'json' };

// Names other players see. A device is given one at random and sends only its code, so no text a player
// typed can ever reach an opponent. Codes come from two books:
// - name-master.json: names a person has approved, each with its reading. Empty until some are approved.
// - the two lists below: used for drawing only while that book is empty. Their codes stay valid
//   afterwards, so a device keeps the name it was given. Add entries only at the end.
// The entry Worker looks codes up here too: deploy it before publishing a client with new names.
export const NAME_ANIMALS = Object.freeze(['猫', '犬', 'うさぎ', 'きつね', 'りす', 'くま', 'しか', 'かわうそ', 'はりねずみ', 'ひつじ',
  'ペンギン', 'らっこ', 'いるか', 'つる', 'すずめ', 'つばめ', 'ふくろう', 'うぐいす', '千鳥', 'かもめ',
  'ほととぎす', 'めじろ', 'かめ', 'ほたる', 'とんぼ', 'ちょう', 'すずむし', 'やまね', 'ももんが', 'おしどり']);
export const NAME_RANKS = Object.freeze(['少将', '中将', '大将', '少納言', '中納言', '大納言', '侍従', '蔵人',
  '少輔', '大輔', '右近', '左近', '式部', '兵部', '大夫', '参議']);

function pick(size) {
  const limit = 0x1_0000_0000 - 0x1_0000_0000 % size;
  const draw = new Uint32Array(1);
  do crypto.getRandomValues(draw); while (draw[0] >= limit);
  return draw[0] % size;
}

function listed(code) {
  const digits = /^(\d{2})(\d{2})$/.exec(code);
  const animal = digits && NAME_ANIMALS[Number(digits[1])];
  const rank = digits && NAME_RANKS[Number(digits[2])];
  return animal && rank ? animal + 'の' + rank : null;
}

export function nameBook({ names }) {
  const approved = new Map(names.map((entry) => [entry.nameId, entry]));
  return {
    /** The name of a code, or null when it is in neither book. */
    playerName: (code) => typeof code !== 'string' ? null : approved.get(code)?.displayName ?? listed(code),
    /** How an approved name is read, or null when no reading is recorded. */
    playerReading: (code) => approved.get(code)?.reading ?? null,
    drawNameCode: () => names.length ? names[pick(names.length)].nameId
      : String(pick(NAME_ANIMALS.length)).padStart(2, '0') + String(pick(NAME_RANKS.length)).padStart(2, '0'),
  };
}

export const { playerName, playerReading, drawNameCode } = nameBook(nameMaster);
