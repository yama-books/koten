/** APP-007 local-only achievement projection. No mutation, persistence, or network. */
export const RULE_VERSION = 1;
export const CATEGORIES = ['文法・語彙','表現技法','学習技能','文学・作者'] as const;
export type Category = typeof CATEGORIES[number];
export type Tag = {tagId:string; label:string; category:Category; poemIds:readonly string[]};
export type Master = {schemaVersion:1; rulesVersion:1; tags:readonly Tag[]};
export type Evidence = {id:string; poemId:string; day:string; source:'recall'|'practice'|'mission'; strong:boolean; full:boolean};
export type Tier = 'none'|'bronze'|'silver'|'gold'|'goldPlus';
export type Achievement = Tag & {count:number; strongCount:number; fullCount:number; repeatedFullCount:number; tier:Tier; thresholds:{bronze:number;silver:number;gold:number}};
export const poemIdPattern = /^p(?:0(?:0[1-9]|[1-9]\d)|100)$/;
export function validDay(value:unknown):value is string {return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;}
export function jstToday():string {return new Date(Date.now()+9*3600000).toISOString().slice(0,10);}
function obj(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x);}
export function parseMaster(x:unknown):Master {
  if(!obj(x)||x.schemaVersion!==1||x.rulesVersion!==1||!Array.isArray(x.tags))throw new TypeError('invalid achievement master');
  const seen=new Set<string>(); const tags:Tag[]=[];
  for(const t of x.tags){
    if(!obj(t)||typeof t.tagId!=='string'||!/^[a-z0-9.]+$/.test(t.tagId)||seen.has(t.tagId)||typeof t.label!=='string'||!t.label||!CATEGORIES.includes(t.category as Category)||!Array.isArray(t.poemIds)||!t.poemIds.length||t.poemIds.some(p=>typeof p!=='string'||!poemIdPattern.test(p))||new Set(t.poemIds).size!==t.poemIds.length)throw new TypeError('invalid achievement tag');
    seen.add(t.tagId); tags.push({tagId:t.tagId,label:t.label,category:t.category as Category,poemIds:[...t.poemIds]});
  }return {schemaVersion:1,rulesVersion:1,tags};
}
export function projectAchievements(master:Master, evidence:readonly Evidence[], asOf:string):Achievement[]{
  if(!validDay(asOf))throw new TypeError('invalid as-of date');
  const unique=new Map<string,Evidence>();
  for(const e of evidence){
    if(!e||typeof e.id!=='string'||!e.id||!poemIdPattern.test(e.poemId)||!validDay(e.day)||!['recall','practice','mission'].includes(e.source)||typeof e.strong!=='boolean'||typeof e.full!=='boolean'||(e.full&&(!e.strong||e.source!=='recall')))throw new TypeError('invalid evidence');
    const prev=unique.get(e.id);if(prev&&(prev.poemId!==e.poemId||prev.day!==e.day||prev.source!==e.source||prev.strong!==e.strong||prev.full!==e.full))throw new TypeError('conflicting evidence id');
    unique.set(e.id,e);
  }
  const byPoem=new Map<string,{count:number;strong:boolean;fullDays:Set<string>}>();
  for(const e of unique.values()){if(e.day>asOf)continue;let row=byPoem.get(e.poemId);if(!row){row={count:0,strong:false,fullDays:new Set()};byPoem.set(e.poemId,row);}row.count++;row.strong||=e.strong;if(e.full)row.fullDays.add(e.day);}
  return master.tags.map(t=>{let count=0,strongCount=0,fullCount=0,repeatedFullCount=0;const n=t.poemIds.length;for(const p of t.poemIds){const row=byPoem.get(p);if(row){count+=row.count;strongCount+=Number(row.strong);fullCount+=Number(row.fullDays.size>0);repeatedFullCount+=Number(row.fullDays.size>=2);}}const thresholds={bronze:10,silver:Math.max(20,Math.ceil(n/2)),gold:Math.max(50,n)};const tier:Tier=!n?'none':count>=thresholds.gold&&repeatedFullCount===n?'goldPlus':count>=thresholds.gold&&strongCount===n?'gold':count>=thresholds.silver&&strongCount>=Math.ceil(n/2)?'silver':count>=thresholds.bronze&&strongCount>=1?'bronze':'none';return {...t,count,strongCount,fullCount,repeatedFullCount,tier,thresholds};});
}
export function earnedAchievements(rows:readonly Achievement[]):Achievement[]{return rows.filter(x=>x.tier!=='none');}
