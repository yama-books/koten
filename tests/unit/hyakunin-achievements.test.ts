// @ts-nocheck -- plain fixtures from the reviewed M1 delivery, run as is.
import { readFileSync } from 'node:fs';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { classifyPractice } from '../../packages/hyakunin/src/karuta/support-evidence.ts';
import { playerName, playerReading } from '../../services/karuta-battle/player-names.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {parseMaster,projectAchievements,earnedAchievements,validDay} from '../../packages/hyakunin/src/achievements/model.ts';
import {adaptLearning,adaptKaruta} from '../../packages/hyakunin/src/achievements/evidence.ts';
const q={questionId:'q',poemId:'p005',skill:'text',type:'blank',rung:8,blankedKu:[1,2,3,4,5],reviewStatus:'human-confirmed'};
const event={eventId:'x',product:'hyakunin',kind:'answer',outcome:'correct',method:'free-input',effectiveMethod:'free-input',hintUsed:false,poemId:'p005',itemKey:'p005:text',questionId:'q',localDate:'2026-12-10',dataVersion:1,masteryRulesVersion:1,rung:8};
const master=parseMaster({schemaVersion:1,rulesVersion:1,tags:[{tagId:'literal.shika',label:'鹿',category:'文学・作者',poemIds:['p005','p083']},{tagId:'ret.test',label:'テスト',category:'表現技法',poemIds:['p005']}]});
const ev=(i,p='p005',day='2026-12-10',strong=true,full=false)=>({id:'event:'+i,poemId:p,day,source:'recall',strong,full});
const proj=(e)=>projectAchievements(master,e,'2026-12-10');
test('valid days reject impossible dates',()=>{assert.equal(validDay('2026-02-30'),false);assert.equal(validDay('2026-12-10'),true)});
test('all five ku and unhinted free input yield full',()=>assert.equal(adaptLearning([event],[q]).evidence[0].full,true));
test('author, self-assessment, paper, foreign product excluded',()=>{for(const patch of [{itemKey:'p005:author'},{kind:'self-rate'},{method:'paper-handwriting',effectiveMethod:'paper-handwriting'},{product:'kanazukai'},{outcome:'incorrect'}])assert.equal(adaptLearning([{...event,...patch}],[q]).evidence.length,0)});
test('hinted and choice answers do not imply independent full recall',()=>{for(const patch of [{hintUsed:true,effectiveMethod:'kanji-to-kana'},{method:'choice',effectiveMethod:'choice'}]){let r=adaptLearning([{...event,...patch}],[q]).evidence[0];assert.equal(r.full,false);assert.equal(r.strong,false)}});
test('partial question is not full even at rung 8',()=>assert.equal(adaptLearning([event],[{...q,blankedKu:[1,2,3]}]).evidence[0].full,false));
test('unknown, wrong poem, unreviewed or conflicting rung are unresolved',()=>{for(const qs of [[],[{...q,poemId:'p006'}],[{...q,reviewStatus:'pending'}],[{...q,rung:7}]])assert.equal(adaptLearning([event],qs).unresolved,1)});
test('old missing rung uses reviewed question catalogue',()=>assert.equal(adaptLearning([{...event,rung:undefined}],[q]).evidence[0].full,true));
test('invalid date/versions excluded',()=>{for(const patch of [{localDate:'2026-02-30'},{dataVersion:2},{masteryRulesVersion:2}])assert.equal(adaptLearning([{...event,...patch}],[q]).unresolved,1)});
test('karuta excludes self and errors, global only strong and never full',()=>{const base={source:'practice',id:'k',poemId:'p005',day:20797,error:false};assert.equal(adaptKaruta([{...base,cls:'global'}])[0].strong,true);assert.equal(adaptKaruta([{...base,cls:'board'}])[0].strong,false);assert.equal(adaptKaruta([{...base,cls:'global'}])[0].full,false);assert.equal(adaptKaruta([{...base,cls:'selfKnown'},{...base,source:'recall',cls:'global'},{...base,cls:'global',error:true}]).length,0)});
test('source namespaces isolate colliding raw IDs',()=>{let a=adaptLearning([event],[q]).evidence[0];let b=adaptKaruta([{source:'practice',id:'x',poemId:'p005',day:20797,error:false,cls:'global'}])[0];assert.notEqual(a.id,b.id)});
test('no medals initially, one answer counts once in each matching tag',()=>{assert.equal(earnedAchievements(proj([])).length,0);assert.deepEqual(proj([ev(1),ev(1)]).map(x=>x.count),[1,1])});
test('duplicate conflict rejected',()=>assert.throws(()=>proj([ev(1),ev(1,'p083')])));
test('future events excluded',()=>assert.equal(proj([ev(1,'p005','2026-12-11')])[0].count,0));
test('bronze and silver boundary',()=>{assert.equal(proj(Array.from({length:9},(_,i)=>ev(i)))[0].tier,'none');assert.equal(proj(Array.from({length:10},(_,i)=>ev(i)))[0].tier,'bronze');assert.equal(proj(Array.from({length:20},(_,i)=>ev(i)))[0].tier,'silver')});
test('50 repeats of one poem do not unlock two-poem gold',()=>assert.equal(proj(Array.from({length:50},(_,i)=>ev(i)))[0].tier,'silver'));
test('gold covers both, goldPlus requires separate day per poem',()=>{const a=Array.from({length:50},(_,i)=>ev(i,i%2?'p005':'p083','2026-12-10',true,true));assert.equal(proj(a)[0].tier,'gold');a.push(ev(51,'p005','2026-12-09',true,true),ev(52,'p083','2026-12-09',true,true));assert.equal(proj(a)[0].tier,'goldPlus')});
test('full cannot be claimed from karuta or nonstrong recall',()=>{assert.throws(()=>proj([{...ev(1),source:'practice',full:true}]));assert.throws(()=>proj([{...ev(1),strong:false,full:true}]))});
test('invalid empty tag or duplicate poem rejected',()=>{for(const poemIds of [[],['p005','p005'],['p101']])assert.throws(()=>parseMaster({...master,tags:[{...master.tags[0],poemIds}]}))});
import {resolveProfileTitle} from '../../packages/hyakunin/src/achievements/profile.ts';
test('profile exposes only earned title and drops it after learning reset',()=>{let rows=proj(Array.from({length:10},(_,i)=>ev(i)));assert.equal(resolveProfileTitle(rows,'literal.shika').tier,'bronze');assert.equal(resolveProfileTitle(rows,'unknown'),null);assert.equal(resolveProfileTitle(proj([]),'literal.shika'),null)});

