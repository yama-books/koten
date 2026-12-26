import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { KanazukaiManifest } from '../../../packages/kanazukai/src/data/schema.ts';
import { emit, outputFiles } from '../emit.ts';
import { sourceHashes } from '../hash.ts';
import { paths } from '../paths.ts';
import { compileWords, parseRuleTable, parseWordTable } from './compile.ts';

export const KANAZUKAI_DATA_VERSION = 1;
export const kanazukaiPaths = {
  words: path.join(paths.root, '仮名遣い語彙_一次データ.md'),
  rules: path.join(paths.root, '仮名遣い規則_一次データ.md'),
  generated: path.join(paths.root, 'packages', 'kanazukai', 'src', 'data', 'generated'),
};

export function buildKanazukaiData() {
  const words = compileWords(parseWordTable(readFileSync(kanazukaiPaths.words, 'utf8')));
  const rules = parseRuleTable(readFileSync(kanazukaiPaths.rules, 'utf8'));
  const manifest: KanazukaiManifest = {
    dataVersion: KANAZUKAI_DATA_VERSION,
    sourceHashes: sourceHashes([kanazukaiPaths.words, kanazukaiPaths.rules]),
    counts: {
      words: words.length,
      confirmed: words.filter(({ status }) => status === '照合済み').length,
      unchanged: words.filter(({ historical, modern }) => historical === modern).length,
      rules: rules.length,
    },
  };
  return { words, rules, manifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = buildKanazukaiData();
  if (process.argv.includes('--check')) {
    const stale = outputFiles(kanazukaiPaths.generated, data).filter(({ file, content }) => !existsSync(file) || readFileSync(file, 'utf8') !== content);
    if (stale.length > 0) throw new Error(`仮名遣いの生成物が正本と合いません。npm run data:build を実行してください: ${stale.map(({ file }) => path.basename(file)).join('、')}`);
  } else emit(kanazukaiPaths.generated, data);
  console.log(`仮名遣い: ${data.manifest.counts.words}語（照合済み ${data.manifest.counts.confirmed}語、語形が変わらない語 ${data.manifest.counts.unchanged}語）、規則 ${data.manifest.counts.rules}件`);
}
