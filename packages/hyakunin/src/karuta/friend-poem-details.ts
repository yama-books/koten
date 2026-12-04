import poems from '../data/generated/poems.json' with { type: 'json' };
import { parsePoems } from '../data/schema.ts';
import { makeCards, type Card } from './engine.ts';

// Display-only alignment of canonical written text to the spoken kimariji.
// Indexed by the canonical card number. Never infer a kanji boundary by
// counting kana as written characters. A partial kanji reading uses ruby.
// Draft reviewed against all 100 current text/readings; source edits fail closed.
const alignment: readonly (readonly string[])[] = [
  [
    "あきの",
    "秋の"
  ],
  [
    "はるす",
    "春す"
  ],
  [
    "あし",
    "あし"
  ],
  [
    "たご",
    "田子"
  ],
  [
    "おく",
    "奥"
  ],
  [
    "かさ",
    "かさ"
  ],
  [
    "あまの",
    "天の"
  ],
  [
    "わがい",
    "わが庵",
    "いお",
    "い"
  ],
  [
    "はなの",
    "花の"
  ],
  [
    "これ",
    "これ"
  ],
  [
    "わたのはらや",
    "わたの原八"
  ],
  [
    "あまつ",
    "天つ"
  ],
  [
    "つく",
    "つく"
  ],
  [
    "みち",
    "みち"
  ],
  [
    "きみがためは",
    "君がため春",
    "はる",
    "は"
  ],
  [
    "たち",
    "立ち"
  ],
  [
    "ちは",
    "ちは"
  ],
  [
    "す",
    "す"
  ],
  [
    "なにわが",
    "難波潟",
    "がた",
    "が"
  ],
  [
    "わび",
    "わび"
  ],
  [
    "いまこ",
    "いまこ"
  ],
  [
    "ふ",
    "吹"
  ],
  [
    "つき",
    "月"
  ],
  [
    "この",
    "この"
  ],
  [
    "なにし",
    "名にし"
  ],
  [
    "おぐ",
    "小倉",
    "ぐら",
    "ぐ"
  ],
  [
    "みかの",
    "みかの"
  ],
  [
    "やまざ",
    "山里",
    "ざと",
    "ざ"
  ],
  [
    "こころあ",
    "心あ"
  ],
  [
    "ありあ",
    "ありあ"
  ],
  [
    "あさぼらけあ",
    "朝ぼらけあ"
  ],
  [
    "やまが",
    "山川",
    "がわ",
    "が"
  ],
  [
    "ひさ",
    "ひさ"
  ],
  [
    "たれ",
    "誰"
  ],
  [
    "ひとは",
    "人は"
  ],
  [
    "なつ",
    "夏"
  ],
  [
    "しら",
    "白"
  ],
  [
    "わすら",
    "忘ら"
  ],
  [
    "あさじ",
    "浅茅"
  ],
  [
    "しの",
    "しの"
  ],
  [
    "こい",
    "恋"
  ],
  [
    "ちぎりき",
    "ちぎりき"
  ],
  [
    "あい",
    "あひ"
  ],
  [
    "おうこ",
    "あふこ"
  ],
  [
    "あわれ",
    "あはれ"
  ],
  [
    "ゆら",
    "由良"
  ],
  [
    "やえ",
    "八重"
  ],
  [
    "かぜを",
    "風を"
  ],
  [
    "みかき",
    "みかき"
  ],
  [
    "きみがためお",
    "君がため惜"
  ],
  [
    "かく",
    "かく"
  ],
  [
    "あけ",
    "あけ"
  ],
  [
    "なげき",
    "なげき"
  ],
  [
    "わすれ",
    "忘れ"
  ],
  [
    "たき",
    "滝"
  ],
  [
    "あらざ",
    "あらざ"
  ],
  [
    "め",
    "め"
  ],
  [
    "ありま",
    "ありま"
  ],
  [
    "やす",
    "やす"
  ],
  [
    "おおえ",
    "大江"
  ],
  [
    "いに",
    "いに"
  ],
  [
    "よを",
    "夜を"
  ],
  [
    "いまは",
    "いまは"
  ],
  [
    "あさぼらけう",
    "朝ぼらけ宇"
  ],
  [
    "うら",
    "うら"
  ],
  [
    "もろ",
    "もろ"
  ],
  [
    "はるの",
    "春の"
  ],
  [
    "こころに",
    "心に"
  ],
  [
    "あらし",
    "あらし"
  ],
  [
    "さ",
    "さ"
  ],
  [
    "ゆう",
    "夕"
  ],
  [
    "おと",
    "音"
  ],
  [
    "たか",
    "高"
  ],
  [
    "うか",
    "憂か"
  ],
  [
    "ちぎりお",
    "ちぎりお"
  ],
  [
    "わたのはらこ",
    "わたの原こ"
  ],
  [
    "せ",
    "瀬"
  ],
  [
    "あわじ",
    "淡路"
  ],
  [
    "あきか",
    "秋風",
    "かぜ",
    "か"
  ],
  [
    "ながか",
    "長か"
  ],
  [
    "ほ",
    "ほ"
  ],
  [
    "おも",
    "思"
  ],
  [
    "よのなかよ",
    "世の中よ"
  ],
  [
    "ながら",
    "ながら"
  ],
  [
    "よも",
    "夜も"
  ],
  [
    "なげけ",
    "なげけ"
  ],
  [
    "む",
    "村",
    "むら",
    "む"
  ],
  [
    "なにわえ",
    "難波江"
  ],
  [
    "たま",
    "玉"
  ],
  [
    "みせ",
    "見せ"
  ],
  [
    "きり",
    "きり"
  ],
  [
    "わがそ",
    "わが袖",
    "そで",
    "そ"
  ],
  [
    "よのなかは",
    "世の中は"
  ],
  [
    "みよ",
    "み吉",
    "よし",
    "よ"
  ],
  [
    "おおけ",
    "おほけ"
  ],
  [
    "はなさ",
    "花さ"
  ],
  [
    "こぬ",
    "こぬ"
  ],
  [
    "かぜそ",
    "風そ"
  ],
  [
    "ひとも",
    "人も"
  ],
  [
    "もも",
    "もも"
  ]
];

