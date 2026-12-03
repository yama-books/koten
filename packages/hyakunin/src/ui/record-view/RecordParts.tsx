import type {ComponentChildren} from 'preact';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import './record-v03.css';
import {collectionCounts,collectionRows,takeTier,filteredReview,reviewCounts,kanjiNumber,firstTakeRate,type Collection,type Filter,type LoadState,type MajorTab,type Metric,type PoemRef,type PracticeStats,type ReviewInput} from './record-view-model.ts';
import {animateCollection,measureCollection} from './collection-motion.ts';
import './record-view.css';
export function RecordTabs({value,onChange,tabs=['習熟度','要確認','学習記録','データ管理']}:{value:MajorTab;onChange:(v:MajorTab)=>void;tabs?:readonly MajorTab[]}){
 return <nav class="rv-tabs" aria-label="記録の分類">{tabs.map(t=><button key={t} type="button" aria-pressed={value===t} onClick={()=>onChange(t)}>{t}</button>)}</nav>;
}
function StateMessage({status,onRetry}:{status:'loading'|'error'|'notAvailable';onRetry?:()=>void}){return <div class="rv-message" role="status">{status==='loading'?'記録を読み込んでいます。':status==='error'?'記録を読み込めませんでした。':'この記録は利用できません。'}{status==='error'&&onRetry&&<button type="button" onClick={onRetry}>読み直す</button>}</div>;}
export function Metrics({items}:{items:readonly Metric[]}){return <dl class="rv-metrics">{items.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value??'—'}{m.value!==null&&m.unit&&<small>{m.unit}</small>}</dd></div>)}</dl>;}
export function TakenCards<T extends PoemRef>({cards,state,only,onOnlyChange,onOpen,renderFace,onRetry,heading}:{cards:readonly T[];state:LoadState<Collection>;only:boolean;onOnlyChange:(v:boolean)=>void;onOpen:(poem:T,origin:HTMLButtonElement)=>void;renderFace:(poem:T)=>ComponentChildren;onRetry?:()=>void;/** 見出し。渡すと「取れた札のみ表示」と同じ行に置く（行を節約する）。 */heading?:ComponentChildren}){
 const grid=useRef<HTMLUListElement>(null), previous=useRef<Map<string,DOMRect>|null>(null), animations=useRef<Animation[]>([]);
 const lastRects=useRef<Map<string,DOMRect>|null>(null), lastConfirmed=useRef<Set<string>|null>(null);
 const confirmedKey=state.status==='ready'?cards.filter(p=>state.data.confirmed.has(p.cardNo)).map(p=>p.poemId).sort().join(','):'';
 useLayoutEffect(()=>{
  if(state.status!=='ready'){lastRects.current=null;lastConfirmed.current=null;return;}
  const now=new Set(confirmedKey?confirmedKey.split(','):[]);
  const gained=new Set(lastConfirmed.current?[...now].filter(id=>!lastConfirmed.current!.has(id)):[]);
  const from=previous.current??lastRects.current;
  for(const a of animations.current.splice(0))a.cancel();
  lastRects.current=measureCollection(grid.current);
  animateCollection(grid.current,from,animations.current,gained);
  previous.current=null;lastConfirmed.current=now;
  return()=>{for(const a of animations.current.splice(0))a.cancel();};
 },[only,state.status,confirmedKey]);
 if(state.status!=='ready')return <>{heading}<StateMessage status={state.status} onRetry={onRetry}/></>;
 const counts=collectionCounts(cards,state.data), rows=collectionRows(cards,state.data,only);
 const takes=state.data.counts, showRetained=state.data.retainedLegend!==false;
 const atLeast=(n:number)=>takes?cards.filter(p=>(takes.get(p.cardNo)??0)>=n).length:0;
 return <section class="rv-collection" aria-label="札一覧">
 <div class="rv-toolbar rv-collection-head">{heading}<button type="button" class="rv-chip" aria-pressed={only} onClick={()=>{for(const a of animations.current.splice(0))a.cancel();previous.current=measureCollection(grid.current);onOnlyChange(!only);}}><span aria-hidden="true" class="rv-chip-check">{only?'✓':''}</span>取れた札のみ表示</button></div>
 <Metrics items={[{label:'取れた札',value:counts.confirmed,unit:'/ 100首'},...(takes?[{label:'10回以上',value:atLeast(10),unit:'首'},{label:'30回以上',value:atLeast(30),unit:'首'}]:[]),...(showRetained?[{label:'日を空けて再確認済み',value:counts.retained,unit:'首'}]:[])]}/>
 <div class="rv-meter" role="meter" aria-label="取れた札" aria-valuemin={0} aria-valuemax={100} aria-valuenow={counts.confirmed}><span style={{width:`${counts.confirmed}%`}}/></div>
 <p class="rv-muted">{state.data.sourceLabel}</p>
 {rows.length===0&&<p class="rv-message">ヒントなしで取れた札がここに並びます。</p>}
 <ul ref={grid} class="rv-deck">{rows.map(({poem,confirmed,retained})=><li key={poem.poemId} data-record-card={poem.poemId}><button type="button" class="rv-card" aria-haspopup="dialog" aria-label={`第${kanjiNumber(poem.cardNo)}首、${retained?'再確認済み':confirmed?'確認済み':'未確認'}${takes?`、${takes.get(poem.cardNo)??0}回`:''}`} onClick={e=>onOpen(poem,e.currentTarget)}><span class={`rv-card-face ${confirmed?'rv-confirmed':'rv-unconfirmed'}`} data-takes={takeTier(takes?.get(poem.cardNo))} aria-hidden="true">{confirmed?renderFace(poem):<span class="rv-kanji">{kanjiNumber(poem.cardNo)}</span>}</span><span class="rv-card-number" aria-hidden="true">{confirmed?kanjiNumber(poem.cardNo):'　'}{retained&&<span class="rv-retained">✓</span>}</span></button></li>)}</ul>
 {(takes||showRetained)&&<p class="rv-muted rv-legend">{takes&&<><span class="rv-legend-frame" data-takes="10" aria-hidden="true"/>10回以上{'　'}<span class="rv-legend-frame" data-takes="30" aria-hidden="true"/>30回以上{'　'}</>}{showRetained&&'✓ 日を空けて再確認済み'}</p>}</section>;
}
export function ReviewPanel({state,filter,onFilter,onOpen,onRetry,coverageNotice}:{state:LoadState<readonly ReviewInput[]>;filter:Filter;onFilter:(v:Filter)=>void;onOpen:(poem:PoemRef,origin:HTMLButtonElement)=>void;onRetry?:()=>void;coverageNotice?:string}){
 if(state.status!=='ready')return <StateMessage status={state.status} onRetry={onRetry}/>;
 const counts=reviewCounts(state.data),rows=filteredReview(state.data,filter);
 const filters:[Filter,number][]=[['すべて',counts.all],['暗唱',counts.recitation],['かるた',counts.karuta]];
 return <section class="rv-review" aria-label="要確認"><div class="rv-toolbar"><h2>要確認 <strong>{counts.all}</strong><small>首</small></h2></div>{coverageNotice&&<p role="status" class="rv-muted">{coverageNotice}（確認できた範囲）</p>}<div class="rv-filters" aria-label="確認対象の絞り込み">{filters.map(([f,n])=><button type="button" key={f} class="rv-chip" aria-pressed={filter===f} onClick={()=>onFilter(f)}>{f} {n}</button>)}</div>
 {rows.length===0&&<p class="rv-message">{coverageNotice?'取得できた記録に該当する歌はありません。':counts.all?'該当する歌はありません。':'要確認の歌はありません。'}</p>}
 <ul class="rv-review-list">{rows.map(row=><li key={row.poem.poemId}><button type="button" class="rv-review-row" aria-haspopup="dialog" onClick={e=>onOpen(row.poem,e.currentTarget)}><span class="rv-no">{row.poem.cardNo}<small>番</small></span><span class="rv-review-content"><strong>{row.poem.title}</strong><span class="rv-reasons">{row.reasons.map(r=><span key={`${r.method}:${r.id}`} class="rv-reason"><span class="rv-method">{r.method}</span>{r.label}</span>)}</span></span><span aria-hidden="true" class="rv-chevron">›</span></button></li>)}</ul></section>;
}
export function PracticePanel({state,onRetry}:{state:LoadState<PracticeStats>;onRetry?:()=>void}){if(state.status!=='ready')return <StateMessage status={state.status} onRetry={onRetry}/>;const s=state.data;return <Metrics items={[{label:'取った札の累計',value:s.taken,unit:'枚'},{label:'出題数',value:s.total,unit:'問'},{label:'お手つき',value:s.mistakes,unit:'回'},{label:'決まり字の確認',value:s.recallCount,unit:'回'},{label:'一度で取れた割合',value:firstTakeRate(s),unit:'%'}]}/>;}
type LearningMethod='暗唱'|'かるた'|'決まり字';
/** 学習記録（2026-12-04 利用者指示で整理）。暗唱・かるた・決まり字をタブで切り替え、それぞれを見出しつきの面に並べる。 */
export function LearningPanel({recitation,karuta,mission,method,onMethodChange,showKaruta=true}:{recitation:ComponentChildren;karuta:ComponentChildren;mission?:ComponentChildren;method?:LearningMethod;onMethodChange?:(value:LearningMethod)=>void;showKaruta?:boolean}){
 const methods:LearningMethod[]=showKaruta?(mission?['暗唱','かるた','決まり字']:['暗唱','かるた']):['暗唱'];
 const [local,setLocal]=useState<LearningMethod>('暗唱');const wanted=method??local;const current=methods.includes(wanted)?wanted:'暗唱';
 const set=(m:LearningMethod)=>{setLocal(m);onMethodChange?.(m);};
 return <section class="rv-learning">{methods.length>1&&<div class="rv-segment" role="group" aria-label="学習記録の種類">{methods.map(m=><button key={m} type="button" aria-pressed={current===m} onClick={()=>set(m)}>{m}</button>)}</div>}
  <div hidden={current!=='暗唱'}><LearningSection title="暗唱の記録" note="これまでに答えた暗唱の記録です。">{recitation}</LearningSection></div>
  {showKaruta&&<div hidden={current!=='かるた'}>{karuta}</div>}
  {showKaruta&&mission&&<div hidden={current!=='決まり字'}>{mission}</div>}</section>;
}
export function LearningSection({title,note,children}:{title:string;note?:string;children:ComponentChildren}){
 return <section class="rv-learning-section"><h2 class="rv-learning-title">{title}</h2>{note&&<p class="rv-muted">{note}</p>}{children}</section>;
}
