// Local, non-publishing preflight. No download/copy or repository changes.
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
// 校正済みの札（修復納品 chatgpt/hyakunin-torifuda-repair-20261129 @ b450859、REPAIR-DELIVERY-20261129.md）。
// 70番「いつくもおなし」→「いつこもおなし」、92番「かはく」→「かわく」。旧画像（公式2020年版の原本）へ戻ったら止める。
const corrected = {
  'f1s1_070.jpg': 'df4d0b9bbb050e32350c06b510fbf99028da2f32372acb7ea86b4885bda7b29f',
  'f1s1_092.jpg': '1b9ad6d512d4f86470b7f9a3a59d9a4e4a56e5469a744d1ced20add16cc106f4',
};
const folder = process.argv[2] ? resolve(process.argv[2])
  : fileURLToPath(new URL('../../packages/hyakunin/public/karuta/', import.meta.url));
// The same expected dimensions as prepareCards(). Do not infer usage rights.
function jpegSize(bytes) {
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) break;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length >= 7)
      return { height: bytes.readUInt16BE(offset + 3), width: bytes.readUInt16BE(offset + 5) };
    offset += length;
  }
  throw Error('JPEG frame header missing');
}
const failures = [];
for (let i = 1; i <= 100; i++) {
  const name = 'f1s1_' + String(i).padStart(3, '0') + '.jpg';
  try {
    const path = resolve(folder, name);
    if (!(await stat(path)).isFile()) throw Error('not a file');
    const bytes = await readFile(path);
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw Error('not JPEG');
    const { width, height } = jpegSize(bytes);
    if (width !== 195 || height !== 265) throw Error('unexpected dimensions: ' + width + 'x' + height);
    if (corrected[name] && createHash('sha256').update(bytes).digest('hex') !== corrected[name]) throw Error('校正前の画像です（修正版に差し替える）');
  } catch (error) { failures.push(name + ': ' + error.message); }
}
if (failures.length) {
  console.error('札画像未確認: ' + failures.length + '/100\n' + failures.join('\n'));
  console.error('既存の許諾済みローカル資産の場所と確認版のpublicDirを照合してください。');
  process.exitCode = 1;
} else console.log('札画像の存在・JPEG署名・195x265寸法・校正済み2枚のハッシュ: 100/100。画像内容・許諾・HTTP配信は別確認。');
