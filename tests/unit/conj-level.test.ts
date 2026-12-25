import test from 'node:test';
import assert from 'node:assert/strict';
import '../../conj/conj-range.js';
import '../../conj/conj-level.js';
import * as engine from '../../conj/conj-quiz-engine.mjs';
import * as adapter from '../../conj/conj-quiz-adapter.mjs';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../../conj/index.html',import.meta.url),'utf8');
const items=new Function(html.match(/const F=a=>a;[\s\S]*?\n\];/)![0]+';return items;')();

const level=(globalThis as any).ConjLevel;
const ok=(quizMode='type',partOfSpeech='動詞')=>({quizMode,partOfSpeech,correct:true,maxHintLevel:0});
const R=(event:object,count:number)=>Array.from({length:count},()=>({...event}));
const quiz=(mode:string,group:string,events:object[])=>level.quizLevel(mode,group,{events},engine.quizMasteryStage);
const remaining=(events:object[],now:number,mode='type')=>level.remaining(mode,'yogen',{events},now,engine.quizMasteryStage);
const storageWith=(value:string|null)=>({getItem:(key:string)=>key==='conjLevels'?value:null,setItem(){throw new Error('quota');}});

test('level: 判別のレベルは、そのモードと用言・助動詞ごとの記録だけで決まる',()=>{
  assert.equal(quiz('type','yogen',R(ok('type','動詞'),20)),4);
  assert.equal(quiz('type','yogen',R(ok('type','動詞'),28)),5);
  assert.equal(quiz('type','yogen',R(ok('type','動詞'),38)),6);
  assert.equal(quiz('form','yogen',R(ok('form','動詞'),60)),6,'どのモードも6段まで');
  assert.equal(quiz('lemma','aux',R(ok('lemma','助動詞'),20)),4);
  assert.equal(quiz('type','aux',R(ok('type','動詞'),20)),1,'動詞の正解は助動詞のレベルを上げない');
  assert.equal(quiz('type','yogen',R(ok('type','形容詞'),10)),3,'形容詞も用言に入る');
  assert.equal(quiz('type','yogen',[]),1);
});
test('level: 次のレベルまでの最短の問題数は、実際の判定に正解を足して数える',()=>{
  assert.equal(remaining([],1),5);
  assert.equal(remaining(R(ok(),3),1),2);
  assert.equal(remaining(R(ok(),5),2),5);
  assert.equal(remaining(R(ok(),10),3),8);
  assert.equal(remaining(R(ok(),18),4),10);
  assert.equal(remaining(R(ok(),28),5),10);
  assert.equal(remaining(R(ok('form'),38),6,'form'),null,'最高のレベル');
  assert.equal(remaining(R({...ok(),maxHintLevel:1},8),1),3,'ヒントを見た正解は数えない');
});
test('level: 到達レベルは上がるだけ。初めて作るときは案内しない',()=>{
  const first=level.raise(null,{table:{yogen:4}});
  assert.deepEqual(first.ups,[]);
  assert.equal(first.reached.table.yogen,4);
  assert.equal(first.reached.lemma.aux,1);
  const next=level.raise(first.reached,{table:{yogen:2,aux:3}});
  assert.equal(next.reached.table.yogen,4);
  assert.deepEqual(next.ups,[{mode:'table',group:'aux',from:1,to:3}]);
  assert.equal(first.reached.table.aux,1,'渡した値を書き換えない');
  assert.deepEqual(level.raise(next.reached,{table:{yogen:4,aux:3}}).ups,[],'同じ案内は二度出ない');
});
test('level: 保存がない・壊れている・書けないときも止まらない',()=>{
  assert.equal(level.load(storageWith(null)),null);
  assert.equal(level.load(storageWith('{bad')),null);
  assert.equal(level.load(storageWith('{"version":1,"reached":{"form":{"aux":3}}}')),null);
  assert.equal(level.load({getItem(){throw new Error('blocked');}}),null);
  assert.equal(level.load(storageWith('{"version":2,"reached":{"form":{"aux":99}}}')).form.aux,6);
  assert.equal(level.load(storageWith('{"version":2,"reached":{"form":{"aux":"x"}}}')).form.aux,1);
  const levels=level.raise(null,{type:{aux:2}}).reached;
  assert.equal(level.save(storageWith(null),levels),false);
  let saved='';
  assert.equal(level.save({setItem:(_key:string,value:string)=>{saved=value;}},levels),true);
  assert.deepEqual(level.load(storageWith(saved)),levels);
});
test('level: 活用表の次のレベルまでの割合',()=>{
  assert.ok(Math.abs(level.tableProgress(.5,4)-.125)<1e-9);
  assert.equal(level.tableProgress(.95,6),null);
  assert.equal(level.tableProgress(.1,3),0,'到達レベルより今の値が低いとき');
  assert.equal(level.tableProgress(.7,3),1);
});
test('level: 段の数と、レベルが上がると変わることの一言',()=>{
  assert.deepEqual(level.MAX,{table:6,form:6,type:6,lemma:6});
  assert.equal(level.describe('table','yogen'),'レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類が表示されません。');
  assert.equal(level.describe('table','aux'),'レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類と接続が表示されません。');
  assert.equal(level.describe('type','yogen'),'レベルが上がるほど、出る活用の種類と選択肢が増えます。レベル4からは、動詞の行も答えます。');
  // レベルアップの案内は、いま変わることだけ。活用の種類が消えるのは5に上がるとき1度だけ。
  const news=(from:number,to:number,group='yogen')=>level.describeUp({mode:'table',group,from,to});
  for(const [from,to] of [[1,2],[2,3],[3,4],[5,6]]) assert.equal(news(from,to),'レベルが上がるほど、空欄が増えます。',`${from}→${to}`);
  for(const [from,to] of [[4,5],[3,6]]) assert.equal(news(from,to),'次からは、活用の種類も表示されなくなります。',`${from}→${to}`);
  assert.equal(news(4,5,'aux'),'次からは、活用の種類と接続も表示されなくなります。');
  assert.equal(level.describeUp({mode:'type',group:'aux',from:1,to:2}),level.describe('type','aux'));
  // 活用形は、上がった先のレベルで増えるものを書く。
  const formNews=[2,3,4,5,6].map(to=>level.describeUp({mode:'form',group:'yogen',from:to-1,to}));
  assert.equal(new Set(formNews).size,5);
  assert.ok(formNews.every((text:string)=>/^次からは、.+。$/u.test(text)));
  // 選択肢は、そのレベルまでに出る活用の種類。レベルが上がって減ることはない。
  const master=adapter.masterFromItems(items);
  const count=(kind:string,partOfSpeech:string,at:number)=>engine.buildTypeChoices({example:{partOfSpeech,conjugationType:kind},masterEntries:master,level:at,rng:()=>.5}).length;
  const counts=(kind:string,partOfSpeech:string)=>[1,2,3,4,5,6].map(at=>count(kind,partOfSpeech,at));
  const verbs=counts('カ行四段活用','動詞');
  assert.deepEqual(verbs.slice(0,5),[3,5,9,9,11]);
  assert.ok(verbs[5]>11);
  assert.deepEqual(counts('四段型','助動詞'),[3,4,5,7,9,9]);
  for(const [kind,partOfSpeech] of [['ク活用','形容詞'],['ナリ活用','形容動詞']]){
    const small=counts(kind,partOfSpeech);
    assert.deepEqual(small.slice(0,4),[2,2,2,2],kind);
    assert.ok(small[4]>2 && small[5]>small[4],kind);
  }
  assert.equal(count('カ行変格活用','動詞',1),9,'範囲を狭めて先の種類が出たときは、その種類が出るレベルの選択肢にする');
  assert.equal(level.groupOf('形容動詞'),'yogen');
  assert.equal(level.groupOf({pos:'aux'}),'aux');
  assert.equal(level.groupOf({partOfSpeech:'助動詞'}),'aux');
  assert.equal(level.groupOf(undefined),'yogen');
});
