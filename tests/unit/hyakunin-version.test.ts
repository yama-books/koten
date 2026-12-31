import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appConfig } from '../../packages/shared/src/app-config.ts';

test('版の番号は、アプリ・README の「版」の行・「版のあゆみ」の最後の行でそろっている', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  assert.match(appConfig.appVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(/^- 版: \*\*(.+?)\*\*/m.exec(readme)?.[1], appConfig.appVersion);
  const rows = [...readme.slice(readme.indexOf('## 版のあゆみ')).matchAll(/^\| (\d+(?:\.\d+)+) \|/gm)].map((row) => row[1]!);
  // 表では、直しだけの版でなければ末尾の .0 を省く。
  assert.equal(rows.at(-1)!.split('.').length === 2 ? rows.at(-1) + '.0' : rows.at(-1), appConfig.appVersion);
});
