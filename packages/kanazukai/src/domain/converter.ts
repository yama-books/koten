import type { KanazukaiRuleId } from './rules.v1.ts';
import type { ProtectedRange, RuleContext } from './rule-context.ts';

export type ConversionStages = Readonly<{
  normalized: string;
  exceptionProtected: string;
  h1: string;
  longVowels: string;
  smallKana: string;
}>;

/** もとの表記と現代仮名遣いの対応。`てう → ちょう` のように、まとめて変わる範囲を1つの区切りにする。 */
export type ConversionSegment = Readonly<{ start: number; end: number; historical: string; modern: string; rules: readonly KanazukaiRuleId[] }>;

export type ConversionResult = Readonly<{
  output: string;
  segments: readonly ConversionSegment[];
  appliedRules: readonly KanazukaiRuleId[];
  stages: ConversionStages;
  protectedRanges: readonly ProtectedRange[];
}>;

export type ConversionOptions = Readonly<{
  /** 誤答診断用。ここに挙げた規則だけを適用せずに変換する。通常の変換では指定しない。 */
  disabledRules?: readonly KanazukaiRuleId[];
}>;

/** 変換中の1文字。`origin` は入力文字列での位置で、長音変換で字数が変わっても元の位置を保つ。 */
type Kana = Readonly<{ character: string; origin: number }>;

export function convertHistoricalKana(input: string, context: RuleContext = {}, options: ConversionOptions = {}): ConversionResult {
  const appliedRules: KanazukaiRuleId[] = [];
  const disabled = new Set(options.disabledRules ?? []);
  const protectedRanges = [...(context.protectedRanges ?? []), ...(context.d1ExceptionRanges ?? [])];
  const protectedAt = new Set<number>();
  for (const range of protectedRanges) for (let index = range.start; index < range.end; index += 1) protectedAt.add(index);
  const rulesAt = new Map<number, KanazukaiRuleId[]>();
  /** この位置と次の位置は、まとめて1つの区切りにする。 */
  const joined = new Set<number>();
  const record = (ruleId: KanazukaiRuleId, origin?: number): void => {
    if (!appliedRules.includes(ruleId)) appliedRules.push(ruleId);
    if (origin !== undefined) rulesAt.set(origin, [...(rulesAt.get(origin) ?? []), ruleId]);
  };
  const protect = (positions: readonly number[] | undefined, ruleId: KanazukaiRuleId): Set<number> => {
    const set = new Set(positions ?? []);
    for (const position of set) record(ruleId, position);
    return set;
  };

  const h1Protected = new Set([
    ...protect(context.h1WordInitialPositions, 'H1-a'),
    ...protect(context.h1CompoundInitialPositions, 'H1-b'),
    ...protect(context.h1ParticlePositions, 'H1-c'),
  ]);
  const w2Protected = protect(context.w2ParticlePositions, 'W2-a');
  for (const range of context.d1ExceptionRanges ?? []) record('D1-a', range.start);
  const exceptionProtected = input;

  const h1 = replaceCharacters(exceptionProtected, (character, index) => {
    // 文字列の先頭は語頭として確定しており、語彙や文法の推測を要しない。
    if (disabled.has('H1') || index === 0 || protectedAt.has(index) || h1Protected.has(index)) return character;
    const replacement = ({ は: 'わ', ひ: 'い', ふ: 'う', へ: 'え', ほ: 'お' } as Record<string, string>)[character];
    if (replacement !== undefined) { record('H1', index); return replacement; }
    return character;
  });
  const base = replaceCharacters(h1, (character, index) => {
    if (protectedAt.has(index)) return character;
    if (character === 'ゐ' && !disabled.has('W1')) { record('W1', index); return 'い'; }
    if (character === 'ゑ' && !disabled.has('W1')) { record('W1', index); return 'え'; }
    if (character === 'を' && !w2Protected.has(index) && !disabled.has('W2')) { record('W2', index); return 'お'; }
    if (character === 'ぢ' && !disabled.has('D1')) { record('D1', index); return 'じ'; }
    if (character === 'づ' && !disabled.has('D1')) { record('D1', index); return 'ず'; }
    if (context.n1Positions?.includes(index) && character === 'む' && !disabled.has('N1')) { record('N1', index); return 'ん'; }
    return character;
  });

  let kana = toKana(base);
  for (const range of disabled.has('K1') ? [] : context.k1Ranges ?? []) {
    const start = kana.findIndex(({ origin }) => origin === range.start);
    const segment = kana.filter(({ origin }) => origin >= range.start && origin < range.end).map(({ character }) => character).join('');
    const replacement = ({ くわ: 'か', ぐわ: 'が' } as Record<string, string>)[segment];
    if (start < 0 || replacement === undefined) continue;
    record('K1', range.start);
    joined.add(range.start);
    kana = [...kana.slice(0, start), { character: replacement, origin: range.start }, ...kana.slice(start + 2)];
  }

  const notLong = new Set(context.longVowelExcludedPositions ?? []);
  for (const [ruleId, table] of [['L1', LONG_A], ['L2', LONG_I], ['L3', LONG_E]] as const) {
    if (disabled.has(ruleId)) continue;
    kana = kana.flatMap((item, index) => {
      const next = kana[index + 1];
      const replacement = table[item.character];
      if (replacement === undefined || next?.character !== 'う' || notLong.has(next.origin)) return [item];
      record(ruleId, item.origin);
      joined.add(item.origin);
      return [...replacement].map((character) => ({ character, origin: item.origin }));
    });
  }
  const longVowels = toText(kana);
  if (/[おこそとのほもよろをごぞどぼぽ]う/.test(longVowels)) record('L4');

  if (!disabled.has('S1')) {
    const notSmall = new Set(context.s1ExcludedPositions ?? []);
    const sokuon = new Set(context.s1SokuonPositions ?? []);
    kana = kana.map((item, index) => {
      const small = SMALL_KANA[item.character];
      const previous = kana[index - 1]?.character ?? '';
      const explicitSokuon = item.character === 'つ' && sokuon.has(item.origin);
      if (small === undefined || (!explicitSokuon && (!BEFORE_SMALL_KANA.has(previous) || notSmall.has(item.origin)))) return item;
      record('S1', item.origin);
      if (item.origin > 0) joined.add(item.origin - 1);
      return { character: small, origin: item.origin };
    });
  }
  const smallKana = toText(kana);
  return { output: smallKana, segments: toSegments(input, kana, joined, rulesAt), appliedRules, stages: { normalized: input, exceptionProtected, h1, longVowels, smallKana }, protectedRanges };
}

