import {emptyMessage,filterLabels,reviewFilters,type ReviewFilter,type ReviewRow,type ReviewView} from './review-presentation.ts';
import './record-view.css';
import './record-v03.css';
type State = {status:'loading'|'error'|'notAvailable'}|{status:'ready';data:ReviewView};
/** Replacement for v0.2 ReviewPanel; keep filter state in History, not the modal. */
export function ResolvedReviewPanel({state,filter,onFilter,onOpen,onRetry,showKaruta=true}:{state:State;filter:ReviewFilter;onFilter:(value:ReviewFilter)=>void;onOpen:(poem:ReviewRow['poem'],origin:HTMLButtonElement)=>void;onRetry:()=>void;showKaruta?:boolean}){
 if(state.status!=='ready')return <div class="rv-message" role="status">{state.status==='loading'?'記録を読み込んでいます。':state.status==='error'?'記録を読み込めませんでした。':'この記録は利用できません。'}{state.status==='error'&&<button type="button" onClick={onRetry}>もう一度読み込む</button>}</div>;
 const {counts,filters}=state.data;
 const active=showKaruta || filter!=='karuta' ? filter : 'all';
 const selected=filters[active], message=emptyMessage(selected.empty);
 return <section class="rv-review" aria-label="要確認">
  <div class="rv-toolbar"><h2>要確認 <strong>{counts.all}</strong><small>首</small></h2></div>
  <div class="rv-filters" aria-label="確認対象の絞り込み">{reviewFilters.filter(f=>showKaruta||f!=='karuta').map(f=><button key={f} type="button" class="rv-chip" aria-pressed={active===f} onClick={()=>onFilter(f)}>{filterLabels[f]} {counts[f]}</button>)}</div>
  {selected.notice&&<div class="rv-review-coverage" role="status"><p>{selected.notice}（確認できた範囲）</p><button type="button" onClick={onRetry}>もう一度読み込む</button></div>}
  {message&&<p class="rv-message" role="status">{message}</p>}
  <ul class="rv-review-list">{selected.rows.map(row=><li key={row.poem.poemId}><button type="button" class="rv-review-row" aria-haspopup="dialog" onClick={e=>{e.currentTarget.focus({preventScroll:true});onOpen(row.poem,e.currentTarget);}}><span class="rv-no">{row.poem.cardNo}<small>番</small></span><span class="rv-review-content"><strong>{row.poem.title}</strong><span class="rv-reasons">{row.reasons.map(r=><span key={`${r.method}:${r.id}`} class="rv-reason rv-reason-v03"><span class="rv-method">{r.method}</span><span>{r.label}{r.note&&<small class="rv-reason-note">{r.note}</small>}</span></span>)}</span></span><span class="rv-chevron" aria-hidden="true">›</span></button></li>)}</ul>
 </section>;
}
