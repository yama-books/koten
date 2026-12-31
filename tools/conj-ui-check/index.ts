// 活用ノートの画面試験（conj/HANDOFF.md §60・§61）。組ごとに別の画面を開くので、並行に走らせる。
// 使い方: npm run check:conj-ui -- [--webkit] [--only=marks,controls]
import { chromium, webkit } from 'playwright';
import { createContext, startServer, type Group } from './harness.ts';
import { answer } from './answer.ts';
import { bar } from './bar.ts';
import { cards } from './cards.ts';
import { controls } from './controls.ts';
import { fixes } from './fixes.ts';
import { install } from './install.ts';
import { levels } from './levels.ts';
import { marks } from './marks.ts';
import { motion } from './motion.ts';
import { record } from './record.ts';
import { session } from './session.ts';
import { settings } from './settings.ts';

const groups: Record<string, Group> = { answer, marks, controls, motion, fixes, bar, install, levels, settings, session, record, cards };

const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice('--only='.length).split(',').filter(Boolean);
const unknown = only?.filter((name) => !groups[name]) ?? [];
if (unknown.length || only?.length === 0) {
  console.error(`check:conj-ui: 組がありません: ${unknown.join(', ') || '（指定なし）'}（${Object.keys(groups).join(' ')}）`);
  process.exit(1);
}
const names = only ?? Object.keys(groups);
const started = Date.now();
const { server, origin } = await startServer();
const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch({ headless: true });
let failed = 0;
try {
  await Promise.all(names.map(async (name) => {
    const context = createContext(browser, origin);
    try {
      await groups[name](context);
      if (context.pageErrors.length) throw new Error(`ページのエラー: ${context.pageErrors.join(' | ')}`);
      console.log(`check:conj-ui: ${name} 合格`);
    } catch (error) {
      failed += 1;
      console.log(`check:conj-ui: ${name} 不合格\n${error instanceof Error ? error.stack : String(error)}`);
    }
  }));
} finally {
  await browser.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
console.log(`check:conj-ui: ${names.length} 組、不合格 ${failed} 組、${((Date.now() - started) / 1000).toFixed(1)} 秒`);
if (failed) process.exitCode = 1;
