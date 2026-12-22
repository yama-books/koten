/** Independent reading of existing stores. No mutation or new DB. */
export type Source<T> = {status:'ok'|'empty';records:readonly T[]}|{status:'failed'|'unavailable'};
export type Loader<T> = (()=>Promise<readonly T[]>)|undefined;
export async function readSource<T>(load:Loader<T>):Promise<Source<T>>{
 if(!load)return {status:'unavailable'};
 try {const records=await load();if(!Array.isArray(records))throw new TypeError('Expected an array');return {status:records.length?'ok':'empty',records};}
 catch{return {status:'failed'};}
}
export async function readReviewSources<R,P,M>(loaders:{recite:Loader<R>;practice:Loader<P>;mission:Loader<M>}):Promise<{recite:Source<R>;practice:Source<P>;mission:Source<M>}>{
 const [recite,practice,mission]=await Promise.all([readSource(loaders.recite),readSource(loaders.practice),readSource(loaders.mission)]);
 return {recite,practice,mission};
}
/** View-only adapter for existing engine.score and readRecords. Never reimplement score. Cards taken in battles add to taken only. */
export function practiceMetrics<P,R>(records:{practice:readonly P[];recall:readonly R[]},battleTaken:number,score:(attempts:readonly P[])=>{taken:number;total:number;first:number;mistakes:number}){
 const {taken,total,first,mistakes}=score(records.practice);
 return {taken:taken+battleTaken,total,first,mistakes,recallCount:records.recall.length};
}
/** Use missionProgress.confirmed/retained verbatim. Q12/Q15 rules belong to missionProgress. */
export function missionCollection(progress:{confirmed:ReadonlySet<number>;retained:ReadonlySet<number>}){
 return {confirmed:progress.confirmed,retained:progress.retained,sourceLabel:'決まり字の習得で取れた札の記録'};
}
export function cardRefs<C extends {poem:{poemId:string;cardNo:number;ku:readonly string[]}}>(cards:readonly C[]){
 if(cards.length!==100||new Set(cards.map(c=>c.poem.poemId)).size!==100||new Set(cards.map(c=>c.poem.cardNo)).size!==100||cards.some(c=>!Number.isInteger(c.poem.cardNo)||c.poem.cardNo<1||c.poem.cardNo>100||!c.poem.ku[0]))throw new Error('Expected 100 distinct canonical cards');
 return cards.map(card=>({poemId:card.poem.poemId,cardNo:card.poem.cardNo,title:card.poem.ku[0]!,card}));
}
/** UI counters using actual event keys rather than HistorySummary.touchedCount (includes K). */
export function recitationMetrics(events:readonly {poemId:string;itemKey:string;kind:string}[], entries:readonly {poemId:string;conquered:boolean}[]){
 const known=new Set(entries.map(e=>e.poemId));
 const rows=events.filter(e=>known.has(e.poemId)&&(e.itemKey===`${e.poemId}:text`||e.itemKey===`${e.poemId}:author`));
 const text=rows.filter(e=>e.itemKey===`${e.poemId}:text`);
 const author=rows.filter(e=>e.itemKey===`${e.poemId}:author`);
 return [{label:'暗唱の記録がある歌',value:new Set(rows.map(e=>e.poemId)).size,unit:'首'},
 {label:'本文の記録がある歌',value:new Set(text.map(e=>e.poemId)).size,unit:'首'},
 {label:'本文完全制覇',value:entries.filter(e=>e.conquered).length,unit:'首'},
 {label:'作者の記録がある歌',value:new Set(author.map(e=>e.poemId)).size,unit:'首'},
 {label:'解答記録',value:rows.filter(e=>e.kind==='answer').length,unit:'件'}];
}
