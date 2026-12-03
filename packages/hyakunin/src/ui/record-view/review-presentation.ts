/** UI contract for review-queue.ts §8. No eligibility, ranking or scoring here. */
export type ReviewFilter = 'all' | 'recite' | 'karuta';
export type Filter = 'すべて' | '暗唱' | 'かるた';
export type SourceStatus = 'ok' | 'empty' | 'failed' | 'unavailable';
export type EmptyState = 'incomplete' | 'no-history' | 'none' | null;
export type ReviewRow = Readonly<{ poem: Readonly<{poemId:string;cardNo:number;title:string}>; reasons: readonly Readonly<{id:string;method:'暗唱'|'かるた';label:string;note?:string}>[] }>;
export type ReviewMeta = Readonly<{counts:Readonly<Record<ReviewFilter,number>>;emptyState:Readonly<Record<ReviewFilter,EmptyState>>;sources:Readonly<{recite:SourceStatus;practice:SourceStatus;mission:SourceStatus}>}>;
export type ReviewView = Readonly<{ counts:Readonly<Record<ReviewFilter,number>>; filters:Readonly<Record<ReviewFilter,Readonly<{rows:readonly ReviewRow[];notice:string|null;empty:EmptyState}>>> }>;
export const reviewFilters = ['all','recite','karuta'] as const;
export const filterLabels:Readonly<Record<ReviewFilter,Filter>> = {all:'すべて',recite:'暗唱',karuta:'かるた'};
/** Caller supplies the authoritative domain converters, not a filtered copy of the all list. */
export function prepareReviewView<L extends ReviewMeta>(list:L, rows:(list:L,filter:ReviewFilter)=>readonly ReviewRow[], notice:(list:L,filter:ReviewFilter)=>string|null):ReviewView {
 const result = {} as Record<ReviewFilter,ReviewView['filters'][ReviewFilter]>;
 for(const filter of reviewFilters){
  const items=rows(list,filter); const count=list.counts[filter]; const empty=list.emptyState[filter];
  if(!Number.isSafeInteger(count)||count<0||items.length!==count||new Set(items.map(r=>r.poem.poemId)).size!==count)throw new Error('Review provider count/identity mismatch');
  if(items.some(r=>!r.reasons.length||new Set(r.reasons.map(x=>`${x.method}:${x.id}`)).size!==r.reasons.length||r.reasons.some(x=>filter!=='all'&&x.method!==filterLabels[filter])))throw new Error('Review provider reason/filter mismatch');
  if((count===0)!==(empty!==null))throw new Error('Review provider empty state mismatch');
  const coverage=notice(list,filter);
  const relevant=filter==='all'?[list.sources.recite,list.sources.practice,list.sources.mission]:filter==='recite'?[list.sources.recite]:[list.sources.practice,list.sources.mission];
  const failed=relevant.includes('failed');
  if(failed!==Boolean(coverage))throw new Error('Review provider coverage mismatch');
  const expected=count>0?null:failed?'incomplete':relevant.every(s=>s==='empty'||s==='unavailable')?'no-history':'none';
  if(empty!==expected)throw new Error('Review provider empty state/source mismatch');
  result[filter]={rows:items,notice:coverage,empty};
 }
 for(const filter of ['recite','karuta'] as const){
  const expected=new Map(result.all.rows.filter(r=>r.reasons.some(x=>x.method===filterLabels[filter])).map(r=>[r.poem.poemId,r.reasons.filter(x=>x.method===filterLabels[filter])]));
  if(expected.size!==result[filter].rows.length||result[filter].rows.some(r=>{const wanted=expected.get(r.poem.poemId);return !wanted||wanted.length!==r.reasons.length||r.reasons.some(x=>!wanted.some(y=>y.id===x.id&&y.label===x.label&&y.note===x.note));}))throw new Error('Review provider cross-filter mismatch');
 }
 return {counts:list.counts,filters:result};
}
export function emptyMessage(state:EmptyState):string|null{
 switch(state){case 'incomplete':return '読み込めた記録だけでは、要確認の歌があるか判断できません。';case 'no-history':return 'まだ学習記録がありません。';case 'none':return '要確認の歌はありません。';default:return null;}
}
