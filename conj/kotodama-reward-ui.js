import {cardModel,phraseLines,renderDetail,setFoil,connectPager} from "./kotodama-release/card-detail.mjs?v=20270101-use";
import {buildSeries} from "./kotodama-release/series-catalog.mjs?v=20270101-use";
import {buildPreview,compileTips,GRAMMAR,SLOTS} from "./kotodama-release/tip-shells.mjs";
import {createCardEntryIcon,cardEntryLabel} from "./kotodama-release/card-entry-icon.mjs";
import {POLICY,absorbAnswers,applyReleaseAnswer,exampleReady,rewardCandidate} from "./kotodama-release/reward-bridge.mjs?v=20270101-use";
import {createHiddenFx} from "./kotodama-hidden-fx.mjs?v=card-release-20261216";

(function(){
"use strict";
if(new URLSearchParams(location.search).get("kotodama")==="0")return;
const core=window.KotodamaCore, backgrounds=[{"id":"BG-089","title":"蟹と水草","file":"bg-089-crab-water-grasses.webp"},{"id":"BG-090","title":"蓮の花と葉","file":"bg-090-lotus-pond.webp"},{"id":"BG-091","title":"蔦の葉","file":"bg-091-ivy-vines.webp"},{"id":"BG-093","title":"春はあけぼの","file":"bg-093-pillow-book-spring-dawn.webp"},{"id":"BG-094","title":"夏は夜","file":"bg-094-pillow-book-summer-night.webp"},{"id":"BG-095","title":"秋は夕暮れ","file":"bg-095-pillow-book-autumn-dusk.webp"},{"id":"BG-096","title":"冬はつとめて","file":"bg-096-pillow-book-winter-morning.webp"},{"id":"BG-097","title":"七宝文様風","file":"bg-097-shippo-pattern.webp"}];
function storageAdapter(core,storage,locks,records,catalog){
 const KEY="koten:conj:kotodama:trial:v1",LEGACY=KEY+":pending:";
 function read(){const raw=storage.getItem(KEY);if(raw===null)return core.initialState();const s=JSON.parse(raw);core.checkState(s);return s}
 // merged: also take in the answers other devices sent. Not needed after an answer on this device.
 function reconcile(merged=false){
   return locks.request(KEY,async()=>{
     const before=read();
     const legacy=[];
     for(let i=0;i<storage.length;i++){
       const key=storage.key(i);
       if(key?.startsWith(LEGACY))legacy.push(key);
     }
     // Read the answers first: one saved in between is then still in the inbox below, never only in the record.
     const answers=merged?records.read(storage).events:null;
     const pending=records.readRewardInbox(storage);
     let state=before;
     if(answers)state=absorbAnswers(state,answers,trialCatalog,new Set(pending.map(event=>event.id)));
     const granted=[];
     const settledLegacy=[];
     if(legacy.length){
       const durable=new Set(records.read(storage).events.map(event=>event.id));
       const recovery=legacy.filter(key=>durable.has(key.slice(LEGACY.length)))
         .map(key=>({key,event:JSON.parse(storage.getItem(key))}))
         .sort((a,b)=>a.event.at.localeCompare(b.event.at)||a.event.id.localeCompare(b.event.id));
       for(const {key,event} of recovery){
         if(key!==LEGACY+event.id)continue;
         state=core.applyAnswer(state,event,catalog).state;
         settledLegacy.push(key);
       }
     }
     for(const event of pending){
       const result=event.version===POLICY.version
         ?applyReleaseAnswer(state,event,trialCatalog)
         :core.applyDirectAnswer(state,event);
       state=result.state;
       granted.push(...result.granted);
     }
     if(state!==before)storage.setItem(KEY,JSON.stringify(state));
     // A failed cleanup is harmless. The saved answer IDs make replay idempotent.
     for(const key of settledLegacy){try{storage.removeItem(key)}catch{}}
     if(pending.length)try{await records.acknowledgeRewards(storage,new Set(pending.map(event=>event.id)))}catch{}
     return {state,granted};
   });
 }
 return {KEY,read,reconcile};
}
let ctx=null,store=null;
// The all-cards preview is for local design work only, never on the public site.
const localHost=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const preview=localHost&&new URLSearchParams(location.search).get("cardPreview")==="1";
const catalog=core.IDS.flatMap((grammarId,i)=>["N","R"].flatMap((rank,j)=>[0,1,2].map(k=>({id:grammarId+":"+rank+":"+k,grammarId,rank,fixed:k===0,pool:true,noteIndex:j*3+k,paper:i%4,bg:backgrounds[(i+j*3+k)%backgrounds.length]}))));
const {cards:seriesCards}=buildSeries();
const samples=buildPreview(SLOTS,GRAMMAR);
const approvedTips=compileTips(SLOTS,GRAMMAR,[]).cards;
const sampleText=[
  "短い原稿の表示例です。「　」や句読点の位置を確認できます。",
  "長い原稿の表示例です。ここには一枚につき一つの知識が入ります。小さな画面では文章が縦の列に折り返されます。「引用の括弧」や読点、句点を含む文章でも、行の間隔と読みやすさを確かめられます。"
];
const sampleCards=preview?["keri","zu"].flatMap((id,index)=>{
  const slot=samples.find(card=>card.grammarId===id&&!approvedTips.some(tip=>tip.cardId===card.cardId));
  return slot?[{...slot,rank:"N",text:sampleText[index]}]:[];
}):[];
const trialCatalog=[...seriesCards,...approvedTips,...sampleCards].map(model=>{
  const old=catalog.find(card=>card.id===model.cardId);
  const paper=core.IDS.indexOf(model.grammarId)%4;
  // Old N colour variants (N:1, N:2) and completion cards stay for holders but are no longer drawn.
  const active=model.kind!=="complete"&&!model.previewOnly&&!(model.legacy&&model.rank==="N");
  return {...(old||{bg:backgrounds.find(bg=>bg.id===model.bgId)||backgrounds[paper],paper}),...model,id:model.cardId,
    rank:model.rank||"N",eligible:active,backTemplate:model.legacy?"table":model.backTemplate};
});
const trialById=new Map(trialCatalog.map(card=>[card.id,card]));
const kindLabel=v=>({form:v.form,complete:"完成札",tip:"知識札",example:"用例札"})[v.kind]||"";
const word=v=>v.surfaces?.join("・")||item(v.grammarId).lemma;
const canOpen=v=>owned(v.id)>0||preview;
const $=id=>document.getElementById(id), el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e};
let state=core.initialState();
function label(x){return x.lemma+(/^(nari_|tari_)/.test(x.id)?"（"+x.meaning+"）":"")}
function item(id){return ctx.items.find(x=>x.id===id)}
function setStatus(t){if($("kdStatus"))$("kdStatus").textContent=t}

let seenCards=null;
const cardTotal=()=>Object.values(state.inventory).reduce((sum,record)=>sum+record.total,0);
function rememberCards(total){
  seenCards=total;
  try{if(store)localStorage.setItem(store.KEY+":seen-card-total",String(total))}catch{}
}
function updateCardBadge(){
  const total=cardTotal();
  const open=$("kdCollection").open;
  if(seenCards===null||seenCards>total||(open&&total!==seenCards))rememberCards(total);
  const unread=total-seenCards;
  const badge=$("kdBadge");
  badge.textContent=unread||"";
  badge.hidden=!unread;
  $("kdEntry").setAttribute("aria-label",cardEntryLabel(unread));
}


// Card design keys. Families group the printed meanings so colour and crest follow the grammar.
const FAMILY={ru_aux:"voice",raru_aux:"voice",su_aux:"voice",sasu_aux:"voice",shimu_aux:"voice",
  zu:"neg",ji_aux:"neg",maji_aux:"neg",
  mu_aux:"guess",muzu_aux:"guess",mashi_aux:"guess",kemu_aux:"guess",ramu_aux:"guess",beshi_aux:"guess",
  rashi_aux:"guess",meri_aux:"guess",nari_hearsay_aux:"guess",
  ki_aux:"past",keri:"past",tsu_aux:"past",nu_aux:"past",tari_comp_aux:"past",ri_aux:"past",
  mahoshi_aux:"wish",tashi_aux:"wish",nari_assert_aux:"assert",tari_assert_aux:"assert",gotoshi_aux:"assert"};
const family=id=>FAMILY[id]||"past";
const romaji=id=>id.replace(/_(aux|comp|hearsay|assert)$/,"").replace(/_.*/,"").toUpperCase();
const SLOTS_ORDER=["未然","連用","終止","連体","已然","命令","体言"];
function connectionSlots(text){return SLOTS_ORDER.map((s,i)=>text.includes(s)?i:-1).filter(i=>i>=0)}
const SVG_NS="http://www.w3.org/2000/svg";
function svgEl(tag,attrs){const n=document.createElementNS(SVG_NS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);return n}
// Circle crest (D). The ring style follows the meaning family; dots on the rim mark the connection.
function crest(fam,slots){
  const s=svgEl("svg",{viewBox:"0 0 100 100",class:"kd-crest","aria-hidden":"true"});
  const ring=(r,extra={})=>svgEl("circle",{cx:50,cy:50,r,fill:"none",...extra});
  if(fam==="past")s.append(ring(41,{class:"kd-crest-echo",transform:"translate(-5 0)"}),ring(44),ring(36,{class:"kd-crest-thin"}));
  else if(fam==="neg")s.append(ring(44,{"stroke-dasharray":"220 56.5","transform":"rotate(-62 50 50)"}),ring(36,{class:"kd-crest-thin"}));
  else if(fam==="guess")s.append(ring(44,{"stroke-dasharray":"0.1 5.3","stroke-linecap":"round",class:"kd-crest-dots"}),ring(36,{class:"kd-crest-thin"}));
  else if(fam==="voice")s.append(ring(38,{transform:"translate(-6 0)"}),ring(38,{transform:"translate(6 0)",class:"kd-crest-thin"}));
  else if(fam==="wish"){s.append(ring(40),ring(33,{class:"kd-crest-thin"}));for(let i=0;i<5;i++){const a=(i*72-90)*Math.PI/180;s.append(ring(4.2,{cx:50+46*Math.cos(a),cy:50+46*Math.sin(a),class:"kd-crest-thin"}))}}
  else s.append(ring(44),ring(40),svgEl("circle",{cx:50,cy:50,r:33,class:"kd-crest-disk"}));
  SLOTS_ORDER.forEach((_,i)=>{
    const a=(i*360/SLOTS_ORDER.length-90)*Math.PI/180, on=slots.includes(i), r=on?3:1.1;
    s.append(svgEl("circle",{cx:50+48*Math.cos(a),cy:50+48*Math.sin(a),r,class:on?"kd-crest-slot kd-on":"kd-crest-slot"}));
  });
  return s;
}

// Keep each sense whole and the separator at its end, so a line never starts with ・ or breaks inside a sense.
function senseSpans(text){
  const senses=text.split("・");
  return senses.map((m,i)=>{
    const part=el("span","kd-fc-sense",m);
    if(i<senses.length-1)part.append(el("span","kd-fc-dot","・"));
    return part;
  });
}
// Re-set the shared front fields as one composition: no pasted white strips, no breaks inside a meaning.
function composeFront(content,model,v,x){
  const pick=c=>content.querySelector("."+c);
  const pos=pick("kc-pos"),word=pick("kc-word"),form=pick("kc-form"),meaning=pick("kc-meaning"),
    connection=pick("kc-connection"),title=pick("kc-title"),rank=pick("kc-rank");
  const fam=family(v.grammarId);
  content.dataset.family=fam;
  content.dataset.kind=v.kind||"";
  const head=el("span","kd-fc-head");
  head.append(pos);
  if(x.kind)head.append(el("span","kd-fc-type",x.kind));
  const no=el("span","kd-fc-no","No."+String(core.IDS.indexOf(v.grammarId)+1).padStart(2,"0"));
  no.setAttribute("aria-hidden","true");
  const center=el("span","kd-fc-center");
  const lines=model.example?.lines;
  if(lines)center.append(phraseNode(lines));
  else center.append(crest(fam,connectionSlots(model.connection)),word);
  const latin=el("span","kd-fc-latin",romaji(v.grammarId));
  latin.setAttribute("aria-hidden","true");
  const foot=el("span","kd-fc-foot");
  if(lines){
    // An example card names the auxiliary as it is used here, and where the phrase comes from.
    foot.append(el("span","kc-form",model.lemma+"・"+model.example.form));
    meaning.replaceChildren(...senseSpans(model.example.meaning));
    connection.replaceChildren(el("span","kd-fc-conn",model.example.credit));
  }else{
    meaning.replaceChildren(...senseSpans(model.meaning));
    connection.replaceChildren(el("span","kd-fc-label","接続"),document.createTextNode(" "),el("span","kd-fc-conn",model.connection));
  }
  if(form)foot.append(form);
  foot.append(meaning,connection);
  // Completion shows as the gold SR frame; the old 完成 ribbon collided with the heading.
  content.replaceChildren(...[head,no,center,latin,foot,title,rank].filter(Boolean));
}

// The phrase of an example card, one column per line, with the auxiliary marked.
function phraseNode(lines){
  const box=el("span","kd-phrase");
  box.style.setProperty("--kd-phrase-length",String(Math.max(...lines.map(line=>line.join("").length))));
  for(const [before,key,after] of lines){
    const line=el("span","kd-phrase-line");
    line.append(before);
    if(key)line.append(el("em","",key));
    line.append(after);
    box.append(line);
  }
  return box;
}
const exampleOf=v=>(item(v.grammarId).auxExamples||[]).find(e=>e.id===v.exampleId);

// cover: the tile stands for its auxiliary in the list, so it always shows the auxiliary itself.
function card(v,cover=false){
  const plain=v.rank==="N";
  const frame=el("span","kd-tile kd-"+v.rank+(plain?" kd-first kd-paper-"+v.paper:"")+(v.kind==="complete"?" kd-complete":"")+(v.kind==="basic"?" kd-basic":""));
  frame.dataset.family=family(v.grammarId);
  const title=word(v);
  frame.style.setProperty("--kd-glyphs",String([...title].length));
  if(!plain){
    const image=el("img","kd-bg");
    image.src="./kotodama-bg/"+v.bg.file;
    image.alt="";
    image.loading="lazy";
    frame.append(image);
  }
  const lines=v.kind==="example"&&!cover?phraseLines(v,exampleOf(v)):null;
  if(lines)frame.classList.add("kd-example");
  frame.append(lines?phraseNode(lines):el("span","kd-word",title),el("span","kd-rank",v.rank==="N"?"★ N":v.rank==="SR"?"★★★ SR":"★★ R"));
  // On the face, name only the form. Kind names (完成札・知識札) stay in labels and notices.
  if(v.kind==="form"&&v.form)frame.append(el("span","kd-kind",v.form));
  return frame;
}

// The list shows the highest card held. Within a rank: example, then the plain word, then forms.
const RANKS=["N","R","SR","UR"], KINDS=["form","complete","variant","basic","example"];
const topCard=cards=>cards.reduce((top,v)=>
  (RANKS.indexOf(v.rank)-RANKS.indexOf(top.rank)||KINDS.indexOf(v.kind)-KINDS.indexOf(top.kind))>0?v:top);
let filter="all", expanded=null, gallerySnapshot="";
const owned=id=>state.inventory[id]?.total??0;
function lockedCard(word,kind){
  const locked=el("span","kd-tile kd-locked-face");
  locked.style.setProperty("--kd-glyphs",String([...word].length));
  locked.append(el("span","kd-word",word),icon("lock"));
  if(kind)locked.append(el("span","kd-kind",kind));
  return locked;
}
function variants(group,column=0,columns=1){
  const panel=el("section","kd-variants");
  panel.id="kdVariants";
  // A tinted tray in the family colour, with a notch under the opened auxiliary.
  panel.dataset.family=family(group);
  panel.style.setProperty("--kd-notch",((column+.5)/columns*100).toFixed(2)+"%");
  panel.setAttribute("aria-label",label(item(group)));
  const grid=el("div","kd-variant-grid");
  const series=trialCatalog.filter(v=>v.grammarId===group&&(v.eligible||v.previewOnly||owned(v.id))
    &&(!v.legacy||v.rank==="R"||owned(v.id)));
  panel.append(el("h4","kd-series-title",label(item(group))+"のカード"),
    el("p","kd-series-progress",series.filter(v=>owned(v.id)).length+" / "+series.length+"枚"));
  if(series.some(v=>v.kind==="example"&&!owned(v.id)))panel.append(el("p","kd-series-hint",exampleReady(state.release,group)
    ?"用例札は、ほかのカードを集めるほど出やすくなります。"
    :"用例札は、"+POLICY.exampleModes+"つ以上の出題モードで正解すると出るようになります。"));
  const view=series.filter(canOpen);
  for(const v of series){
    const total=owned(v.id);
    const open=canOpen(v);
    const button=el(open?"button":"div","kd-art");
    button.id="kd-art-"+v.id;
    const name=[word(v),kindLabel(v)].filter(Boolean).join("・");
    if(open){
      button.type="button";
      button.setAttribute("aria-label",name+(total?" "+total+"枚":" 試し見る"));
      button.onclick=()=>detail(v,button,view);
      button.append(card(v));
    }else{
      const cover=lockedCard(word(v),kindLabel(v));
      cover.setAttribute("aria-hidden","true");
      button.append(cover,el("span","kd-sr",name+" 未獲得"));
    }
    if(total>1)button.append(el("span","kd-art-quantity","×"+total));
    grid.append(button);
  }
  panel.append(grid);
  return panel;
}

function animateGallery(gallery,before){
  const viewport=$("kdCollectionScroll").getBoundingClientRect();
  for(const tile of gallery.children){
    const next=tile.getBoundingClientRect();
    if(next.bottom<viewport.top||next.top>viewport.bottom)continue;
    const previous=before.get(tile.id);
    if(!previous){
      tile.animate([{opacity:.7,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:160,easing:"ease-out"});
      continue;
    }
    const x=previous.left-next.left,y=previous.top-next.top;
    if(Math.abs(x)>1||Math.abs(y)>1)
      tile.animate([{transform:"translate("+x+"px,"+y+"px)"},{transform:"none"}],{duration:200,easing:"ease-out"});
  }
}


function render(animate=false){
  const gallery=$("kdGallery");
  if(!gallery)return;
  updateCardBadge();
  const sealed=Object.values(state.packs).filter(pack=>pack.status==="sealed").length;
  $("kdPackCount").textContent=sealed?"未開封の旧パック "+sealed+"個（開封休止中）":"";
  $("kdPackCount").hidden=!sealed;
  if(!$("kdCollection").open)return;
  const columns=Number(getComputedStyle(gallery).getPropertyValue("--kd-gallery-cols"));
  const snapshot=JSON.stringify([filter,expanded,columns,state.inventory]);
  if(gallerySnapshot===snapshot)return;
  gallerySnapshot=snapshot;
  const focusId=gallery.contains(document.activeElement)?document.activeElement.id:"";
  const motion=animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const previous=motion?new Map([...gallery.children].map(tile=>[tile.id,tile.getBoundingClientRect()])):null;
  const fragment=document.createDocumentFragment();
  const groups=core.IDS.map(id=>({id,cards:trialCatalog.filter(v=>v.grammarId===id&&owned(v.id))}));
  $("kdProgress").textContent="獲得済み助動詞 "+groups.filter(group=>group.cards.length).length+"/"+groups.length+"種";
  $("kdTotals").textContent=cardTotal()+"枚 · "+Object.keys(state.inventory).length+"種";
  const visible=groups.filter(({cards})=>filter==="all"||(filter==="owned"&&cards.length)||(filter==="locked"&&!cards.length));
  const expandedIndex=visible.findIndex(group=>group.id===expanded);
  const panelAfter=expandedIndex<0?-1:Math.min(visible.length,Math.ceil((expandedIndex+1)/columns)*columns)-1;
  for(const [index,{id,cards}] of visible.entries()){
    const owned=cards.length>0;
    const open=expandedIndex===index;
    const x=item(id);
    const entry=el("button","kd-group"+(owned?"":" kd-locked"));
    entry.id="kd-group-"+id;
    entry.dataset.grammar=id;
    entry.dataset.family=family(id);
    entry.type="button";
    entry.setAttribute("aria-expanded",String(open));
    if(open)entry.setAttribute("aria-controls","kdVariants");
    entry.onclick=event=>{
      expanded=open?null:id;
      render(event.detail>0);
      if(!open){
        const panel=$("kdVariants"), scroller=$("kdCollectionScroll");
        if(panel.getBoundingClientRect().top+65>scroller.getBoundingClientRect().bottom)
          panel.scrollIntoView({block:"start"});
      }
    };
    const cover=el("span","kd-group-cover");
    if(owned)cover.append(card(topCard(cards),true));
    else cover.append(lockedCard(x.lemma));
    cover.setAttribute("aria-hidden","true");
    entry.append(cover,el("span","kd-sr",x.lemma));
    if(/^(nari_|tari_)/.test(id))entry.append(el("span","kd-group-meaning",x.meaning));
    entry.append(el("span",owned?"kd-group-count":"kd-sr",owned?cards.reduce((sum,v)=>sum+state.inventory[v.id].total,0)+"枚":"未獲得"));
    fragment.append(entry);
    if(index===panelAfter)fragment.append(variants(expanded,expandedIndex%columns,columns));
  }
  if(!fragment.childNodes.length)fragment.append(el("p","kd-empty",filter==="owned"?"獲得済みのカードはありません。":"すべての助動詞のカードを獲得しました。"));
  gallery.replaceChildren(fragment);
  if(focusId)$(focusId)?.focus({preventScroll:true});
  if(previous)animateGallery(gallery,previous);
}

function refresh(merged=false){
  if(!store)return Promise.resolve();
  return store.reconcile(merged).then(r=>{
    state=r.state;
    setStatus("");
    render();
    for(const {id} of r.granted)window.dispatchEvent(new CustomEvent("koten:conj-card",{detail:{id}}));
    if(r.granted.length)afterGrade(()=>showReward(r.granted.at(-1).id));
  }).catch(()=>setStatus("カード記録を読み込めません。学習記録には影響しません。"));
}

// Grading restores focus and paints its feedback before the non-modal notice.
function afterGrade(fn){requestAnimationFrame(()=>requestAnimationFrame(fn))}
let noticeTimer;
function hideReward(){
  clearTimeout(noticeTimer);
  $("kdReward").hidden=true;
}
function setCompactNotice(compact){
  for(const id of ["kdCompactNotice","compactCardNotice"])$(id).checked=compact;
  try{localStorage.setItem(store.KEY+":compact-notice",String(compact))}catch{}
}
// 初めは小さい通知。大きい通知を選んだ人だけ "false" が残っている。
function storedCompactNotice(){
  try{return localStorage.getItem(store?.KEY+":compact-notice")!=="false"}catch{return true}
}
function showReward(id){
  const v=trialById.get(id);
  if(!v)return;
  const notice=$("kdNotice");
  notice.textContent=word(v)+"の"+(kindLabel(v)||"カード")+"を獲得しました。";
  const banner=$("kdReward");
  const compact=$("kdCompactNotice").checked;
  banner.classList.toggle("kd-reward-compact",compact);
  $("kdRewardArt").replaceChildren(card(v,compact));
  $("kdRewardText").textContent=word(v)+" · "+(kindLabel(v)||"カード");
  $("kdSimplify").hidden=compact;
  clearTimeout(noticeTimer);
  if($("kdCollection").open)return;
  banner.hidden=false;
  noticeTimer=setTimeout(()=>{if(!banner.contains(document.activeElement))hideReward()},2400);
}

function icon(name){
  const node=document.createElementNS("http://www.w3.org/2000/svg","svg");
  node.setAttribute("viewBox","0 0 24 24");
  node.setAttribute("aria-hidden","true");
  const path=document.createElementNS(node.namespaceURI,"path");
  path.setAttribute("d",name==="cards"?"M8 3h11v14H8zM5 7H3v14h11v-2":name==="lock"?"M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6z":"M20 10a8 8 0 1 0-2 8M20 4v6h-6");
  node.append(path);
  return node;
}

function cardTableTarget(){
  return {panel:$("kdTablePanel"),table:$("kdKatsuyo"),body:$("kdFormBody"),
    left:$("kdTrackLeft"),right:$("kdTrackRight"),note:$("kdRowNote")};
}

function syncCardTable(){
  if(!$("kdDetail").open||$("kdTurn").dataset.face!=="back")return;
  if(!$("kdTablePanel").hidden)ctx.syncTable($("kdTablePanel"),$("kdKatsuyo"));
}

let cardAngle=0;
function cardPose(yaw,pitch=0){
  // Leave room for the nearer edge as perspective enlarges it during a tilt.
  const scale=1-Math.abs(pitch)/420;
  return "rotateX("+pitch+"deg) rotateY("+yaw+"deg) scale3d("+scale+","+scale+","+scale+")";
}
function flipCard(animate,direction=1){
  showCardFace($("kdTurn").dataset.face==="front",animate,cardAngle+direction*180);
}

// Trial values, to be tuned on devices: edge band per side, tap slop, tap time, tilt range.
const GESTURE={edge:.12,slop:8,tapMs:600,yaw:18,pitch:12};
const hiddenFx=createHiddenFx();
// Centre: tilt and light only. Left/right edge tap, the flip button or the keyboard turn the card.
function bindCardDrag(stage){
  const turn=$("kdTurn");
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let p=null;
  const clamp=v=>Math.max(-1,Math.min(1,v));
  stage.addEventListener("pointerdown",event=>{
    if(!event.isPrimary){settle(null);return}
    if(event.button!==0)return;
    const r=stage.getBoundingClientRect();
    const fx=(event.clientX-r.left)/r.width;
    const zone=fx<GESTURE.edge?-1:fx>1-GESTURE.edge?1:0;
    p={id:event.pointerId,x:event.clientX,y:event.clientY,t:performance.now(),zone,w:r.width,h:r.height,
      scrollable:turn.dataset.face==="back"&&stage.dataset.scrollable==="true",tilt:false};
    if(zone===0&&turn.dataset.face==="front"){
      const tile=$("kdFrontButton").firstElementChild.getBoundingClientRect();
      hiddenFx.down(event.clientX-tile.left,event.clientY-tile.top);
    }
  });
  stage.addEventListener("pointermove",event=>{
    if(p?.id!==event.pointerId)return;
    const dx=event.clientX-p.x, dy=event.clientY-p.y;
    if(!p.tilt){
      if(Math.hypot(dx,dy)<GESTURE.slop)return;
      hiddenFx.cancel();
      if(p.scrollable&&Math.abs(dy)>Math.abs(dx)){p=null;return}
      p.tilt=true;
      stage.setPointerCapture(p.id);
      turn.dataset.animate="false";
    }
    if(reduce.matches)return;
    const yaw=clamp(dx/(p.w*.5))*GESTURE.yaw, pitch=clamp(-dy/(p.h*.5))*GESTURE.pitch;
    turn.style.transform=cardPose(cardAngle+yaw,pitch);
    setFoil(stage,pitch,cardAngle+yaw);
  });
  const settle=event=>{
    if(!p||(event&&p.id!==event.pointerId))return;
    const {id,tilt,zone,t}=p, released=event?.type==="pointerup";
    p=null;
    if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
    if(released)hiddenFx.up();else hiddenFx.cancel();
    if(tilt){showCardFace(turn.dataset.face==="back",true,cardAngle);return}
    if(released&&zone&&performance.now()-t<=GESTURE.tapMs)flipCard(!reduce.matches,zone);
  };
  stage.addEventListener("click",event=>{
    // Pointer activation is handled above. Keyboard activation of the face still turns the card.
    if(!event.detail&&event.target.closest(".kd-front-button"))flipCard(false);
  });
  stage.addEventListener("pointerup",settle);
  stage.addEventListener("pointercancel",settle);
  stage.addEventListener("lostpointercapture",event=>{
    if(event.target===stage&&p?.tilt)settle({type:"pointercancel",pointerId:event.pointerId});
  });
  stage.addEventListener("contextmenu",event=>event.preventDefault());
  // iOS: a held finger on the front face must not start text selection, the loupe or the image callout,
  // which cancel the pointer. Pinch (two fingers) and scrolling the back face keep their default.
  stage.addEventListener("touchstart",event=>{
    if(event.touches.length===1&&turn.dataset.face==="front"&&event.cancelable)event.preventDefault();
  },{passive:false});
  stage.addEventListener("selectstart",event=>event.preventDefault());
  // Mobile toolbars fire resize while a finger is down; only a real width change ends the gesture.
  let lastWidth=innerWidth;
  window.addEventListener("resize",()=>{if(innerWidth!==lastWidth){lastWidth=innerWidth;settle(null)}},{passive:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden){settle(null);hiddenFx.cancel()}});
  $("kdDetail").addEventListener("close",()=>{if(!$("kdDetail").open){settle(null);hiddenFx.reset()}});
  reduce.addEventListener("change",()=>settle(null));
}


function showCardFace(back,animate=false,angle=back?180:0){
  const turn=$("kdTurn");
  const faceChanged=turn.dataset.face!==(back?"back":"front");
  cardAngle=angle;
  turn.dataset.animate=String(animate);
  turn.style.transform=cardPose(angle);
  setFoil($("kdStage"),0,angle,matchMedia("(prefers-reduced-motion: reduce)").matches);
  turn.dataset.face=back?"back":"front";
  if($(back?"kdFront":"kdBack").contains(document.activeElement))$("kdFlip").focus({preventScroll:true});
  $("kdFront").inert=back;
  $("kdBack").inert=!back;
  $("kdFlipText").textContent=back?"表面を見る":"裏面を見る";
  if(faceChanged&&back)requestAnimationFrame(syncCardTable);
}

function highlightCell({track,formIndex}){
  const row=$("kdFormBody").rows[formIndex];
  const cell=row?.querySelector(".adjv-combo-cell")||row?.querySelector(track==="sub"?".sub":".main,.single");
  if(!cell)return;
  row.classList.add("kd-example-row");
  const forms=cell.matches(".adjv-combo-cell")?cell.querySelectorAll(".display"):null;
  const target=forms?.length?forms[track==="sub"?1:0]:cell.querySelector(".display");
  (target||cell).classList.add("kd-example-cell");
}

let detailOpener="",detailCard=null,detailView=[],pager;
function renderCard(v,face){
  detailCard=v;
  const x=item(v.grammarId);
  const examples=x.auxExamples||[];
  const meanings=examples.filter(e=>e.exampleMeanings?.status==="audited").map(e=>({
    ...e,status:"audited",exampleMeanings:e.exampleMeanings.meanings,altMeanings:e.exampleMeanings.alt
  }));
  const model=cardModel(v,x,{owned:!!owned(v.id),preview,
    examples,meanings,approvedExampleIds:meanings.map(e=>e.id)});
  if(v.previewOnly&&preview){
    model.tip={heading:"表示見本",text:v.text};
    model.unavailable=false;
  }
  const flip=$("kdFrontButton"), artwork=card(v);
  const content=el("span","kd-front-content");
  artwork.append(content);
  flip.replaceChildren(artwork);
  const cardName=[model.word,kindLabel(v)].filter(Boolean).join("・");
  flip.setAttribute("aria-label",cardName+"の裏面を見る");
  $("kdTurn").dataset.rank=v.rank;
  const back=$("kdBack"), copy=$("kdVerticalCopy");
  renderDetail(model,x,{front:content,back,tablePanel:$("kdTablePanel"),copy},
    {renderTable:ctx.renderTable,tableTarget:cardTableTarget(),highlightCell});
  composeFront(content,model,v,x);
  hiddenFx.attach(artwork,v.id);
  $("kdTurn").dataset.family=back.dataset.family=family(v.grammarId);
  $("kdTurn").dataset.kind=v.kind||"";
  $("kdBackLatin").textContent=romaji(v.grammarId);
  $("kdBackType").textContent=x.kind?"助動詞・"+x.kind:"助動詞";
  back.classList.add("kd-series-back");
  copy.parentElement.hidden=copy.hidden;
  back.dataset.copy=String(!copy.hidden);
  back.dataset.paper=v.rank==="N"?"plain":"frame";
  back.style.setProperty("--kd-reverse-art",'url("./kotodama-bg/'+v.bg.file+'")');
  $("kdBackRank").textContent=v.rank;
  $("kdDetailTitle").textContent=cardName;
  $("kdCardCount").textContent=owned(v.id)?owned(v.id)+"枚":"プレビュー";
  $("kdBackWord").textContent=model.word;
  $("kdBackKind").textContent=model.form?model.lemma+"・"+model.form:kindLabel(v);
  const senses=el("span","kd-dd");
  senses.append(...senseSpans(model.meaning));
  $("kdMeaning").replaceChildren(el("span","kd-dl","意味"),document.createTextNode(" "),senses);
  $("kdConnection").replaceChildren(el("span","kd-dl","接続"),document.createTextNode(" "),el("span","kd-dd",model.connection));
  if($("kdDetail").open)$("kdDetail").scrollTop=0;
  showCardFace(face==="back");
  updateCardScroll();
  if(face==="back")requestAnimationFrame(syncCardTable);
}
function detail(v,opener,view){
  detailOpener=opener.id;
  detailView=view;
  renderCard(v,"front");
  $("kdDetail").showModal();
  updateCardScroll();
  pager.update();
}

function updateCardScroll(){
  const dialog=$("kdDetail");
  if(dialog.open)$("kdStage").dataset.scrollable=String(dialog.scrollHeight-dialog.clientHeight>4);
}

function mount(context){
  ctx=context;
  try{
    if(!navigator.locks?.request)throw Error("Web Locks unavailable");
    store=storageAdapter(core,localStorage,navigator.locks,ConjRecordTransfer,catalog);
    state=store.read();
  }catch(e){store=null}
  if(store){
    try{
      const saved=localStorage.getItem(store.KEY+":seen-card-total");
      if(saved!==null&&Number.isSafeInteger(Number(saved))&&Number(saved)>=0)seenCards=Number(saved);
    }catch{}
  }
  const entry=el("button","ghost icon-button kd-entry");
  entry.id="kdEntry";
  entry.type="button";
  entry.setAttribute("aria-haspopup","dialog");
  const badge=el("span","kd-badge");
  badge.id="kdBadge";
  badge.hidden=true;
  badge.setAttribute("aria-hidden","true");
  entry.append(createCardEntryIcon(),badge);
  const notice=el("span","kd-sr");
  notice.id="kdNotice";
  notice.setAttribute("role","status");
  $("openRecord").after(entry,notice);
  const reward=el("aside","kd-reward");
  reward.id="kdReward";
  reward.hidden=true;
  reward.innerHTML=`
    <button id="kdRewardDismiss" class="kd-reward-dismiss" type="button" aria-label="カード獲得通知を閉じる">
      <span id="kdRewardArt" class="kd-reward-art" aria-hidden="true"></span>
      <span><small>札を獲得</small><strong id="kdRewardText"></strong></span>
    </button>
    <button id="kdSimplify" type="button">カード通知を簡略化</button>`;

  const box=el("dialog","kd-dialog kd-collection");
  box.id="kdCollection";
  box.setAttribute("aria-labelledby","kdCollectionTitle");
  box.innerHTML=`
    <header class="kd-top">
      <h2 id="kdCollectionTitle">カード図鑑</h2>
      <button id="kdClose" type="button" autofocus>学習に戻る</button>
    </header>
    <div class="kd-collection-scroll" id="kdCollectionScroll">
      <p class="kd-muted">カードの記録は、学習記録の書き出しと QR での同期にも含まれます。</p>
      <p class="kd-muted" id="kdPackCount" hidden></p>
      <label class="kd-notice-setting"><input type="checkbox" id="kdCompactNotice"> カード通知を簡略化</label>
      <p id="kdStatus" role="status"></p>
      <section aria-labelledby="kdProgress" class="kd-album">
        <h3 id="kdProgress"></h3>
        <p id="kdTotals" class="kd-series-progress"></p>
        <div class="kd-filters" id="kdFilter" role="group" aria-label="図鑑の絞り込み">
          <button id="kd-filter-all" type="button" data-filter="all" aria-pressed="true">すべて</button>
          <button id="kd-filter-owned" type="button" data-filter="owned" aria-pressed="false">獲得済み</button>
          <button id="kd-filter-locked" type="button" data-filter="locked" aria-pressed="false">未獲得</button>
        </div>
        <div id="kdGallery"></div>
      </section>
    </div>`;

  const d=el("dialog","kd-dialog kd-detail");
  d.id="kdDetail";
  d.setAttribute("aria-labelledby","kdDetailTitle");
  d.innerHTML=`
    <header class="kd-top">
      <button id="kdDetailClose" type="button">図鑑に戻る</button>
      <button id="kdFlip" type="button" autofocus><span id="kdFlipText">裏面を見る</span></button>
    </header>
    <p id="kdDetailTitle" class="kd-sr"></p>
    <div class="kd-card-stage" id="kdStage">
      <div id="kdTurn" class="kd-turn">
        <div id="kdFront" class="kd-face kd-face-front"><button id="kdFrontButton" class="kd-art kd-front-button" type="button"></button></div>
        <div id="kdBack" class="kd-face kd-face-back" inert>
          <div class="kd-back-sheet" lang="ja">
            <div class="kd-back-heading">
              <span id="kdBackLatin" class="kd-back-latin" aria-hidden="true"></span>
              <h2 id="kdBackWord"></h2><span id="kdBackRank" class="kd-back-rank"></span>
              <p id="kdBackType" class="kd-back-type"></p>
              <p id="kdBackKind"></p>
              <p id="kdMeaning"></p>
              <p id="kdConnection"></p>
            </div>
            <section class="table-panel" id="kdTablePanel">
              <div class="table-title">活用表</div>
              <div class="track-heads" aria-hidden="true"><span id="kdTrackLeft"></span><span id="kdTrackRight"></span><span class="spacer">活用形</span></div>
              <table class="katsuyo" id="kdKatsuyo" aria-label="活用表"><tbody id="kdFormBody"></tbody></table>
              <div id="kdRowNote" class="row-note"></div>
            </section>
            <div class="kd-vertical-slot" hidden><div id="kdVerticalCopy" class="kd-vertical-copy"></div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="kd-pager">
      <button id="kdPrev" type="button">前へ</button>
      <div><span id="kdPagerCount"></span><p id="kdCardCount" class="kd-card-count"></p></div>
      <button id="kdNext" type="button">次へ</button>
    </div>
    <p class="kd-drag-hint">左右の端をタップして裏返す</p>`;

  document.body.append(box,d,reward);
  for(const id of ["kdCompactNotice","compactCardNotice"]){
    $(id).checked=storedCompactNotice();
    $(id).onchange=event=>setCompactNotice(event.target.checked);
  }
  $("cardNoticeSettings").hidden=false;
  $("kdSimplify").onclick=()=>{setCompactNotice(true);hideReward();$("next").focus({preventScroll:true})};
  $("kdRewardDismiss").onclick=()=>{
    const restore=reward.contains(document.activeElement);
    hideReward();
    if(restore)$("next").focus({preventScroll:true});
  };
  reward.addEventListener("focusout",event=>{
    if(reward.hidden||reward.contains(event.relatedTarget))return;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(hideReward,700);
  });
  $("next").addEventListener("click",hideReward);
  $("kdFlip").prepend(icon("flip"));
  const collectionScroll=$("kdCollectionScroll");
  let collectionTop=0, collectionFocus="";
  collectionScroll.addEventListener("focusin",event=>{if(event.target.id)collectionFocus=event.target.id});
  const openCollection=event=>{
    box.showModal();
    hideReward();
    render(event.detail>0);
    collectionTop=Math.min(collectionTop,collectionScroll.scrollHeight);
    $(collectionFocus)?.focus({preventScroll:true});
    collectionScroll.scrollTop=collectionTop;
    refresh();
  };
  const closeCollection=()=>{
    collectionTop=collectionScroll.scrollTop;
    box.close();
  };
  $("kdEntry").onclick=openCollection;
  $("kdClose").onclick=closeCollection;
  box.addEventListener("cancel",event=>{event.preventDefault();closeCollection()});
  box.addEventListener("close",()=>{
    if(box.open)return;
    gallerySnapshot="";
    $("kdGallery").replaceChildren();
    $("kdEntry").focus({preventScroll:true});
  });
  $("kdFilter").onclick=event=>{
    const button=event.target.closest("button[data-filter]");
    if(!button)return;
    filter=button.dataset.filter;
    for(const choice of $("kdFilter").children)choice.setAttribute("aria-pressed",String(choice===button));
    render(event.detail>0);
  };
  $("kdDetailClose").onclick=()=>d.close();
  d.addEventListener("close",()=>{if(!d.open)$(detailOpener)?.focus({preventScroll:true})});
  $("kdFlip").onclick=event=>flipCard(event.detail>0);
  bindCardDrag($("kdStage"));
  pager=connectPager({prev:$("kdPrev"),next:$("kdNext"),count:$("kdPagerCount")},
    ()=>({view:detailView,cardId:detailCard?.id,face:$("kdTurn").dataset.face}),
    (id,face)=>renderCard(trialById.get(id),face));
  $("kdTurn").addEventListener("transitionend",event=>{if(event.target===$("kdTurn"))syncCardTable()});
  window.addEventListener("resize",()=>requestAnimationFrame(()=>{syncCardTable();updateCardScroll();if(box.open&&expanded)render()}),{passive:true});
  document.fonts.ready.then(()=>{syncCardTable();updateCardScroll()});

  render();
  if(!store){
    setStatus("カード記録を安全に保存できない環境です。学習は通常どおり利用できます。");
    return;
  }
  refresh(true);
  window.addEventListener("koten:cards-merged",()=>refresh(true));
  window.addEventListener("storage",e=>{if(e.key===store.KEY||e.key===ConjRecordTransfer.KEY)refresh(true);else if(e.key===store.KEY+":seen-card-total"&&e.newValue!==null){const count=Number(e.newValue);if(Number.isSafeInteger(count)&&count>=0){seenCards=count;refresh()}}});
}

window.Kotodama={mount,candidate(x,correct,substantive){
  if(!ctx||!store||x?.pos!=="aux"||!core.IDS.includes(x.id))return null;
  return rewardCandidate(x.id,correct,{allowedIds:ctx.allowed(),teacher:ctx.teacher(),
    quiz:ctx.quiz(),substantive});
},complete(){refresh()},
isOpen(){return !!($("kdCollection")?.open||$("kdDetail")?.open)}};
})();
