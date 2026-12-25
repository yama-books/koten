import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { execFileSync } from 'node:child_process';
import { cpSync } from 'node:fs';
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

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/100/',
  build: { copyPublicDir: false },
  plugins: [preact(), cardAssetCheck, copyPublicAssets],
});
