import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

/**
 * 通信の遅い所でも、起動画面を先に出す（2026-12-29 利用者指示。百人一首の first-paint と同じ考え方）。
 * CSS を head から外して起動画面のあとに読み、CSS の大半を占めるフォントの定義は別のファイルに分けて待たない。
 */
const firstPaint: Plugin = {
  name: 'kanazukai-first-paint',
  apply: 'build',
  enforce: 'post',
  writeBundle({ dir }) {
    if (!dir) throw new Error('Kanazukai requires a build output directory.');
    const page = readFileSync(join(dir, 'index.html'), 'utf8');
    const links = [...page.matchAll(/\s*<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
    if (links.length !== 1) throw new Error(`first-paint: CSS が ${links.length} 本あります（想定は1本）。`);
    const [tag, appHref] = links[0]!;
    const base = appHref!.slice(0, appHref!.lastIndexOf('/') + 1);
    const appFile = join(dir, 'assets', appHref!.slice(base.length));
    const faces: string[] = [];
    const appCss = readFileSync(appFile, 'utf8').replace(/@font-face\s*\{[^}]*\}/g, (face) => { faces.push(face); return ''; });
    if (faces.length === 0) throw new Error('first-paint: フォントの定義が見つかりません。');
    const fonts = faces.join('');
    const fontsName = `fonts-${createHash('sha256').update(fonts).digest('hex').slice(0, 10)}.css`;
    writeFileSync(appFile, appCss);
    writeFileSync(join(dir, 'assets', fontsName), fonts);
    const styles = JSON.stringify({ app: appHref });
    // print 用として置き、届いたら有効にする（描画を止めない）。
    const fontsLink = `<link rel="stylesheet" href="${base}${fontsName}" media="print" onload="this.media='all'">`;
    writeFileSync(join(dir, 'index.html'), page.replace(tag, `${fontsLink}<script>window.kanaStyles=${styles}</script>`));
  },
};

export default defineConfig({ base: process.env.VITE_BASE_PATH ?? '/kana/', plugins: [preact(), firstPaint] });
