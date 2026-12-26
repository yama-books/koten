import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync('vintage-kana/detail.html', 'utf8');

test('vintage-kana: ホーム画面に追加する手順を、押す場所の画像つきで用意する', () => {
  assert.match(html, /<details id="installSteps" class="installSteps" hidden><summary>やり方を見る<\/summary><ol id="installStepsList"><\/ol><\/details>/);
  for (const step of ['左上の共有ボタンを押します。', 'このボタンを押します。見えないときは、「…」を押すと「共有」があります。', '出てきた画面で「表示を増やす」を押します。',
    '下へ動かして、「ホーム画面に追加」を押します。', 'Chrome の右上の「︙」を押します。']) assert.ok(html.includes(step), step);
  // Every picture the steps name is in the folder that is published with the page.
  const pictures = [...html.matchAll(/"(install-steps\/[\w-]+\.webp)"/g)].map((m) => m[1]);
  assert.equal(new Set(pictures).size, 5);
  for (const picture of pictures) assert.ok(existsSync(`vintage-kana/${picture}`), picture);
  // The browser's own install button wins; there are no steps beside it.
  assert.match(html, /actionBtn\.hidden=false;\n\s*renderInstallSteps\(false\);/);
});
