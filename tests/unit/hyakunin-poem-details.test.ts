import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { closestFriends, groupedKimariji, writtenKimariji } from '../../packages/hyakunin/src/karuta/friend-poem-details.ts';

const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')));
const cards = makeCards(poems);
const card = (no: number) => cards[no - 1];
const nos = (no: number) => closestFriends(card(no)).map(item => item.poem.cardNo);

test('all 100 written prefixes preserve canonical text and group kanji ruby', () => {
  let rubyCards = 0;
  for (const item of cards) {
    const lines = groupedKimariji(item);
    assert.deepEqual(lines.map(line => (line.ruby?.base ?? line.marked) + line.rest), item.poem.ku.slice(0, 3));
    assert.ok(lines.some(line => line.marked || line.partial));
    if (lines.some(line => line.ruby)) rubyCards++;
    let remaining = item.length;
    for (const [i, line] of lines.entries()) {
      const count = Math.min(remaining, item.lines[i].length);
      remaining -= count;
      assert.equal(!!line.ruby, /\p{Script=Han}/u.test(line.marked + (line.partial?.glyph ?? '')));
      if (line.ruby) {
        assert.equal(line.ruby.highlighted, item.lines[i].slice(0, count).join(''));
        assert.equal(line.ruby.highlighted + line.ruby.tail, item.lines[i].slice(0, count + line.ruby.tail.length).join(''));
      }
    }
  }
  assert.equal(rubyCards, 60);
});
test('group ruby marks akika continuously and keeps ze unmarked', () => {
  assert.deepEqual(groupedKimariji(card(79))[0].ruby, { base: '秋風', highlighted: 'あきか', tail: 'ぜ' });
  assert.deepEqual(groupedKimariji(card(1))[0].ruby, { base: '秋の', highlighted: 'あきの', tail: '' });
  assert.deepEqual(groupedKimariji(card(4))[0].ruby, { base: '田子', highlighted: 'たご', tail: '' });
  assert.deepEqual(groupedKimariji(card(15))[1].ruby, { base: '春', highlighted: 'は', tail: 'る' });
  assert.equal(groupedKimariji(card(18))[0].ruby, undefined);
  assert.equal(groupedKimariji(card(18))[0].marked, 'す');
});
test('friends use the whole normalized deck and exclude self', () => {
  for (const [no, expected] of [[1,[79]],[18,[]],[11,[76]],[15,[50]],[31,[64]],[39,[31,64]],[44,[60,95]],[79,[1]]] as const) assert.deepEqual(nos(no),expected);
  assert.ok(cards.every(item => !closestFriends(item).some(friend => friend.poem.poemId === item.poem.poemId)));
});
test('a changed prefix does not produce an incorrect ruby', () => {
  const altered = { ...card(1), prefix: 'あ' };
  assert.ok(writtenKimariji(altered).every(line => !line.marked && !line.partial));
  assert.ok(groupedKimariji(altered).every(line => !line.ruby));
});
