import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards, uniquePrefixLength } from '../../packages/hyakunin/src/karuta/engine.ts';
import { readerKana } from '../../packages/hyakunin/src/karuta/reader-pronunciation.ts';
const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url),'utf8')));
const cards = makeCards(poems);
const segmenter = new Intl.Segmenter('ja',{granularity:'grapheme'});
const units=(s:string)=>[...segmenter.segment(s.normalize('NFC'))].map(v=>v.segment);
const cases = [
  [51,1,'えやはいぶきの'],
  [58,4,'わすれやはする'],
  [86,1,'つきやはものを'],
] as const;
test('rhetorical particles retain modern written kana',()=>{
  for(const [no,index,written] of cases){
    const poem=poems.find(p=>p.cardNo===no)!;
    const card=cards.find(c=>c.poem.cardNo===no)!;
    assert.equal(poem.reading.modern.ku[index],written);
    assert.equal([...card.lines,...card.lowerLines][index].join(''),written);
  }
});
test('all 100 readers preserve modern kana and existing comparison boundaries',()=>{
  assert.equal(poems.length,100);
  const prior=poems.map(poem=>{
    const reading=poem.reading.modern.ku.slice(0,3).flatMap(units);
    if(poem.poemId==='p044') reading[1]='お';
    return reading;
  });
  for(const [i,card] of cards.entries()){
    const poem=poems[i];
    assert.deepEqual(card.reading,prior[i]);
    assert.equal(card.length,uniquePrefixLength(prior[i],prior.filter((_,j)=>i!==j)));
    assert.equal(card.prefix,poem.reading.modern.ku.slice(0,3).flatMap(units).slice(0,card.length).join(''));
    assert.deepEqual([...card.lines,...card.lowerLines].map(line=>line.join('')),poem.reading.modern.ku);
    assert.equal(card.lowerLength,poem.reading.modern.ku.slice(3).flatMap(units).length);
  }
});
test('display copy preserves particles and does not mutate the source',()=>{
  const source=Object.freeze(['やは','ひとを','みやこへ']);
  const shown=readerKana(source);
  assert.deepEqual(shown,source);
  assert.notEqual(shown,source);
});