const keys=(x)=>Object.keys(x).sort();
const read=(path)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
// Both masters are written only from items a person has approved. The two length checks hold the approved counts:
// change them in the same commit as an approval.
test('published title master holds the 28 titles approved on 2026-12-22, and approved fields only',()=>{
 const m=read('../../packages/hyakunin/src/achievements/master.generated.json');assert.deepEqual(keys(m),['rulesVersion','schemaVersion','tags']);
 for(const t of parseMaster(m).tags)assert.ok(t.poemIds.length);for(const t of m.tags)assert.deepEqual(keys(t),['category','label','poemIds','tagId']);
 assert.equal(m.tags.length,28)});
test('every published title covers exactly the poems its rule gives today',()=>{
 const poems=parsePoems(read('../../packages/hyakunin/src/data/generated/poems.json'));const cards=makeCards(poems);
 for(const t of read('../../packages/hyakunin/src/achievements/master.generated.json').tags){
  const want=t.tagId.startsWith('kimariji.length.')?cards.filter(c=>c.length===Number(t.tagId.at(-1))).map(c=>c.poem.poemId)
   :t.tagId==='author.label.hoshi'?poems.filter(p=>p.author.canonical.includes('法師')).map(p=>p.poemId)
   :poems.filter(p=>p.text.includes(t.label[0])).map(p=>p.poemId);
  assert.deepEqual([...t.poemIds].sort(),want.sort(),t.label)}});
test('published name master holds the 7,410 names approved on 2026-12-22, and approved fields only',()=>{
 const m=read('../../services/karuta-battle/name-master.json');assert.deepEqual(keys(m),['lexiconVersion','prefixes','schemaVersion','suffixes']);
 for(const [id,word,reading,...rest] of [...m.prefixes,...m.suffixes]){assert.match(id,/^[a-z]+-\d{3}$/);assert.ok(word);assert.match(reading,/^[ぁ-ゖー]+$/);assert.ok(rest.length<=1)}
 for(const p of m.prefixes)assert.match(p[3],new RegExp(`^[01]{${m.suffixes.length}}$`));
 const names=m.prefixes.flatMap(p=>m.suffixes.filter((_,i)=>p[3][i]==='1').map(s=>({code:`kfb1:${p[0]}:${s[0]}`,name:p[1]+'の'+s[1],reading:p[2]+'の'+s[2]})));
 for(const n of names){assert.equal(playerName(n.code),n.name);assert.equal(playerReading(n.code),n.reading);assert.ok([...n.name].length<=12)}
 assert.equal(new Set(names.map(n=>n.name)).size,names.length);
 const cpus=new Set(read('../../packages/hyakunin/src/karuta/cpu/characters.json').map(c=>c.n));assert.ok(cpus.size>500);assert.equal(names.filter(n=>cpus.has(n.name)).length,0);
 assert.equal(names.length,7410)});
test('a real practice record becomes strong evidence for its poem',()=>{
 const record={id:'k1',date:'2026-12-09T16:00:00.000Z',poemId:'p005',outcome:'taken',remaining:10,mistakes:0,readable:3,shown:3,fieldLength:2,fixedLength:2,acquiredAt:'upper',usedHint:false,elapsed:900,settings:{cardClue:'none',readingClue:false,reading:'timed'}};
 const [e]=adaptKaruta([classifyPractice(record)]);assert.deepEqual([e.poemId,e.day,e.strong,e.full],['p005','2026-12-10',true,false])});
import { titleView } from '../../packages/hyakunin/src/achievements/title-view.ts';
test('titles show a short word, and reviewer notes only where they tell two titles apart',()=>{
 const show=(tagId,label,category)=>Object.values(titleView({tagId,label,category}));
 assert.deepEqual(show('literal.shika','鹿（本文表記）','文学・作者'),['鹿','鹿の歌','歌のことば']);
 assert.deepEqual(show('author.label.hoshi','法師（作者名表記）','文学・作者'),['法師','法師の歌','歌人']);
 assert.deepEqual(show('kimariji.length.1','1字決まり','学習技能'),['1字','1字決まり','決まり字']);
 assert.deepEqual(show('aux.nari.assert','なり（断定・存在）','文法・語彙'),['なり','なり（断定・存在）','文法・語彙'])});
