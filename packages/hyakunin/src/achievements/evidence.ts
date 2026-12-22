import {poemIdPattern,validDay,type Evidence} from './model.ts';
const objective=new Set(['choice','kanji-to-kana','free-input']);
const acceptedKaruta=new Set(['global','board','select','assisted','weak']);
function obj(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x);}
function validId(x:unknown):x is string{return typeof x==='string'&&x.length>0&&x.length<=256;}
/** Read only, from existing local event ledger and *published* question catalogue. No reconstruction from mastery percentages. */
export function adaptLearning(events:readonly unknown[], questions:readonly unknown[]):{evidence:Evidence[];unresolved:number}{
 const catalogue=new Map<string,Record<string,unknown>>();for(const q of questions){if(!obj(q)||!validId(q.questionId))continue;if(catalogue.has(q.questionId))throw new TypeError('duplicate question ID');catalogue.set(q.questionId,q);}
 const evidence:Evidence[]=[];let unresolved=0;
 for(const e of events){if(!obj(e)||e.product!=='hyakunin'||e.kind!=='answer'||e.outcome!=='correct'||typeof e.method!=='string'||!objective.has(e.method)||typeof e.effectiveMethod!=='string'||!objective.has(e.effectiveMethod)||typeof e.hintUsed!=='boolean')continue;
 if(typeof e.poemId!=='string'||!poemIdPattern.test(e.poemId)||e.itemKey!==e.poemId+':text')continue;
 if(!validId(e.eventId)||!validId(e.questionId)||!validDay(e.localDate)||e.dataVersion!==1||e.masteryRulesVersion!==1){unresolved++;continue;}
 const q=catalogue.get(e.questionId);if(!q||q.poemId!==e.poemId||q.skill!=='text'||q.type!=='blank'||q.reviewStatus!=='human-confirmed'){unresolved++;continue;}
 if(e.rung!==undefined&&e.rung!==q.rung){unresolved++;continue;}
 const strong=e.method==='free-input'&&e.effectiveMethod==='free-input'&&!e.hintUsed;
 const full=strong&&(q.rung===7||q.rung===8)&&Array.isArray(q.blankedKu)&&q.blankedKu.join(',')==='1,2,3,4,5';
 evidence.push({id:'event:'+e.eventId,poemId:e.poemId,day:e.localDate,source:'recall',strong,full});
 }return {evidence,unresolved};
}
/** Reuses supportEvidences classification, NOT points. 'global' is an existing strong whole-deck acquisition criterion,
 * not proof that no study aids were ever used; it is an explicit proposed equivalent for title coverage only. */
export function adaptKaruta(rows:readonly unknown[]):Evidence[]{
 const out:Evidence[]=[];for(const r of rows){if(!obj(r)||(r.source!=='practice'&&r.source!=='mission')||r.error!==false||typeof r.cls!=='string'||!acceptedKaruta.has(r.cls))continue;
 if(!validId(r.id)||typeof r.poemId!=='string'||!poemIdPattern.test(r.poemId)||typeof r.day!=='number'||!Number.isInteger(r.day)||Math.abs(r.day)>100000)throw new TypeError('invalid classified karuta evidence');
 const day=new Date(r.day*86400000).toISOString().slice(0,10);if(!validDay(day))throw new TypeError('invalid karuta day');
 out.push({id:r.source+':'+r.id,poemId:r.poemId,day,source:r.source,strong:r.cls==='global',full:false});
 }return out;
}
