import { convertHistoricalKana } from '../../../packages/kanazukai/src/domain/converter.ts';
import type { ProtectedRange, RuleContext } from '../../../packages/kanazukai/src/domain/rule-context.ts';
import { KANAZUKAI_RULES, type KanazukaiRuleId } from '../../../packages/kanazukai/src/domain/rules.v1.ts';
import type { RuleRecord, Word, WordCategory, WordStatus } from '../../../packages/kanazukai/src/data/schema.ts';

const WORD_COLUMNS = ['id', '歴史的仮名遣い', '現代仮名遣い', '許容正解', '漢字', '語義', '適用規則', '難度', '分類', '混同注意', '変換の指定', '読み替えない理由', '小さくする理由', '確認状態', '典拠'] as const;
const CATEGORIES: readonly string[] = ['日常語', '入試重要古語', '百人一首由来'];
const STATUSES: readonly string[] = ['未確認', '照合済み', '要再確認'];
const RULE_IDS = new Set<string>(KANAZUKAI_RULES.map(({ ruleId }) => ruleId));

type Row = Readonly<Record<(typeof WORD_COLUMNS)[number], string>>;

const cellsOf = (line: string): string[] => line.split('|').slice(1, -1).map((cell) => cell.trim());

export function parseWordTable(markdown: string): Row[] {
  const lines = markdown.split(/\r?\n/).filter((line) => line.startsWith('|'));
  const header = lines.findIndex((line) => cellsOf(line)[0] === 'id');
  if (header < 0 || cellsOf(lines[header]!).join('|') !== WORD_COLUMNS.join('|')) throw new Error('語彙表: 列の名前か順序が違います。');
  return lines.slice(header + 2).map((line) => {
    const cells = cellsOf(line);
    if (cells.length !== WORD_COLUMNS.length) throw new Error(`語彙表: 列の数が違います: ${line}`);
    return Object.fromEntries(WORD_COLUMNS.map((column, index) => [column, cells[index]!])) as Row;
  });
}

