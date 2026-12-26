/**
 * 百人一首の読み600件（100首×5句＋作者名）で変換器を確かめる（KANAZUKAI_IMPLEMENTATION_PLAN §7.4）。
 *
 * 変換器は語の切れ目・助詞・字音かどうかを推測しない。そこで不一致のたびに、
 * 「どの位置に、どの文脈を指定すれば期待値になるか」を最少の組で機械的に探す。
 * それでも期待値にならないものだけが、語彙的例外・固有名詞・資料の異同・規則不足の候補になる。
 * ここで付けるのは候補までで、最終分類は人が行う。
 *
 *   node --experimental-strip-types tools/build-data/kanazukai/verify-readings.ts [一覧の書き出し先.tsv]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertHistoricalKana, type ConversionResult } from '../../../packages/kanazukai/src/domain/converter.ts';
import type { ProtectedRange, RuleContext } from '../../../packages/kanazukai/src/domain/rule-context.ts';

export const FIELDS = ['作者', '初句', '二句', '三句', '四句', '五句'] as const;
export type ReadingRow = Readonly<{ number: number; field: string; historical: string; expected: string }>;
export type HintKind = 'ハ行を保つ' | '助詞を' | 'ぢづを保つ' | 'む→ん' | 'くわ→か' | '小書きにしない' | '促音' | '長音にしない';
export type ContextHint = Readonly<{ kind: HintKind; index: number }>;
export type Verdict = '一致' | '文脈を指定すれば一致' | '残り';
export type VerifiedRow = ReadingRow & Readonly<{ verdict: Verdict; plain: ConversionResult; hints: readonly ContextHint[] }>;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const HISTORICAL = path.join(root, '百人一首_読み_歴史的仮名遣い.md');
const MODERN = path.join(root, '百人一首_読み_現代仮名遣い.md');
/** これより多い指定が要る句は、偶然の一致と区別しにくいので「残り」に回す。 */
const MAX_HINTS = 4;

/** 途中の空行で止めず、番号で始まる行をすべて読む。 */
export function parseReadingTable(markdown: string): Map<number, readonly string[]> {
  const table = new Map<number, readonly string[]>();
  for (const line of markdown.split(/\r?\n/)) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const [number, ...cells] = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== FIELDS.length || cells.some((cell) => cell === '')) throw new Error(`${number}番: 欄が6つそろっていません。`);
    if (table.has(Number(number))) throw new Error(`${number}番が重複しています。`);
    table.set(Number(number), cells);
  }
  for (let number = 1; number <= 100; number += 1) if (!table.has(number)) throw new Error(`${number}番がありません。`);
  if (table.size !== 100) throw new Error(`100首ではなく${table.size}首あります。`);
  return table;
}

export function loadReadings(): ReadingRow[] {
  const historical = parseReadingTable(readFileSync(HISTORICAL, 'utf8'));
  const modern = parseReadingTable(readFileSync(MODERN, 'utf8'));
  return [...historical].flatMap(([number, cells]) => cells.map((cell, index) => ({
    number, field: FIELDS[index]!, historical: cell, expected: modern.get(number)![index]!,
  })));
}

export function candidateHints(input: string): ContextHint[] {
  const hints: ContextHint[] = [];
  [...input].forEach((character, index) => {
    const previous = input[index - 1] ?? '';
    if (index > 0 && 'はひふへほ'.includes(character)) hints.push({ kind: 'ハ行を保つ', index });
    if (character === 'を') hints.push({ kind: '助詞を', index });
    if ('ぢづ'.includes(character)) hints.push({ kind: 'ぢづを保つ', index });
    if (character === 'む') hints.push({ kind: 'む→ん', index });
    if (character === 'わ' && 'くぐ'.includes(previous) && previous !== '') hints.push({ kind: 'くわ→か', index: index - 1 });
    if (index > 0 && 'やゆよつ'.includes(character)) hints.push({ kind: '小書きにしない', index });
    if (index > 0 && character === 'つ') hints.push({ kind: '促音', index });
    if (index > 0 && 'うふ'.includes(character)) hints.push({ kind: '長音にしない', index });
  });
  return hints;
}

export function contextFromHints(hints: readonly ContextHint[]): RuleContext {
  const at = (kind: HintKind): number[] => hints.filter((hint) => hint.kind === kind).map((hint) => hint.index);
  const ranges = (kind: HintKind, length: number): ProtectedRange[] => at(kind).map((start) => ({ start, end: start + length }));
  return {
    h1CompoundInitialPositions: at('ハ行を保つ'),
    w2ParticlePositions: at('助詞を'),
    d1ExceptionRanges: ranges('ぢづを保つ', 1),
    n1Positions: at('む→ん'),
    k1Ranges: ranges('くわ→か', 2),
    s1ExcludedPositions: at('小書きにしない'),
    s1SokuonPositions: at('促音'),
    longVowelExcludedPositions: at('長音にしない'),
  };
}

export function verifyRow(row: ReadingRow): VerifiedRow {
  const plain = convertHistoricalKana(row.historical);
  if (plain.output === row.expected) return { ...row, verdict: '一致', plain, hints: [] };
  const candidates = candidateHints(row.historical);
  for (let size = 1; size <= Math.min(MAX_HINTS, candidates.length); size += 1) {
    for (const hints of combinations(candidates, size)) {
      if (convertHistoricalKana(row.historical, contextFromHints(hints)).output === row.expected) {
        return { ...row, verdict: '文脈を指定すれば一致', plain, hints };
      }
    }
  }
  return { ...row, verdict: '残り', plain, hints: [] };
}

function* combinations<T>(items: readonly T[], size: number, start = 0): Generator<T[]> {
  if (size === 0) { yield []; return; }
  for (let index = start; index <= items.length - size; index += 1) {
    for (const rest of combinations(items, size - 1, index + 1)) yield [items[index]!, ...rest];
  }
}

export function toTsv(rows: readonly VerifiedRow[]): string {
  const header = ['歌番号', '欄', '歴史的入力', '期待現代表記', 'コンバータ出力', '判定', '適用規則', '中間値', '必要な文脈（候補）', '人の最終分類', '裁定メモ'];
  const lines = rows.map((row) => [
    row.number, row.field, row.historical, row.expected, row.plain.output, row.verdict, row.plain.appliedRules.join(' '),
    [row.plain.stages.h1, row.plain.stages.longVowels].join(' → '),
    row.hints.map(({ kind, index }) => `${index + 1}字目「${row.historical[index]}」${kind}`).join('、'), '', '',
  ].join('\t'));
  return `${[header.join('\t'), ...lines].join('\n')}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = loadReadings().map(verifyRow);
  for (const verdict of ['一致', '文脈を指定すれば一致', '残り'] as const) console.log(`${verdict}: ${rows.filter((row) => row.verdict === verdict).length}件`);
  for (const row of rows.filter(({ verdict }) => verdict === '残り')) console.log(`  ${row.number}番 ${row.field}: ${row.historical} → 期待 ${row.expected} / 出力 ${row.plain.output}`);
  const output = process.argv[2];
  if (output) writeFileSync(output, `\uFEFF${toTsv(rows)}`, 'utf8');
}