const LONG_A: Readonly<Record<string, string>> = { あ: 'お', か: 'こ', さ: 'そ', た: 'と', な: 'の', は: 'ほ', ま: 'も', や: 'よ', ら: 'ろ', わ: 'お', が: 'ご', ざ: 'ぞ', だ: 'ど', ば: 'ぼ', ぱ: 'ぽ' };
const LONG_I: Readonly<Record<string, string>> = { い: 'ゆ', き: 'きゆ', し: 'しゆ', ち: 'ちゆ', に: 'にゆ', ひ: 'ひゆ', み: 'みゆ', り: 'りゆ', ぎ: 'ぎゆ', じ: 'じゆ', ぢ: 'ぢゆ', び: 'びゆ', ぴ: 'ぴゆ' };
const LONG_E: Readonly<Record<string, string>> = { え: 'よ', け: 'きよ', せ: 'しよ', て: 'ちよ', ね: 'によ', へ: 'ひよ', め: 'みよ', れ: 'りよ', げ: 'ぎよ', ぜ: 'じよ', で: 'じよ', べ: 'びよ', ぺ: 'ぴよ' };
const SMALL_KANA: Readonly<Record<string, string>> = { や: 'ゃ', ゆ: 'ゅ', よ: 'ょ', つ: 'っ' };
/** 「ぢ」は D1 を適用しない診断用の変換と、D1-a の語でだけ残る。 */
const BEFORE_SMALL_KANA = new Set('きしちにひみりぎじぢびぴ');

function toSegments(input: string, kana: readonly Kana[], joined: ReadonlySet<number>, rulesAt: ReadonlyMap<number, readonly KanazukaiRuleId[]>): ConversionSegment[] {
  const segments: ConversionSegment[] = [];
  for (let start = 0; start < input.length;) {
    let end = start + 1;
    while (end < input.length && joined.has(end - 1)) end += 1;
    const rules = [...new Set(Array.from({ length: end - start }, (_, offset) => rulesAt.get(start + offset) ?? []).flat())];
    segments.push({ start, end, historical: input.slice(start, end), modern: toText(kana.filter(({ origin }) => origin >= start && origin < end)), rules });
    start = end;
  }
  return segments;
}

function toKana(value: string): Kana[] {
  const result: Kana[] = [];
  for (let origin = 0; origin < value.length;) {
    const character = String.fromCodePoint(value.codePointAt(origin) ?? 0);
    result.push({ character, origin });
    origin += character.length;
  }
  return result;
}

function toText(kana: readonly Kana[]): string {
  return kana.map(({ character }) => character).join('');
}

function replaceCharacters(value: string, mapper: (character: string, index: number) => string): string {
  let result = '';
  for (let index = 0; index < value.length;) {
    const character = String.fromCodePoint(value.codePointAt(index) ?? 0);
    result += mapper(character, index);
    index += character.length;
  }
  return result;
}