let deck: Card[] | undefined;
function fullDeck(): Card[] {
  return deck ??= makeCards(parsePoems(poems));
}
export function closestFriends(card: Card): Card[] {
  const all = fullDeck();
  const canonical = all.find(item => item.poem.poemId === card.poem.poemId);
  if (!canonical || canonical.length <= 1) return [];
  const shared = canonical.reading.slice(0, canonical.length - 1);
  return all.filter(other => other.poem.poemId !== canonical.poem.poemId &&
    shared.every((unit, i) => other.reading[i] === unit));
}

export type WrittenKimarijiLine = {
  marked: string; rest: string;
  partial?: { glyph: string; reading: string; highlighted: string };
};
export function writtenKimariji(card: Card): WrittenKimarijiLine[] {
  const upper = card.poem.ku.slice(0, 3);
  const row = alignment[card.poem.cardNo - 1];
  const plain = () => upper.map(rest => ({ marked: '', rest }));
  const canonical = fullDeck()[card.poem.cardNo - 1];
  if (!row || !canonical || canonical.poem.poemId !== card.poem.poemId ||
      canonical.poem.ku.slice(0, 3).some((line, i) => line !== upper[i]) ||
      row[0] !== card.prefix || !upper.join('').startsWith(row[1])) return plain();
  let remaining = Array.from(row[1]).length;
  return upper.map(line => {
    const units = Array.from(line);
    const count = Math.min(remaining, units.length);
    remaining -= count;
    const marked = units.slice(0, count);
    const rest = units.slice(count).join('');
    if (row[2] && count > 0 && remaining === 0) {
      const glyph = marked.pop()!;
      return { marked: marked.join(''), rest, partial: { glyph, reading: row[2], highlighted: row[3] } };
    }
    return { marked: marked.join(''), rest };
  });
}

/** One ruby group per affected phrase: keep the kimariji together even when
 * its written form mixes kanji and kana. The unneeded remainder of a
 * partially covered kanji reading is shown in normal colour. Display only. */
export type GroupedKimarijiLine = WrittenKimarijiLine & {
  ruby?: { base: string; highlighted: string; tail: string };
};
export function groupedKimariji(card: Card): GroupedKimarijiLine[] {
  let remaining = card.length;
  const lines = writtenKimariji(card);
  const grouped = lines.map((line, index) => {
    const spoken = card.lines[index] ?? [];
    const count = Math.min(remaining, spoken.length);
    remaining -= count;
    const highlighted = spoken.slice(0, count).join('');
    const base = line.marked + (line.partial?.glyph ?? '');
    if (!/\p{Script=Han}/u.test(base)) return line;
    const tail = line.partial ? line.partial.reading.slice(line.partial.highlighted.length) : '';
    return { ...line, ruby: { base, highlighted, tail } };
  });
  return grouped;
}
