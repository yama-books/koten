import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 札画像を出すビルド（VITE_HYAKUNIN_KARUTA_IMAGES=1）では、配置済みの 100 枚を先に検査する。
 * 欠け・寸法違い・校正前の 70／92 番が残っていればビルドを止める（旧画像への退行の防止）。
 */
const images = process.env.VITE_HYAKUNIN_KARUTA_IMAGES === '1';
const preview = process.env.VITE_HYAKUNIN_KARUTA_PREVIEW === '1';
/** かるたを公開版で出すビルド（2026-12-04 利用者指示。札画像は使用・改変・商用利用が許された画像）。 */
const release = process.env.VITE_HYAKUNIN_KARUTA_RELEASE === '1';
const publicDir = fileURLToPath(new URL('./public/', import.meta.url));
const publicAssets = ['404.html', 'app-icon-hyakunin-180.png', 'manifest.webmanifest', 'fonts', 'licenses'];
/** CPU の花の猫 1500 枚。画面のコードに名前を持たせないよう、ハッシュなしの固定パスへ写す（player-cat.ts）。 */
const flowerCoats = dirname(fileURLToPath(new URL('../../assets/mascot/flower-coats/p01-f01.webp', import.meta.url)));

const cardAssetCheck: Plugin = {
  name: 'hyakunin-card-asset-check',
  apply: 'build' as const,
  buildStart() {
    if (!images) return;
    if (!preview && !release) throw new Error('Karuta card images require the karuta build.');
    execFileSync(process.execPath, [fileURLToPath(new URL('../../tools/hyakunin-card-preview/check-assets.mjs', import.meta.url))], { stdio: 'inherit' });
  },
};

const copyPublicAssets: Plugin = {
  name: 'hyakunin-copy-public-assets',
  apply: 'build',
  writeBundle({ dir }) {
    if (!dir) throw new Error('Hyakunin requires a build output directory.');
    for (const path of publicAssets) cpSync(join(publicDir, path), join(dir, path), { recursive: true });
    cpSync(flowerCoats, join(dir, 'mascot/flower-coats'), { recursive: true, filter: (from) => !from.endsWith('.md') });
    if (images && (preview || release)) {
      for (let number = 1; number <= 100; number++) {
        const card = `karuta/f1s1_${String(number).padStart(3, '0')}.jpg`;
        cpSync(join(publicDir, card), join(dir, card));
      }
    }
  },
};

/**
 * 最初の表示を通信の遅い所でも早く出す（2026-12-29 利用者指示）。
 *
 * 1. CSS を head から外す。head の CSS は届くまで何も描かせず、HTML に入れた起動画面まで真っ白にしていた。
 * 2. CSS の 8 割を占めるフォントの定義を別のファイルに分け、画面を出すのに待たないようにする。
 * 3. 歌のデータを、アプリ本体と並行して読み始める。
 * 4. 2 回目からの起動に使う常駐処理（sw.js）へ、この版のファイル一覧を書き込む。
 */
const firstPaint: Plugin = {
  name: 'hyakunin-first-paint',
  apply: 'build',
  enforce: 'post',
  writeBundle({ dir }) {
    if (!dir) throw new Error('Hyakunin requires a build output directory.');
    const read = (file: string) => readFileSync(join(dir, file), 'utf8');
    const page = read('index.html');
    const links = [...page.matchAll(/\s*<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
    const entry = page.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1];
    const assets = readdirSync(join(dir, 'assets'));
    const poems = assets.find((name) => /^poems-.*\.json$/.test(name));
    if (links.length !== 1 || !entry || !poems) throw new Error('first-paint: index.html の形が想定と違います。');
    const [tag, appHref] = links[0]!;
    const base = appHref.slice(0, appHref.lastIndexOf('/') + 1);
    const appFile = `assets/${appHref.slice(base.length)}`;
    const faces: string[] = [];
    const appCss = read(appFile).replace(/@font-face\s*\{[^}]*\}/g, (face) => { faces.push(face); return ''; });
    if (faces.length === 0) throw new Error('first-paint: フォントの定義が見つかりません。');
    const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 10);
    const fontsName = `fonts-${hash(faces.join(''))}.css`;
    writeFileSync(join(dir, appFile), appCss);
    writeFileSync(join(dir, 'assets', fontsName), faces.join(''));
    const styles = JSON.stringify({ app: appHref });
    // print 用として置き、届いたら有効にする（描画を止めない）。
    // **活用ノート（conj/adjv-runtime-adapter.js）は、この HTML の stylesheet からフォントの定義を借りている。** link の形を残すこと。
    const fontsLink = `<link rel="stylesheet" href="${base}${fontsName}" media="print" onload="this.media='all'">`;
    const html = page.replace(tag, `${fontsLink}<link rel="preload" as="fetch" crossorigin href="${base}${poems}"><script>window.hyakuninStyles=${styles}</script>`);
    writeFileSync(join(dir, 'index.html'), html);
    const files = readdirSync(join(dir, 'assets')).filter((name) => /\.(js|css|json)$/.test(name)).sort().map((name) => `assets/${name}`);
    const worker = readFileSync(fileURLToPath(new URL('./sw-template.js', import.meta.url)), 'utf8');
    const version = hash(worker + html + files.map((file) => file + hash(read(file))).join());
    writeFileSync(join(dir, 'sw.js'), worker.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)).replace('__ENTRY__', entry));
  },
};

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/100/',
  build: { copyPublicDir: false },
  plugins: [preact(), cardAssetCheck, copyPublicAssets, firstPaint],
});