export function parseRuleTable(markdown: string): RuleRecord[] {
  const scopes: Record<string, RuleRecord['scope']> = { '○': 'word', 句のみ: 'phrase', '×': 'record' };
  return markdown.split(/\r?\n/).filter((line) => /^\| `[^`]+` \| [`—]/.test(line) && cellsOf(line).length === 9).map((line) => {
    const cells = cellsOf(line);
    const ruleId = cells[0]!.replaceAll('`', '');
    const scope = scopes[cells[4]!];
    const reviewStatus = cells[8]!.replaceAll(/[`"]/g, '');
    if (!RULE_IDS.has(ruleId) || !scope || (reviewStatus !== 'pending' && reviewStatus !== 'human-confirmed')) throw new Error(`規則表: ${ruleId} を読み取れません。`);
    return { ruleId: ruleId as KanazukaiRuleId, scope, reviewStatus };
  });
}

/** 適用規則と「変換の指定」から、変換器へ渡す文脈を組み立てる。文字列からの推測はしない。 */
export function contextFor(historical: string, rules: readonly KanazukaiRuleId[], directives: string): RuleContext {
  const positionsOf = (characters: string): number[] => [...historical].flatMap((character, index) => (characters.includes(character) ? [index] : []));
  const directed: Record<string, number[]> = { 'H1-b': [], 小書きなし: [], 促音: [] };
  for (const directive of directives.split('、').filter(Boolean)) {
    const [, kind, position] = /^(H1-b|小書きなし|促音)@(\d+)$/.exec(directive) ?? [];
    const index = Number(position) - 1;
    if (!kind || index < 0 || index >= historical.length) throw new Error(`${historical}: 変換の指定「${directive}」を読み取れません。`);
    directed[kind]!.push(index);
  }
  if (rules.includes('H1-b') !== (directed['H1-b']!.length > 0)) throw new Error(`${historical}: H1-b には位置の指定が要ります。`);
  const ranges = (starts: readonly number[], length: number): ProtectedRange[] => starts.map((start) => ({ start, end: start + length }));
  const kwa = [...historical.matchAll(/[くぐ]わ/g)].map(({ index }) => index);
  return {
    ...(rules.includes('H1-a') ? { h1WordInitialPositions: [0] } : {}),
    ...(directed['H1-b']!.length ? { h1CompoundInitialPositions: directed['H1-b'] } : {}),
    ...(rules.includes('D1-a') ? { d1ExceptionRanges: ranges(positionsOf('ぢづ'), 1) } : {}),
    ...(rules.includes('K1') ? { k1Ranges: ranges(kwa, 2) } : {}),
    ...(rules.includes('N1') ? { n1Positions: positionsOf('む') } : {}),
    ...(directed['小書きなし']!.length ? { s1ExcludedPositions: directed['小書きなし'] } : {}),
    ...(directed['促音']!.length ? { s1SokuonPositions: directed['促音'] } : {}),
  };
}

/** 直しそうに見えるのに、そのまま残す字。この字がある語には、理由の注記が必ず要る。 */
export function keptLetters(historical: string, context: RuleContext): string[] {
  // 小書きの規則を説明する語では、大きいまま残る字も「小さくするのか」と迷わせる（しやうぐわつ の「つ」）。
  const letters = `はひふへほぢづゐゑをむ${rulesInUse(historical, context).includes('S1') ? 'やゆよつ' : ''}`;
  const kept = convertHistoricalKana(historical, context).segments
    .flatMap((segment) => (segment.historical === segment.modern ? [...segment.historical].filter((letter) => letters.includes(letter)) : []));
  return [...new Set([...kept, ...(context.s1ExcludedPositions ?? []).map((position) => historical[position]!)])];
}

/** 変換器が実際に使った規則。L2・L3 に伴う小書きは長音の規則に含め、S1 には数えない。 */
export function rulesInUse(historical: string, context: RuleContext): KanazukaiRuleId[] {
  const applied = convertHistoricalKana(historical, context).appliedRules;
  const ownSmallKana = convertHistoricalKana(historical, context, { disabledRules: ['L2', 'L3'] }).appliedRules.includes('S1');
  return applied.filter((ruleId) => ruleId !== 'L4' && (ruleId !== 'S1' || ownSmallKana));
}

export function compileWords(rows: readonly Row[]): Word[] {
  const ids = new Set<string>();
  const forms = new Set<string>();
  return rows.flatMap((row) => {
    const { id, 歴史的仮名遣い: historical, 現代仮名遣い: modern, 確認状態: status } = row;
    const fail = (message: string): never => { throw new Error(`${id} ${historical}: ${message}`); };
    if (!/^k\d{4}$/.test(id) || ids.has(id)) fail('id の形式が違うか、重複しています。');
    if (forms.has(historical)) fail('同じ語が2回あります。');
    ids.add(id); forms.add(historical);
    if (!/^[ぁ-ゖ]+$/.test(historical) || !/^[ぁ-ゖ]+$/.test(modern)) fail('語形はひらがなだけで書いてください。');
    if (!row.語義 || !row.典拠) fail('語義と典拠が要ります。');
    if (!CATEGORIES.includes(row.分類)) fail(`分類「${row.分類}」は使えません。`);
    if (!STATUSES.includes(status)) fail(`確認状態「${status}」は使えません。`);
    const rules = row.適用規則.split(',').map((rule) => rule.trim()) as KanazukaiRuleId[];
    if (rules.some((rule) => !RULE_IDS.has(rule)) || new Set(rules).size !== rules.length) fail('適用規則に知らない規則か重複があります。');
    if (row.難度 !== (rules.length === 1 ? '単独' : '複合')) fail('難度が適用規則の数と合いません。');
    if (rules.includes('H1-a') !== /^[はひふへほ]/.test(historical)) fail('語頭がハ行の語にだけ H1-a を付けてください。');
    const context = contextFor(historical, rules, row.変換の指定);
    const output = convertHistoricalKana(historical, context).output;
    if (output !== modern) fail(`変換器の出力「${output}」が現代仮名遣い「${modern}」と違います。`);
    const used = rulesInUse(historical, context);
    if ([...used].sort().join() !== [...rules].sort().join()) fail(`適用規則が変換器と違います（変換器: ${used.join(', ')}）。`);
    const kept = keptLetters(historical, context);
    const keepNote = row.読み替えない理由;
    for (const letter of kept) if (!keepNote.includes(`「${letter}」`)) fail(`「${letter}」を直さない理由が要ります（読み替えない理由）。`);
    if (keepNote && kept.length === 0) fail('直さない字がないのに、読み替えない理由があります。');
    const sokuonNote = row.小さくする理由;
    if (modern.includes('っ') && !sokuonNote.includes('「っ」')) fail('小さい「っ」に直す理由が要ります（小さくする理由）。');
    if (sokuonNote && !modern.includes('っ')) fail('小さい「っ」に直さないのに、小さくする理由があります。');
    if (status === '要再確認') return [];
    return [{
      id, historical, modern, accepted: row.許容正解 ? row.許容正解.split('、') : [], kanji: row.漢字 || null, gloss: row.語義, keepNote: keepNote || null, sokuonNote: sokuonNote || null,
      rules, category: row.分類 as WordCategory, status: status as WordStatus, context,
    }];
  });
}
