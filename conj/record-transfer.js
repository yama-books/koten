/* The existing stats key remains readable by older versions. The ledger is the
 * canonical record; the surrounding counters are its materialized projection. */
(function(root){
  'use strict';
  const KEY='katsuyoProtoV37', APP='conj-katsuyo-record', LIMIT=8*1024*1024;
  const COUNTERS=['correct','total','slots','correctCells','gradedCells','points','byForm','byPos'];
  const copy=v=>JSON.parse(JSON.stringify(v));
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const uid=()=>root.crypto.randomUUID();
  function canonical(v){
    if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
    if(object(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
    return JSON.stringify(v);
  }
  function numericTree(v,depth=0){
    if(depth>8)throw Error('記録の階層が深すぎます。');
    if(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0)return;
    if(!object(v))throw Error('記録の集計形式が不正です。');
    for(const [k,n] of Object.entries(v)){
      if(!k||k.length>220||['__proto__','constructor','prototype'].includes(k))throw Error('記録のキーが不正です。');
      numericTree(n,depth+1);
    }
  }
  function validateStats(v){
    if(!object(v)||!('slots' in v)||!('points' in v)||!('total' in v))throw Error('活用表の集計記録ではありません。');
    for(const k of COUNTERS)if(k in v)numericTree(v[k]);
    if(v.recent!==undefined&&(typeof v.recent!=='string'||!/^[01]{0,100}$/.test(v.recent)))throw Error('直近記録が不正です。');
    if(v.quiz!=null){
      if(!object(v.quiz)||!Array.isArray(v.quiz.events)||v.quiz.events.some(e=>!object(e)||!['form','type','lemma'].includes(e.quizMode)))throw Error('判別記録が不正です。');
      if(v.quiz.totals!=null)numericTree(v.quiz.totals);
      if(v.quiz.byMode!=null)numericTree(v.quiz.byMode);
    }
    return v;
  }
  function counters(stats){
    const result={};
    for(const k of COUNTERS)if(k in stats)result[k]=copy(stats[k]);
    if(stats.quiz)result.quiz={totals:copy(stats.quiz.totals||{}),byMode:copy(stats.quiz.byMode||{})};
    return result;
  }
  function difference(before,after){
    if(typeof after==='number'){
      const delta=after-(typeof before==='number'?before:0);
      if(delta<0)throw Error('累計値が減少しました。既存記録を保全して停止しました。');
      return delta;
    }
    const result={};
    for(const [k,v] of Object.entries(after)){
      const d=difference(before?.[k],v);
      if(typeof d==='number'?d!==0:Object.keys(d).length>0)result[k]=d;
    }
    return result;
  }
  function add(target,delta){
    for(const [k,v] of Object.entries(delta)){
      if(typeof v==='number'){
        const n=(Number(target[k])||0)+v;
        if(!Number.isSafeInteger(n))throw Error('集計値が上限を超えました。');
        target[k]=n;
      }else{if(!object(target[k]))target[k]={};add(target[k],v);}
    }
  }
  function validId(id){return typeof id==='string'&&/^[a-zA-Z0-9:_-]{1,160}$/.test(id);}
  function validateLedger(v){
    if(!object(v)||v.version!==1||!validId(v.baselineId)||!Array.isArray(v.events)||!Array.isArray(v.backups)||v.events.length>50000)throw Error('対応していない記録台帳です。');
    validateStats(v.baseline);
    const ids=new Set();
    for(const e of v.events){
      if(!object(e)||!validId(e.id)||ids.has(e.id)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||!object(e.delta)||typeof e.recent!=='string'||!/^[01]{0,100}$/.test(e.recent)||!Array.isArray(e.quizEvents))throw Error('解答イベントが不正です。');
      if(Object.keys(e.delta).some(k=>![...COUNTERS,'quiz'].includes(k)))throw Error('集計項目が不正です。');
      numericTree(e.delta);ids.add(e.id);
    }
    for(const b of v.backups){if(!object(b)||!validId(b.id))throw Error('バックアップが不正です。');validateStats(b.stats);}
    return v;
  }
  function project(ledger){
    const out=copy(ledger.baseline);
    for(const e of [...ledger.events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){
      add(out,e.delta);out.recent=((out.recent||'')+e.recent).slice(-100);
      if(e.quizEvents.length){
        if(!out.quiz)out.quiz={version:1,events:[],totals:{},byMode:{}};
        out.quiz.events=[...(out.quiz.events||[]),...e.quizEvents].slice(-1000);
      }
    }
    return out;
  }
  function read(storage,normalized){
    const raw=JSON.parse(storage.getItem(KEY)||'null');
    if(raw?.recordLedger)return validateLedger(raw.recordLedger);
    const baseline=copy(normalized||raw||{correct:0,total:0,slots:{},correctCells:0,gradedCells:0,points:0,recent:'',byForm:{},byPos:{},quiz:null});
    delete baseline.recordLedger;validateStats(baseline);
    return {version:1,baselineId:uid(),baseline,events:[],backups:[]};
  }
  // Rewards still being drawn sit beside the ledger and stay on this device.
  // Owned cards travel with export and sync as a set of card IDs: a card is
  // never taken away, so merging is a union and replays are harmless.
  const CARD_KEY='koten:conj:kotodama:trial:v1', CARD_LIMIT=5000;
  // Same shape as KotodamaCore.initialState(), which may not be loaded here.
  const emptyCards=()=>({version:1,policyVersion:'policy-v1',counts:{},total:0,seen:{},milestones:{},inventory:{},packs:{}});
  function readCards(storage){
    const state=JSON.parse(storage.getItem(CARD_KEY)||'null');
    if(!object(state?.inventory))return [];
    return Object.keys(state.inventory).filter(id=>validCard(id)&&state.inventory[id]?.total>0).sort();
  }
  // Which answer brought each card. The other device needs it to tell what has been spent on cards.
  function readCardSources(storage){
    const inventory=JSON.parse(storage.getItem(CARD_KEY)||'null')?.inventory;
    return Object.fromEntries(readCards(storage).filter(id=>validCard(inventory[id].by)).map(id=>[id,inventory[id].by]));
  }
  function validateSources(sources){
    if(!object(sources)||Object.keys(sources).length>CARD_LIMIT||Object.entries(sources).some(([id,by])=>!validCard(id)||!validCard(by)))throw Error('カードの記録が不正です。');
    return sources;
  }
  function validCard(id){return validId(id)&&!['__proto__','constructor','prototype'].includes(id);}
  function validateCards(ids){
    if(!Array.isArray(ids)||ids.length>CARD_LIMIT||ids.some(id=>!validCard(id)))throw Error('カードの記録が不正です。');
    return [...new Set(ids)].sort();
  }
  function cardLock(fn){return root.navigator?.locks?root.navigator.locks.request(CARD_KEY,fn):Promise.resolve().then(fn);}
  async function mergeCards(storage,ids,sources={}){
    ids=validateCards(ids);validateSources(sources);
    if(!ids.length)return 0;
    const added=await cardLock(()=>{
      const state=JSON.parse(storage.getItem(CARD_KEY)||'null')||emptyCards();
      if(!object(state.inventory))throw Error('カードの記録が不正です。');
      const fresh=ids.filter(id=>!(state.inventory[id]?.total>0));
      if(Object.keys(state.inventory).length+fresh.length>CARD_LIMIT)throw Error('カードの記録が上限を超えます。');
      for(const id of fresh)state.inventory[id]={total:1,earned:0,pack:0,...(Object.hasOwn(sources,id)?{by:sources[id]}:{})};
      if(fresh.length)storage.setItem(CARD_KEY,JSON.stringify(state));
      return fresh.length;
    });
    return added;
  }
  function readRewardInbox(storage){
    return JSON.parse(storage.getItem(KEY)||'null')?.kotodamaInbox||[];
  }
  function write(storage,ledger,inbox=readRewardInbox(storage)){
    validateLedger(ledger);const stats=project(ledger);
    const text=JSON.stringify({...stats,recordLedger:ledger,...(inbox.length?{kotodamaInbox:inbox}:{})});
    if(new TextEncoder().encode(text).length>LIMIT)throw Error('記録容量が上限です。書き出して保管してください。');
    storage.setItem(KEY,text);return stats;
  }
  function initialize(storage,normalized){return locked(()=>write(storage,read(storage,normalized)));}
  function locked(fn){return root.navigator?.locks?root.navigator.locks.request('koten:conj-record',fn):Promise.resolve().then(fn);}
  function acknowledgeRewards(storage,ids){
    return locked(()=>{
      const pending=readRewardInbox(storage);
      const remaining=pending.filter(event=>!ids.has(event.id));
      if(remaining.length!==pending.length)write(storage,read(storage),remaining);
    });
  }
  async function recordAnswer(storage,before,after,rewardCandidate=null){
    const delta=difference(counters(before),counters(after));numericTree(delta);
    const count=(after.gradedCells||0)-(before.gradedCells||0)+(after.quiz?.totals?.total||0)-(before.quiz?.totals?.total||0);
    if(count<=0)throw Error('解答件数がありません。');
    const event={id:uid(),at:new Date().toISOString(),delta,recent:(after.recent||'').slice(-Math.min(count,100)),quizEvents:(after.quiz?.events||[]).slice(-Math.max(0,(after.quiz?.totals?.total||0)-(before.quiz?.totals?.total||0)))};
    if(!((after.quiz?.totals?.total||0)>(before.quiz?.totals?.total||0)))event.quizEvents=[];
    root.ConjRecordSaving=true;
    try{
      const reward=rewardCandidate ? root.Kotodama : null;
      const result=await locked(()=>{
        const ledger=read(storage,before);
        ledger.events.push(event);
        const pending=readRewardInbox(storage);
        if(reward)pending.push({...rewardCandidate,id:event.id,saved:true});
        return write(storage,ledger,pending);
      });
      root.dispatchEvent?.(new Event('koten:record-saved'));
      try{reward?.complete()}catch{}
      return result;
    }finally{root.ConjRecordSaving=false;}
  }
  function union(local,incoming){
    const byId=new Map(local.map(e=>[e.id,e]));
    for(const e of incoming){
      const old=byId.get(e.id);
      if(old&&canonical(old)!==canonical(e))throw Error('同じIDの内容が異なります。既存記録を保全して停止しました。');
      if(!old)byId.set(e.id,copy(e));
    }
    return [...byId.values()];
  }
  function merge(local,incoming){
    validateLedger(local);validateLedger(incoming);const out=copy(local);
    if(out.baselineId===incoming.baselineId){
      if(canonical(out.baseline)!==canonical(incoming.baseline))throw Error('移行基準値が一致しません。');
    }else if(!out.events.length&&!out.baseline.total&&!out.baseline.gradedCells&&!out.baseline.quiz?.totals?.total&&!out.baseline.points){
      out.baselineId=incoming.baselineId;out.baseline=copy(incoming.baseline);
    }else if(hasCounts(incoming.baseline))out.backups=union(out.backups,[{id:incoming.baselineId,stats:incoming.baseline}]);
    out.events=union(out.events,incoming.events);out.backups=union(out.backups,incoming.backups);
    out.backups=out.backups.filter(b=>b.id!==out.baselineId);
    validateLedger(out);return out;
  }
  function hasCounts(stats){const visit=v=>typeof v==='number'?v>0:Object.values(v||{}).some(visit);return visit(counters(stats));}
  async function fingerprint(stats){
    const bytes=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(stats)));
    return 'legacy-'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  }
  async function decode(text){
    if(typeof text!=='string'||new TextEncoder().encode(text).length>LIMIT)throw Error('ファイルが大きすぎます。');
    const data=JSON.parse(text);
    if(data?.app===APP){
      if(data.exportVersion===2)return {ledger:validateLedger(data.ledger),cards:data.cards===undefined?[]:validateCards(data.cards),sources:validateSources(data.cardSources??{})};
      if(data.exportVersion!==1)throw Error('この記録ファイルの版には対応していません。');
    }else if(data?.app||data?.exportVersion||data?.schemaVersion)throw Error('活用表の記録ファイルではありません。');
    const stats=copy(validateStats(data?.stats&&object(data.stats)?data.stats:data));delete stats.recordLedger;
    return {ledger:{version:1,baselineId:await fingerprint(stats),baseline:stats,events:[],backups:[]},cards:[],sources:{}};
  }
  // Older versions read only the ledger of an exportVersion 2 file and ignore cards.
  function exportRecord(storage){const ledger=read(storage),cards=readCards(storage);return JSON.stringify({app:APP,exportVersion:2,exportedAt:new Date().toISOString(),stats:project(ledger),ledger,...(cards.length?{cards,cardSources:readCardSources(storage)}:{})},null,2);}
  async function previewImport(storage,text){
    const {ledger:incoming,cards,sources}=await decode(text),before=read(storage),after=merge(before,incoming);
    const owned=new Set(readCards(storage));
    return {incoming,cards,sources,newCards:cards.filter(id=>!owned.has(id)).length,added:after.events.length-before.events.length,backups:after.backups.length-before.backups.length,total:incoming.events.length,baselineAnswers:(incoming.baseline.gradedCells||0)+(incoming.baseline.quiz?.totals?.total||0),baselinePoints:incoming.baseline.points||0};
  }
  async function commitImport(storage,plan,active=()=>true){
    const stats=await locked(()=>active()?write(storage,merge(read(storage),plan.incoming)):null);
    // Cards follow only a ledger write that went through.
    if(stats&&plan.cards?.length)await mergeCards(storage,plan.cards,plan.sources);
    // The card side reads both: new cards, and the answers that count toward the next one.
    if(stats)root.dispatchEvent?.(new Event('koten:cards-merged'));
    return stats;
  }
  root.ConjRecordTransfer=Object.freeze({KEY,initialize,read,project,merge,recordAnswer,exportRecord,previewImport,commitImport,validateLedger,readRewardInbox,acknowledgeRewards,CARD_KEY,readCards,readCardSources,mergeCards});
})(typeof window==='undefined'?globalThis:window);
