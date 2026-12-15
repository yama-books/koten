import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../../conj/record-transfer.js',import.meta.url),'utf8');
const KEY='katsuyoProtoV37';
const empty=()=>({correct:0,total:0,slots:{},correctCells:0,gradedCells:0,points:0,recent:'',quiz:null,byForm:{},byPos:{}});
async function setup(seed=empty()){
  const values=new Map<string,string>();
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,String(v)),removeItem:(k:string)=>values.delete(k)};
  const context={crypto:globalThis.crypto,TextEncoder,Event, navigator:{}};
  runInNewContext(source,context);
  const api=(context as any).ConjRecordTransfer;
  await api.initialize(storage,seed);return {api,storage,values};
}
const answer=(s:any)=>({...s,total:s.total+1,correct:s.correct+1,correctCells:s.correctCells+1,gradedCells:s.gradedCells+1,points:s.points+14,recent:s.recent+'1',slots:{...s.slots,'verb:0:0':{c:(s.slots['verb:0:0']?.c||0)+1,w:0}}});
test('conj: retains legacy counters, appends an answer, and reimport is idempotent',async()=>{
  const {api,storage}=await setup({...empty(),total:10,points:100});
  const before=api.project(api.read(storage));await api.recordAnswer(storage,before,answer(before));
  assert.equal(api.read(storage).events.length,1);assert.equal(api.project(api.read(storage)).points,114);
  const exported=api.exportRecord(storage);
  await api.commitImport(storage,await api.previewImport(storage,exported));
  await api.commitImport(storage,await api.previewImport(storage,exported));
  assert.equal(api.project(api.read(storage)).points,114);assert.equal(api.read(storage).events.length,1);
});
test('conj: parallel devices merge only identified increments and converge',async()=>{
  const a=await setup({...empty(),points:80,total:4}),b=await setup();
  await b.api.commitImport(b.storage,await b.api.previewImport(b.storage,a.api.exportRecord(a.storage)));
  for(const device of [a,b]){const before=device.api.project(device.api.read(device.storage));await device.api.recordAnswer(device.storage,before,answer(before));}
  const ax=a.api.exportRecord(a.storage),bx=b.api.exportRecord(b.storage);
  await a.api.commitImport(a.storage,await a.api.previewImport(a.storage,bx));
  await b.api.commitImport(b.storage,await b.api.previewImport(b.storage,ax));
  assert.equal(a.api.project(a.api.read(a.storage)).points,108);
  assert.equal(b.api.project(b.api.read(b.storage)).points,108);
  assert.equal(a.api.read(a.storage).events.length,2);
});
test('conj: independent legacy totals are backed up and never added',async()=>{
  const a=await setup({...empty(),points:100,total:8}),b=await setup({...empty(),points:200,total:12});
  const archive=b.api.exportRecord(b.storage);
  for(let i=0;i<2;i++)await a.api.commitImport(a.storage,await a.api.previewImport(a.storage,archive));
  const l=a.api.read(a.storage);assert.equal(a.api.project(l).points,100);assert.equal(l.backups.length,1);assert.equal(l.backups[0].stats.points,200);
});
test('conj: v1 and raw legacy backups remain readable without destructive integration',async()=>{
  const a=await setup({...empty(),points:10});
  for(const text of [JSON.stringify({...empty(),points:22}),JSON.stringify({stats:{...empty(),points:22}}),JSON.stringify({app:'conj-katsuyo-record',exportVersion:1,stats:{...empty(),points:22}})])await a.api.commitImport(a.storage,await a.api.previewImport(a.storage,text));
  assert.equal(a.api.read(a.storage).backups.length,1);assert.equal(a.api.project(a.api.read(a.storage)).points,10);
});
test('conj: wrong app, unsupported version, invalid counters and ID conflicts reject without writes',async()=>{
  const a=await setup(),before=a.storage.getItem(KEY);
  for(const text of ['{',JSON.stringify({app:'vintage-kana-record',exportVersion:1}),JSON.stringify({app:'conj-katsuyo-record',exportVersion:9,stats:empty()}),JSON.stringify({...empty(),points:-1})])await assert.rejects(a.api.previewImport(a.storage,text));
  assert.equal(a.storage.getItem(KEY),before);
  const s=a.api.project(a.api.read(a.storage));await a.api.recordAnswer(a.storage,s,answer(s));
  const bad=JSON.parse(a.api.exportRecord(a.storage));bad.ledger.events[0].delta.points++;
  await assert.rejects(a.api.previewImport(a.storage,JSON.stringify(bad)),/ID/);
});
test('conj: an answer saved after preview survives import; a failed write retains canonical stats',async()=>{
  const a=await setup(),b=await setup();const plan=await a.api.previewImport(a.storage,b.api.exportRecord(b.storage));
  const before=a.api.project(a.api.read(a.storage));await a.api.recordAnswer(a.storage,before,answer(before));
  await a.api.commitImport(a.storage,plan);assert.equal(a.api.project(a.api.read(a.storage)).points,14);
  const saved=a.storage.getItem(KEY),broken={...a.storage,setItem(){throw Error('quota');}};
  const s=a.api.project(a.api.read(a.storage));await assert.rejects(a.api.recordAnswer(broken,s,answer(s)));
  assert.equal(a.storage.getItem(KEY),saved);
});
async function setupWithCards(seed=empty()){
  const values=new Map<string,string>();
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,String(v)),removeItem:(k:string)=>values.delete(k)};
  const completed:number[]=[];
  const context={crypto:globalThis.crypto,TextEncoder,Event,navigator:{},Kotodama:{complete:()=>completed.push(1)}};
  runInNewContext(source,context);
  const api=(context as any).ConjRecordTransfer;
  await api.initialize(storage,seed);return {api,storage,values,completed};
}
test('conj: a card reward is saved with its answer in one write, and the pending reward stays out of exports',async()=>{
  const {api,storage,values,completed}=await setupWithCards();
  const before=api.project(api.read(storage));
  await api.recordAnswer(storage,before,answer(before),{grammarId:'keri',correct:true});
  const inbox=api.readRewardInbox(storage);
  assert.equal(inbox.length,1);
  assert.equal(inbox[0].id,api.read(storage).events[0].id);
  assert.equal(inbox[0].saved,true);
  assert.equal(completed.length,1);
  assert.ok(!JSON.stringify(api.exportRecord(storage)).includes('kotodama'));
  assert.ok(JSON.parse(values.get(KEY)!).kotodamaInbox);
});
test('conj: acknowledging rewards removes only those ids, and answers without a reward add none',async()=>{
  const {api,storage,values}=await setupWithCards();
  let before=api.project(api.read(storage));
  await api.recordAnswer(storage,before,answer(before));
  assert.equal(api.readRewardInbox(storage).length,0);
  assert.ok(!('kotodamaInbox' in JSON.parse(values.get(KEY)!)));
  for(let i=0;i<2;i++){before=api.project(api.read(storage));await api.recordAnswer(storage,before,answer(before),{grammarId:'zu',correct:true});}
  const [first,second]=api.readRewardInbox(storage);
  await api.acknowledgeRewards(storage,new Set([first.id]));
  assert.equal(api.readRewardInbox(storage).map((e:any)=>e.id).join(),second.id);
  await api.acknowledgeRewards(storage,new Set([second.id]));
  assert.ok(!('kotodamaInbox' in JSON.parse(values.get(KEY)!)));
  assert.equal(api.read(storage).events.length,3);
});
test('conj: importing a record keeps the pending card rewards on this device',async()=>{
  const a=await setupWithCards(),b=await setup({...empty(),points:50,total:2});
  const before=a.api.project(a.api.read(a.storage));
  await a.api.recordAnswer(a.storage,before,answer(before),{grammarId:'keri',correct:true});
  await a.api.commitImport(a.storage,await a.api.previewImport(a.storage,b.api.exportRecord(b.storage)));
  assert.equal(a.api.readRewardInbox(a.storage).length,1);
});
const CARDS='koten:conj:kotodama:trial:v1';
const cardState=(inventory:Record<string,any>)=>JSON.stringify({version:1,policyVersion:'policy-v1',counts:{},total:0,seen:{},milestones:{},inventory,packs:{}});
test('conj: owned cards go into the export and merge as a union on import',async()=>{
  const a=await setup(),b=await setup();
  a.storage.setItem(CARDS,cardState({'keri:N:0':{total:1,earned:1,pack:0},'zu:R:1':{total:2,earned:1,pack:1},'mu_aux:N:0':{total:0,earned:0,pack:0}}));
  b.storage.setItem(CARDS,cardState({'zu:R:1':{total:1,earned:1,pack:0},'ki_aux:N:0':{total:1,earned:1,pack:0}}));
  const file=JSON.parse(a.api.exportRecord(a.storage));
  assert.equal(file.cards.join(),'keri:N:0,zu:R:1');
  const plan=await b.api.previewImport(b.storage,a.api.exportRecord(a.storage));
  assert.equal(plan.newCards,1);
  await b.api.commitImport(b.storage,plan);
  const merged=JSON.parse(b.storage.getItem(CARDS)!);
  assert.equal(Object.keys(merged.inventory).sort().join(),'keri:N:0,ki_aux:N:0,zu:R:1');
  assert.equal(merged.inventory['zu:R:1'].earned,1);
  const again=b.storage.getItem(CARDS);
  await b.api.commitImport(b.storage,await b.api.previewImport(b.storage,a.api.exportRecord(a.storage)));
  assert.equal(b.storage.getItem(CARDS),again);
});
test('conj: cards arrive on a device that has none, and a file without cards adds none',async()=>{
  const a=await setup(),b=await setup(),c=await setup();
  a.storage.setItem(CARDS,cardState({'keri:N:0':{total:1,earned:1,pack:0}}));
  await b.api.commitImport(b.storage,await b.api.previewImport(b.storage,a.api.exportRecord(a.storage)));
  assert.equal(b.api.readCards(b.storage).join(),'keri:N:0');
  assert.ok(!('cards' in JSON.parse(c.api.exportRecord(c.storage))));
  await c.api.commitImport(c.storage,await c.api.previewImport(c.storage,c.api.exportRecord(c.storage)));
  assert.equal(c.storage.getItem(CARDS),null);
});
test('conj: invalid card IDs reject the file without writes, and a cancelled import adds no cards',async()=>{
  const a=await setup(),b=await setup();
  const records=b.storage.getItem(KEY);
  for(const cards of [['__proto__'],['bad id'],'keri:N:0']){
    const file=JSON.parse(a.api.exportRecord(a.storage));file.cards=cards;
    await assert.rejects(b.api.previewImport(b.storage,JSON.stringify(file)));
  }
  a.storage.setItem(CARDS,cardState({'keri:N:0':{total:1,earned:1,pack:0}}));
  await b.api.commitImport(b.storage,await b.api.previewImport(b.storage,a.api.exportRecord(a.storage)),()=>false);
  assert.equal(b.storage.getItem(CARDS),null);
  assert.equal(b.storage.getItem(KEY),records);
});
