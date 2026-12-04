/** Read-only display contracts. Never infer mastery or review eligibility here. */
export type Method = '暗唱' | 'かるた';
export type MajorTab = '習熟度' | '要確認' | '学習記録' | 'データ管理';
export type Filter = 'すべて' | Method;
export type LoadState<T> = {status:'loading'|'error'|'notAvailable'} | {status:'ready'; data:T};
export type PoemRef = {poemId:string; cardNo:number; title:string};
/** counts は札ごとの取った回数（あれば 10 回・30 回で枠の色を変える）。retainedLegend が false なら再確認の表示を出さない。 */
export type Collection = {confirmed:ReadonlySet<number>; retained:ReadonlySet<number>; sourceLabel:string; counts?:ReadonlyMap<number,number>; retainedLegend?:boolean};
/** 取った回数の段階（2026-12-04 利用者指示）：10 回・30 回。 */
export function takeTier(count:number|undefined):'30'|'10'|undefined{return (count??0)>=30?'30':(count??0)>=10?'10':undefined;}
export type ReviewReason = {id:string; method:Method; label:string};
/** Provider owns eligibility, reason labels and priority. First occurrence order is preserved. */
export type ReviewInput = {poem:PoemRef; reasons:readonly ReviewReason[]};
export type PracticeStats = {taken:number; total:number; first:number; mistakes:number; recallCount:number};
export type Metric = {label:string; value:number|string|null; unit?:string};
const digits=['','一','二','三','四','五','六','七','八','九'];
export function kanjiNumber(n:number):string {
  if (!Number.isInteger(n)||n<1||n>100) throw new RangeError('cardNo must be 1..100');
  if(n===100)return '百';
  const tens=Math.floor(n/10), ones=n%10;
  return (tens ? (tens===1?'':digits[tens])+'十':'')+digits[ones];
}
export function orderedDeck<T extends PoemRef>(cards:readonly T[]):T[] {
  if(cards.length!==100 || new Set(cards.map(p=>p.poemId)).size!==100 || new Set(cards.map(p=>p.cardNo)).size!==100 || cards.some(p=>!Number.isInteger(p.cardNo)||p.cardNo<1||p.cardNo>100)) throw new Error('Expected 100 unique cards');
  return [...cards].sort((a,b)=>a.cardNo-b.cardNo);
}
export function collectionRows<T extends PoemRef>(cards:readonly T[], collection:Collection, only:boolean){
  const deck=orderedDeck(cards);
  return deck.filter(p=>!only||collection.confirmed.has(p.cardNo)).map(poem=>({poem,confirmed:collection.confirmed.has(poem.cardNo),retained:collection.confirmed.has(poem.cardNo)&&collection.retained.has(poem.cardNo)}));
}
export function collectionCounts(cards:readonly PoemRef[], collection:Collection){const rows=collectionRows(cards,collection,false);return {confirmed:rows.filter(r=>r.confirmed).length,retained:rows.filter(r=>r.retained).length};}
export function combineReview(rows:readonly ReviewInput[]):ReviewInput[]{
  const byId=new Map<string,{poem:PoemRef;reasons:ReviewReason[]}>();
  for(const row of rows){if(!row.reasons.length)continue;let entry=byId.get(row.poem.poemId);if(!entry){entry={poem:row.poem,reasons:[]};byId.set(row.poem.poemId,entry);}
    for(const reason of row.reasons) if(!entry.reasons.some(r=>r.id===reason.id&&r.method===reason.method))entry.reasons.push(reason);
  }return [...byId.values()];
}
export function filteredReview(rows:readonly ReviewInput[],filter:Filter){return combineReview(rows).filter(r=>filter==='すべて'||r.reasons.some(x=>x.method===filter));}
export function reviewCounts(rows:readonly ReviewInput[]){return {all:filteredReview(rows,'すべて').length,recitation:filteredReview(rows,'暗唱').length,karuta:filteredReview(rows,'かるた').length};}
export function firstTakeRate(stats:PracticeStats):number|null{return stats.total===0?null:Math.round(100*stats.first/stats.total);}
