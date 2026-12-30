import assert from 'node:assert/strict';
import test from 'node:test';
import { characters } from '../../packages/hyakunin/src/karuta/cpu/character.ts';
import { splitName, splitPhrases } from '../../packages/hyakunin/src/karuta/phrase-breaks.ts';

test('text is cut between phrases, never inside a word, and nothing is lost', () => {
  for (const [text, expected] of [
    ['席を押すと、入る人が替わります。', '席を|押すと、|入る|人が|替わります。'],
    ['勝つと★1つ、引き分けは半分。週に15戦まで数えます。', '勝つと|★1つ、|引き分けは|半分。|週に|15戦まで|数えます。'],
    ['強い相手に勝つほど、上の位に進みます。大臣になれるのは、人間に勝った人だけです。', '強い|相手に|勝つほど、|上の|位に|進みます。|大臣になれるのは、|人間に|勝った|人だけです。'],
    ['札が並んだら、全員が「準備できました」を押す', '札が|並んだら、|全員が|「準備できました」を|押す'],
    ['合言葉（6桁の数字）', '合言葉|（6桁の|数字）'],
    ['CPU と対戦する', 'CPU と|対戦する'],
    ['決まり字のあと少しして取ります', '決まり字のあと|少しして|取ります'],
    ['お手つき', 'お手つき'],
    ['相手が見つからないときは、★がほかの人に見えます', '相手が|見つからない|ときは、|★が|ほかの|人に|見えます'],
  ]) {
    assert.equal(splitPhrases(text!).join('|'), expected);
    assert.equal(splitPhrases(text!).join(''), text);
  }
});

test('a name is cut after の or once near its middle', () => {
  assert.deepEqual(splitName('秋の夕暮れの松葉'), ['秋の', '夕暮れの', '松葉']);
  assert.deepEqual(splitName('大山まよい丸'), ['大山', 'まよい丸']);
  assert.deepEqual(splitName('きりんさん'), ['きりんさん']);
  for (const { n } of characters) assert.equal(splitName(n).join(''), n);
});
