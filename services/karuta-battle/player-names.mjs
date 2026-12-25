import nameMaster from './name-master.json' with { type: 'json' };

// Names other players see. A device is given one at random and sends only its code, so no text a player
// typed can ever reach an opponent. Codes come from two books:
// - name-master.json: names a person has approved, each with its reading.
// - the two lists below: the provisional names from before. Their codes stay valid so that a device
//   running an older client can still play; a current client trades one for an approved name.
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

/** Reads name-master.json. A name is a first word, の and a last word; each first word lists the last words it may take. */
export function nameBook({ prefixes, suffixes }) {
  const first = new Map(prefixes.map(([id, word, reading, pairs]) => [id, { word, reading, pairs }]));
  const last = new Map(suffixes.map(([id, word, reading], index) => [id, { word, reading, index }]));
  const codes = prefixes.flatMap(([id, , , pairs]) => suffixes.flatMap(([end], index) => pairs[index] === '1' ? [`kfb1:${id}:${end}`] : []));
  const approved = (code) => {
    const parts = typeof code === 'string' && /^kfb1:([a-z]+-\d{3}):([a-z]+-\d{3})$/.exec(code);
    const [start, end] = parts ? [first.get(parts[1]), last.get(parts[2])] : [];
    return start && end && start.pairs[end.index] === '1' ? [start, end] : null;
  };
  return {
    /** The name of a code, or null when it is in neither book. */
    playerName: (code) => typeof code !== 'string' ? null : approved(code)?.map(({ word }) => word).join('の') ?? listed(code),
    /** How an approved name is read, or null when no reading is recorded. */
    playerReading: (code) => approved(code)?.map(({ reading }) => reading).join('の') ?? null,
    drawNameCode: () => codes.length ? codes[pick(codes.length)]
      : String(pick(NAME_ANIMALS.length)).padStart(2, '0') + String(pick(NAME_RANKS.length)).padStart(2, '0'),
    /** A code from the two lists below the approved book, given before that book was filled. */
    isProvisional: (code) => codes.length > 0 && typeof code === 'string' && listed(code) !== null,
  };
}

export const { playerName, playerReading, drawNameCode, isProvisional } = nameBook(nameMaster);

/** Profile cats are numbered 1 to 30; a device sends only the number. Never reuse or renumber one. */
export const CAT_COUNT = 30;
/** A cat may wear one of 50 flowers: the number is then coat + 100 × flower (101 to 5030). Without a flower it is the coat alone. */
export const FLOWER_COUNT = 50;
export const validCat = (cat) => Number.isInteger(cat) && cat % 100 >= 1 && cat % 100 <= CAT_COUNT && cat >= 1 && Math.floor(cat / 100) <= FLOWER_COUNT;
