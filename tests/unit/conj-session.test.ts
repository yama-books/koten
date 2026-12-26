import test from 'node:test';
import assert from 'node:assert/strict';
import '../../conj/conj-session.js';

const {SIZE,create,record,isDone,position,nextEntry,addCard,summary}=(globalThis as any).ConjSession;
const result=(correct:boolean,over:object={})=>({itemId:'naku',heading:'なく',revealed:false,correct,cells:{correct:correct?1:0,total:1},misses:[],points:correct?3:0,...over});
const revealed=result(false,{revealed:true,cells:{correct:0,total:0}});
const run=(mode:string,results:object[])=>results.reduce((session,one)=>record(session,one),create({mode}));
const after=(count:number)=>run('form',Array(count).fill(result(true)));
const table=(correct:number,total:number)=>run('table',[result(correct===total,{cells:{correct,total}})]);
/** 中まで凍らせる。書き換えようとすると TypeError になる。 */
const frozen=(value:any):any=>{if(value&&typeof value==='object'){Object.values(value).forEach(frozen);Object.freeze(value);}return value;};

test('session: 10問で終わり、11問目は足さない',()=>{
  assert.equal(SIZE,10);
  assert.equal(isDone(after(9)),false);
  assert.equal(isDone(after(10)),true);
  assert.equal(record(after(10),result(false)).results.length,10);
  assert.equal(create({mode:'form'}).size,10);
});

test('session: いま何問目か。答えが出るまでは次の番号、出たらその番号',()=>{
  assert.deepEqual([position(after(0),false),position(after(3),false),position(after(4),true),position(after(9),false),position(after(10),true),position(after(10),false),position(after(0),true)],[1,4,4,10,10,10,1]);
});

test('session: 答えを見た問題は、1問進むが成績に入れない',()=>{
  const some=summary(run('form',[revealed,revealed,...Array(5).fill(result(true)),...Array(3).fill(result(false))]));
  assert.deepEqual([some.graded,some.correct,some.revealed,some.missed.length,some.perfect,some.low],[8,5,2,3,false,false]);
  const all=summary(run('table',Array(10).fill(revealed)));
  assert.deepEqual([all.graded,all.revealed,all.perfect,all.low],[0,10,false,false]);
});

test('session: 全問正解は、答えを見た問題がないときだけ',()=>{
  assert.equal(summary(after(10)).perfect,true);
  assert.equal(summary(run('form',[...Array(9).fill(result(true)),revealed])).perfect,false);
  assert.equal(summary(create({mode:'form'})).perfect,false);
});

test('session: 半分に届かないかどうかは、活用表ではマス、ほかは問題の数で見る',()=>{
  assert.deepEqual([table(17,36),table(18,36)].map(one=>summary(one).low),[true,false]);
  assert.deepEqual(summary(table(17,36)).cells,{correct:17,total:36});
  const form=(correct:number)=>summary(run('form',[...Array(correct).fill(result(true)),...Array(10-correct).fill(result(false))])).low;
  assert.deepEqual([form(4),form(5)],[true,false]);
});

test('session: ポイントは、1問ごとに得た分を足す',()=>{
  assert.equal(summary(run('form',[result(true),result(false),result(true)])).points,6);
});

test('session: もう一度は、渡した問題を同じ順に、その数だけ出す',()=>{
  const queue=[{itemId:'a',blankSlots:['main:0']},{itemId:'b',example:{exampleId:'x'}}];
  let session=create({mode:'form',kind:'retry',queue});
  assert.equal(session.size,2);
  assert.deepEqual(nextEntry(session),queue[0]);
  session=record(session,result(true));
  assert.deepEqual(nextEntry(session),queue[1]);
  session=record(session,result(false));
  assert.equal(nextEntry(session),null);
  assert.equal(isDone(session),true);
  assert.equal(nextEntry(after(1)),null,'ふつうの10問は、出すものを決めておかない');
});

test('session: 同じカードを2回もらったら、2枚と数える',()=>{
  assert.deepEqual(addCard(addCard(addCard(create({mode:'table'}),'ki'),'keri'),'ki').cards,['ki','keri','ki']);
});

test('session: 渡した状態を書き換えない',()=>{
  const session=frozen(create({mode:'table',label:'苦手',itemIds:['a']}));
  const next=addCard(record(session,frozen(result(true))),'ki');
  frozen(next);
  summary(next);
  assert.deepEqual([session.results.length,session.cards.length,next.results.length,next.label,next.itemIds],[0,0,1,'苦手',['a']]);
});
