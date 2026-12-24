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
  assert.equal(quiz('form','yogen',R(ok('form','動詞'),20)),3,'活用形は3段まで');
  assert.equal(quiz('lemma','aux',R(ok('lemma','助動詞'),20)),3);
  assert.equal(quiz('type','aux',R(ok('type','動詞'),20)),1,'動詞の正解は助動詞のレベルを上げない');
  assert.equal(quiz('type','yogen',R(ok('type','形容詞'),10)),3,'形容詞も用言に入る');
  assert.equal(quiz('type','yogen',[]),1);
});
test('level: 次のレベルまでの最短の問題数は、実際の判定に正解を足して数える',()=>{
  assert.equal(remaining([],1),5);
  assert.equal(remaining(R(ok(),3),1),2);
  assert.equal(remaining(R(ok(),5),2),5);
  assert.equal(remaining(R(ok(),10),3),8);
  assert.equal(remaining(R(ok(),18),4),null,'最高のレベル');
  assert.equal(remaining(R(ok('form'),10),3,'form'),null,'活用形の最高は3');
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
  assert.equal(level.load(storageWith('{"version":2,"reached":{}}')),null);
  assert.equal(level.load({getItem(){throw new Error('blocked');}}),null);
  assert.equal(level.load(storageWith('{"version":1,"reached":{"form":{"aux":99}}}')).form.aux,3);
  assert.equal(level.load(storageWith('{"version":1,"reached":{"form":{"aux":"x"}}}')).form.aux,1);
  const levels=level.raise(null,{type:{aux:2}}).reached;
  assert.equal(level.save(storageWith(null),levels),false);
  let saved='';
  assert.equal(level.save({setItem:(_key:string,value:string)=>{saved=value;}},levels),true);
  assert.deepEqual(level.load(storageWith(saved)),levels);
});
test('level: 活用表の次のレベルまでの割合',()=>{
  assert.ok(Math.abs(level.tableProgress(.5,4)-.125)<1e-9);
  assert.equal(level.tableProgress(.95,7),null);
  assert.equal(level.tableProgress(.1,3),0,'到達レベルより今の値が低いとき');
  assert.equal(level.tableProgress(.7,3),1);
});
test('level: 段の数と、レベルが上がると変わることの一言',()=>{
  assert.deepEqual(level.MAX,{table:7,form:3,type:4,lemma:3});
  assert.equal(level.describe('table','yogen'),'レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類が表示されません。');
  assert.equal(level.describe('table','aux'),'レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類と接続が表示されません。');
  assert.equal(level.describe('type','yogen'),'レベルが上がるほど、選択肢が増えます。レベル3からは、動詞の行も答えます。');
  assert.equal(level.describe('type','aux'),'レベルが上がるほど、選択肢が増えます。');
  // レベルアップの案内は、いま変わることだけ。活用の種類が消えるのは5に上がるとき1度だけ。
  const news=(from:number,to:number,group='yogen')=>level.describeUp({mode:'table',group,from,to});
  for(const [from,to] of [[1,2],[2,3],[3,4],[5,6],[6,7]]) assert.equal(news(from,to),'レベルが上がるほど、空欄が増えます。',`${from}→${to}`);
  for(const [from,to] of [[4,5],[3,6]]) assert.equal(news(from,to),'次からは、活用の種類も表示されなくなります。',`${from}→${to}`);
  assert.equal(news(4,5,'aux'),'次からは、活用の種類と接続も表示されなくなります。');
  assert.equal(level.describeUp({mode:'type',group:'aux',from:1,to:2}),level.describe('type','aux'));
  // 「選択肢が増えます」のとおり、助動詞でも、どのレベルも前のレベルより多い。
  const master=adapter.masterFromItems(items);
  for(const id of ['maji_aux','naku']){
    const item=items.find((entry:any)=>entry.id===id);
    const counts=[0,1,2,3].map(stage=>engine.buildTypeChoices({example:{partOfSpeech:item.label,conjugationType:item.kind},masterEntries:master,scope:engine.scopeForMasteryStage(stage),rng:()=>.5}).length);
    assert.ok(counts.every((count,index)=>!index||count>counts[index-1]),`${id}: ${counts}`);
  }
  assert.equal(level.groupOf('形容動詞'),'yogen');
  assert.equal(level.groupOf({pos:'aux'}),'aux');
  assert.equal(level.groupOf({partOfSpeech:'助動詞'}),'aux');
  assert.equal(level.groupOf(undefined),'yogen');
});
