import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { syncApp } from '../../../packages/shared/src/sync/app-engine.ts';
import { makePairingCode } from '../../../packages/shared/src/sync/crypto.ts';
import { conjAdapter } from '../../../packages/shared/src/sync/conj-adapter.js';
const source=readFileSync(new URL('../../../conj/record-transfer.js',import.meta.url),'utf8');
const CARDS='koten:conj:kotodama:trial:v1';
async function device(cards:string[]){
  const values=new Map<string,string>();
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,String(v)),removeItem:(k:string)=>values.delete(k)};
  const context={crypto:globalThis.crypto,TextEncoder,Event,navigator:{},dispatchEvent(){}};
  runInNewContext(source,context);
  const api=(context as any).ConjRecordTransfer;
  await api.initialize(storage,{correct:0,total:0,slots:{},correctCells:0,gradedCells:0,points:0,recent:'',quiz:null,byForm:{},byPos:{}});
  if(cards.length)values.set(CARDS,JSON.stringify({version:1,policyVersion:'policy-v1',counts:{},total:0,seen:{},milestones:{},inventory:Object.fromEntries(cards.map(id=>[id,{total:1,earned:1,pack:0}])),packs:{}}));
  let notified=0;
  return {api,storage,adapter:conjAdapter(api,storage,()=>notified++),notified:()=>notified};
}
const server=()=>{const data=new Map<string,string>();return {data,async list(){return [...data].map(([id,enc])=>({id,enc}));},async put(id:string,enc:string){data.set(id,enc);}};};
test('conj sync: owned cards reach the other device and converge as a union',async()=>{
  const code=makePairingCode(),remote=server();
  const a=await device(['keri:N:0','zu:R:1']),b=await device(['zu:R:1','ki_aux:N:0']);
  for(let i=0;i<2;i++)for(const d of [a,b])await syncApp('conj',code,d.adapter,remote);
  for(const d of [a,b])assert.equal(d.api.readCards(d.storage).join(),'keri:N:0,ki_aux:N:0,zu:R:1');
  // The empty device adopts the other's baseline, so one baseline and one
  // record per distinct card; repeated syncs add nothing.
  assert.equal(remote.data.size,4);
  assert.ok(a.notified()>0);
});
test('conj sync: a forged card record and a cancelled sync leave the cards unchanged',async()=>{
  const code=makePairingCode(),remote=server(),a=await device([]);
  await syncApp('conj',code,(await device(['keri:N:0'])).adapter,remote,()=>true);
  await syncApp('conj',code,a.adapter,remote,()=>false);
  assert.equal(a.api.readCards(a.storage).length,0);
  await assert.rejects(a.adapter.merge([{id:'keri:N:0',type:'card',value:{id:'zu:R:1'}}]));
  await assert.rejects(a.adapter.merge([{id:'__proto__',type:'card',value:{id:'__proto__'}}]));
  assert.equal(a.api.readCards(a.storage).length,0);
});
test('conj sync: the answer that brought a card travels with it, by QR sync and by file',async()=>{
  const code=makePairingCode(),remote=server(),a=await device(['keri:N:0','zu:R:1']),b=await device([]),c=await device([]);
  const state=JSON.parse(a.storage.getItem(CARDS)!);state.inventory['keri:N:0'].by='answer-1';a.storage.setItem(CARDS,JSON.stringify(state));
  for(const d of [a,b])await syncApp('conj',code,d.adapter,remote);
  await c.api.commitImport(c.storage,await c.api.previewImport(c.storage,a.api.exportRecord(a.storage)));
  for(const d of [b,c]){
    assert.equal(d.api.readCards(d.storage).join(),'keri:N:0,zu:R:1');
    assert.equal(JSON.stringify(d.api.readCardSources(d.storage)),'{"keri:N:0":"answer-1"}');
  }
  await assert.rejects(b.adapter.merge([{id:'mu_aux:N:0',type:'card',value:{id:'mu_aux:N:0',by:'bad id'}}]));
  assert.equal(b.api.readCards(b.storage).length,2);
  const file=JSON.parse(a.api.exportRecord(a.storage));file.cardSources=['x y'];
  await assert.rejects(c.api.previewImport(c.storage,JSON.stringify(file)));
});
test('conj sync: cards are sent before answers, so a device syncing halfway knows which answers were spent',async()=>{
  const a=await device(['keri:N:0']);
  await a.api.recordAnswer(a.storage,{gradedCells:0},{gradedCells:1,recent:'1'});
  const types=(await a.adapter.read()).map((record:any)=>record.type);
  assert.deepEqual(types,['baseline','card','answer']);
});
