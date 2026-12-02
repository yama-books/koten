
(function(){
"use strict";
if(new URLSearchParams(location.search).get("kotodama")!=="1")return;
const core=window.KotodamaCore, notes=[{"grammarId":"ru_aux","title":"四象の守護者・陽","tip":"らると意味は共通。四段・ナ変・ラ変の未然形に付く。"},{"grammarId":"raru_aux","title":"四象の守護者・陰","tip":"ると意味は共通。原則として四段・ナ変・ラ変以外の未然形に付く。"},{"grammarId":"su_aux","title":"万象の統率者・陽","tip":"さすと意味は共通。接続の分け方は、る・らると同じ。"},{"grammarId":"sasu_aux","title":"万象の統率者・陰","tip":"すと意味は共通。原則として四段・ナ変・ラ変以外の未然形に付く。"},{"grammarId":"shimu_aux","title":"万象の統率者・第三の印","tip":"す・さすと異なり、動詞の活用の種類を限定せず未然形に付く。"},{"grammarId":"zu","title":"虚無を統べる者","tip":"連体形の「ぬ」は完了の「ぬ」と同形。直前の接続を見て識別する。"},{"grammarId":"mu_aux","title":"未来を視る者","tip":"推量・意志などの判定には主語と文脈が手掛かりになる。"},{"grammarId":"muzu_aux","title":"未来を切り拓く者","tip":"むと近い意味を持つが、活用型が異なる。"},{"grammarId":"ji_aux","title":"拒絶の意志","tip":"打消推量と打消意志を、主語や文脈から見分ける。"},{"grammarId":"mashi_aux","title":"幻想世界の創造者","tip":"反実仮想では「せば」「ましかば」などの条件表現が手掛かりになる。"},{"grammarId":"mahoshi_aux","title":"願いの結晶","tip":"たしと同じ願望を表すが、まほしは未然形、たしは連用形に付く。"},{"grammarId":"ki_aux","title":"時の記憶者","tip":"自分が直接経験した過去を語るのが基本。カ変・サ変との接続には特殊な形がある。"},{"grammarId":"keri","title":"追憶の詠み手","tip":"伝え聞いた過去を表すことが多い。自分の気づきや詠嘆にも用いる。"},{"grammarId":"tsu_aux","title":"終焉を刻む者","tip":"意志的な動作の完了に用いられやすい。推量などを伴う場合は強意にもなる。"},{"grammarId":"nu_aux","title":"終焉を導く者","tip":"自然に起こる変化の完了に用いられやすい。つとの違いは絶対ではない。"},{"grammarId":"tari_comp_aux","title":"永劫の刻印","tip":"りと意味は共通。断定のたりとは接続が異なる。"},{"grammarId":"ri_aux","title":"不滅の残光","tip":"完了・存続のたりと意味は共通。サ変未然形・四段已然形に付く。"},{"grammarId":"kemu_aux","title":"失われし時の探究者","tip":"らむとの違いは時間。けむは過去の出来事やその原因を推量する。"},{"grammarId":"ramu_aux","title":"星霜の観測者","tip":"見えない現在の事柄や、現在起きている事柄の原因を推量する。"},{"grammarId":"beshi_aux","title":"天命の宣告","tip":"命令だけではなく推量・意志・可能・当然・適当も表す。文脈で判断する。"},{"grammarId":"maji_aux","title":"禁忌の門","tip":"べしに対応する否定的な意味を持つ。禁止だけに限定しない。"},{"grammarId":"rashi_aux","title":"真理の追跡者","tip":"推測の根拠が文中に示されることがある。"},{"grammarId":"meri_aux","title":"幻影の観測者","tip":"推定は主に視覚情報が手掛かり。聴覚情報を手掛かりとするなりと対比。"},{"grammarId":"nari_hearsay_aux","title":"幽玄の聴き手","tip":"耳で聞いた音や伝聞が判断の手掛かり。断定のなりとは接続も異なる。"},{"grammarId":"nari_assert_aux","title":"存在の定義者","tip":"体言・連体形に付く断定のなり。伝聞・推定のなりとは別の助動詞。"},{"grammarId":"tari_assert_aux","title":"存在の証明者","tip":"体言に付く断定のたり。連用形接続の完了・存続のたりと区別する。"},{"grammarId":"tashi_aux","title":"希望の灯火","tip":"まほしと同じ願望を表すが、たしは連用形に付く。"},{"grammarId":"gotoshi_aux","title":"森羅万象の鏡","tip":"比況だけでなく例示にも用いる。体言に付くときの「の」に注意。"}], backgrounds=[{"id":"BG-089","title":"蟹と水草","file":"bg-089-crab-water-grasses.webp"},{"id":"BG-090","title":"蓮の花と葉","file":"bg-090-lotus-pond.webp"},{"id":"BG-091","title":"蔦の葉","file":"bg-091-ivy-vines.webp"},{"id":"BG-093","title":"春はあけぼの","file":"bg-093-pillow-book-spring-dawn.webp"},{"id":"BG-094","title":"夏は夜","file":"bg-094-pillow-book-summer-night.webp"},{"id":"BG-095","title":"秋は夕暮れ","file":"bg-095-pillow-book-autumn-dusk.webp"},{"id":"BG-096","title":"冬はつとめて","file":"bg-096-pillow-book-winter-morning.webp"},{"id":"BG-097","title":"七宝文様風","file":"bg-097-shippo-pattern.webp"}];
function storageAdapter(core,storage,locks,readLedger,catalog){
 const KEY="koten:conj:kotodama:trial:v1",PREFIX=KEY+":pending:",LOCK=KEY;
 function read(){const raw=storage.getItem(KEY);if(raw===null)return core.initialState();const s=JSON.parse(raw);core.checkState(s);return s}
 function pending(event,candidate){if(!candidate||!candidate.correct||!core.IDS.includes(candidate.grammarId)||!candidate.allowedIds.includes(candidate.grammarId))return;storage.setItem(PREFIX+event.id,JSON.stringify({...candidate,id:event.id,at:event.at,saved:true}));}
 function cancel(id){storage.removeItem(PREFIX+id)}
 function exclusive(fn){if(!locks?.request)throw Error("安全な同時保存に未対応");return locks.request(LOCK,fn)}
 function reconcile(){return exclusive(()=>{const s=read();let next=s;const durable=new Set(readLedger().events.map(e=>e.id));const pending=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(PREFIX)){const e=JSON.parse(storage.getItem(k));if(k===PREFIX+e.id&&durable.has(e.id))pending.push(e)}}pending.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));const granted=[];for(const e of pending){const r=core.applyAnswer(next,e,catalog);next=r.state;granted.push(...r.granted)}if(next!==s)storage.setItem(KEY,JSON.stringify(next));for(const e of pending)cancel(e.id);return {state:next,granted}})}
 function open(id,allowed){
   return exclusive(()=>{
     const before=read(), result=core.openPack(before,id,catalog,Math.random,allowed);
     if(result.state===before)return result;
     storage.setItem(KEY,JSON.stringify(result.state));
     // UI-only tally taken under the same lock as the draw and save.
     const shown=new Map();
     const draws=result.result.map(id=>{
       const previous=shown.get(id)??before.inventory[id]?.total??0;
       shown.set(id,previous+1);
       return {id,previous,total:previous+1};
     });
     return {...result,draws};
   });
 }
 return {KEY,PREFIX,read,pending,cancel,reconcile,open};
}
let ctx=null,store=null,selected=null,working=false;
const byNote=new Map(notes.map(x=>[x.grammarId,x]));
const catalog=core.IDS.flatMap((grammarId,i)=>["N","R"].flatMap((rank,j)=>[0,1,2].map(k=>({id:grammarId+":"+rank+":"+k,grammarId,rank,fixed:k===0,pool:true,bg:backgrounds[(i+j*3+k)%backgrounds.length]}))));
const $=id=>document.getElementById(id), el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e};
let state=core.initialState();
function label(x){return x.lemma+(/^(nari_|tari_)/.test(x.id)?"（"+x.meaning+"）":"")}
function item(id){return ctx.items.find(x=>x.id===id)}
function setStatus(t){if($("kdStatus"))$("kdStatus").textContent=t}

function card(v){
  const x=item(v.grammarId);
  const frame=el("span","kd-tile kd-"+v.rank);
  const image=el("img","kd-bg");
  image.src="./kotodama-bg/"+v.bg.file;
  image.alt="";
  image.loading="lazy";
  frame.append(image);
  if(v.rank==="N"){
    const cat=el("img","kd-cat");
    cat.src="./img/record-cat.webp";
    cat.alt="";
    cat.loading="lazy";
    cat.onerror=()=>cat.remove();
    frame.append(cat);
  }
  frame.append(el("span","kd-word",x.lemma),el("span","kd-rank",v.rank==="R"?"★★ R":"★ N"));
  if(v.rank==="R")frame.append(el("span","kd-title",byNote.get(x.id)?.title||""));
  return frame;
}

let filter="all", expanded=null, gallerySnapshot="";
function variants(group, cards){
  const panel=el("section","kd-variants");
  panel.id="kdVariants";
  panel.append(el("h3","",label(item(group))+"の絵柄"),el("p","kd-variant-count",cards.length+"種の絵柄・所持 "+cards.reduce((sum,v)=>sum+state.inventory[v.id].total,0)+"枚"));
  const grid=el("div","kd-variant-grid");
  for(const v of cards){
    const button=el("button","kd-art");
    button.type="button";
    button.id="kd-art-"+v.id;
    button.append(card(v),el("span","kd-art-label",v.bg.title+" ×"+state.inventory[v.id].total));
    button.onclick=()=>detail(v,button);
    grid.append(button);
  }
  panel.append(grid);
  return panel;
}

function render(){
  const gallery=$("kdGallery");
  if(!gallery)return;
  const packs=Object.values(state.packs).filter(x=>x.status==="sealed");
  $("kdEntry").textContent="言霊の系譜"+(packs.length?" ("+packs.length+")":"");
  $("kdPackCount").textContent="未開封 "+packs.length+"個";
  $("kdOpen").disabled=working||!packs.length||!store;
  if(!$("kdCollection").open)return;
  const snapshot=JSON.stringify([filter,expanded,state.inventory]);
  if(gallerySnapshot===snapshot)return;
  gallerySnapshot=snapshot;
  const focusId=gallery.contains(document.activeElement)?document.activeElement.id:"";
  const fragment=document.createDocumentFragment();
  const groups=core.IDS.map(id=>({id,cards:catalog.filter(v=>v.grammarId===id&&state.inventory[v.id])}));
  $("kdProgress").textContent="獲得済み助動詞 "+groups.filter(group=>group.cards.length).length+"/"+groups.length+"種";
  for(const {id,cards} of groups){
    const owned=cards.length>0;
    if((filter==="owned"&&!owned)||(filter==="locked"&&owned))continue;
    const open=expanded===id;
    const x=item(id);
    const entry=el(owned?"button":"div","kd-group"+(owned?"":" kd-locked"));
    entry.id="kd-group-"+id;
    entry.dataset.grammar=id;
    if(owned){
      entry.type="button";
      entry.setAttribute("aria-expanded",String(open));
      if(open)entry.setAttribute("aria-controls","kdVariants");
      entry.onclick=()=>{
        expanded=open?null:id;
        render();
        if(!open){
          const panel=$("kdVariants");
          const scroller=$("kdCollectionScroll");
          if(panel.getBoundingClientRect().top+65>scroller.getBoundingClientRect().bottom)
            panel.scrollIntoView({block:"start"});
        }
      };
    }
    const cover=el("span","kd-group-cover");
    if(owned)cover.append(card(cards.find(v=>v.rank==="R")||cards[0]));
    else cover.append(icon("lock"));
    cover.setAttribute("aria-hidden","true");
    entry.append(cover,el("span","kd-group-word",x.lemma));
    if(/^(nari_|tari_)/.test(id))entry.append(el("span","kd-group-meaning",x.meaning));
    entry.append(el("span","kd-group-count",owned?"所持 "+cards.reduce((sum,v)=>sum+state.inventory[v.id].total,0)+"枚":"未獲得"));
    fragment.append(entry);
    if(open)fragment.append(variants(id,cards));
  }
  if(!fragment.childNodes.length)fragment.append(el("p","kd-empty",filter==="owned"?"獲得済みのカードはありません。":"すべての助動詞のカードを獲得しました。"));
  gallery.replaceChildren(fragment);
  if(focusId)$(focusId)?.focus({preventScroll:true});
}

function refresh(){
  if(!store)return Promise.resolve();
  return store.reconcile().then(r=>{
    state=r.state;
    if(r.granted.length){
      const n=r.granted.filter(x=>x.type==="card").length,m=r.granted.length-n;
      const notice=$("kdNotice");
      notice.textContent=(n&&m?"カード・パック":n?"カード "+n+"枚":"パック "+m+"個")+" 獲得！";
      notice.hidden=false;
    }
    render();
  }).catch(()=>setStatus("カード記録を読み込めません。学習記録には影響しません。"));
}

function icon(name){
  const node=document.createElementNS("http://www.w3.org/2000/svg","svg");
  node.setAttribute("viewBox","0 0 24 24");
  node.setAttribute("aria-hidden","true");
  const path=document.createElementNS(node.namespaceURI,"path");
  path.setAttribute("d",name==="lock"?"M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6z":"M20 10a8 8 0 1 0-2 8M20 4v6h-6");
  node.append(path);
  return node;
}

function cardTableTarget(){
  return {panel:$("kdTablePanel"),table:$("kdKatsuyo"),body:$("kdFormBody"),
    left:$("kdTrackLeft"),right:$("kdTrackRight"),note:$("kdRowNote")};
}

function updateBackScroll(){
  const scroll=$("kdBackScroll");
  $("kdScrollHint").hidden=$("kdTurn").dataset.face!=="back"||scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<=2;
}

function syncCardTable(){
  if(!$("kdDetail").open||$("kdTurn").dataset.face!=="back")return;
  ctx.syncTable($("kdTablePanel"),$("kdKatsuyo"));
  updateBackScroll();
}

let cardAngle=0, movedCard=false;
function flipCard(event){
  if(event.detail>0&&movedCard)return;
  showCardFace($("kdTurn").dataset.face==="front",event.detail>0,cardAngle+180);
}

function bindCardDrag(stage){
  const turn=$("kdTurn");
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let drag=null;
  stage.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0)return;
    movedCard=false;
    if(reduce.matches)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,width:stage.clientWidth,angle:cardAngle,active:false};
  });
  stage.addEventListener("pointermove",event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if(!drag.active){
      if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>9){drag=null;return}
      if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy)*1.25)return;
      drag.active=true;
      movedCard=true;
      stage.setPointerCapture(drag.id);
      turn.dataset.animate="false";
    }
    turn.style.transform="rotateY("+(drag.angle+dx/drag.width*720)+"deg)";
  });
  const settle=event=>{
    if(drag?.id!==event.pointerId)return;
    const active=drag.active;
    const distance=event.type==="pointerup"?event.clientX-drag.x:0;
    const steps=Math.round((drag.angle+distance/drag.width*720)/180);
    drag=null;
    if(active)showCardFace(Math.abs(steps%2)===1,true,steps*180);
  };
  stage.addEventListener("pointerup",settle);
  stage.addEventListener("pointercancel",settle);
  stage.addEventListener("lostpointercapture",settle);
}


function showCardFace(back,animate=false,angle=back?180:0){
  const turn=$("kdTurn");
  const faceChanged=turn.dataset.face!==(back?"back":"front");
  cardAngle=angle;
  turn.style.transform="rotateY("+angle+"deg)";
  turn.dataset.animate=String(animate);
  turn.dataset.face=back?"back":"front";
  if($(back?"kdFront":"kdBack").contains(document.activeElement))$("kdFlip").focus({preventScroll:true});
  $("kdFront").inert=back;
  $("kdBack").inert=!back;
  $("kdFlipText").textContent=back?"表面を見る":"裏面を見る";
  if(!faceChanged)return;
  $("kdScrollHint").hidden=true;
  if(back){
    $("kdBackScroll").scrollTop=0;
    ctx.renderTable(item(selected.grammarId),cardTableTarget());
    requestAnimationFrame(syncCardTable);
  }
}

let detailOpener="";
function detail(v,opener){
  selected=v;
  detailOpener=opener.id;
  const x=item(v.grammarId);
  const artwork=card(v);
  const flip=el("button","kd-art kd-front-button");
  flip.type="button";
  flip.setAttribute("aria-label",label(x)+"の裏面を見る");
  flip.onclick=flipCard;
  flip.append(artwork);
  $("kdFront").replaceChildren(flip);
  $("kdTurn").dataset.rank=v.rank;
  $("kdBackRank").textContent=v.rank;
  const own=state.inventory[v.id];
  $("kdDetailTitle").textContent=label(x);
  $("kdCardCount").textContent=v.bg.title+" · 所持 "+own.total+"枚（習得報酬 "+own.earned+"・パック "+own.pack+"）";
  $("kdBackWord").textContent=x.lemma;
  $("kdMeaning").textContent=x.meaning;
  $("kdConnection").textContent="接続 "+x.connection;
  $("kdTipText").textContent=byNote.get(x.id)?.tip||"";
  movedCard=false;
  showCardFace(false);
  $("kdDetail").showModal();
}

function showPack(draws,animate){
  const grid=$("kdResults");
  grid.classList.toggle("kd-reveal",animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches);
  $("kdPackResult").classList.toggle("kd-motion",grid.classList.contains("kd-reveal"));
  grid.replaceChildren(...draws.map(({id,previous,total},index)=>{
    const v=catalog.find(card=>card.id===id);
    const tile=el("li","kd-result");
    tile.style.setProperty("--kd-order",index);
    tile.append(card(v),el("strong","",label(item(v.grammarId))),el("span","kd-art-label",v.bg.title),el("span",previous?"kd-duplicate":"kd-new",previous?"重複 · "+total+"枚目":"新しい絵柄"));
    return tile;
  }));
  $("kdSkip").hidden=!grid.classList.contains("kd-reveal");
  $("kdPackResult").showModal();
}

async function openPack(event){
  if(working||!store)return;
  const pack=Object.values(state.packs).find(x=>x.status==="sealed");
  if(!pack)return;
  working=true;
  setStatus("");
  render();
  try{
    const result=await store.open(pack.id,ctx.allowed());
    state=result.state;
    if(result.blocked)setStatus("現在の範囲では開封できません。パックは保持されます。");
    else if(result.replay)setStatus("このパックはすでに開封されています。図鑑で確認できます。");
    else if($("kdCollection").open)showPack(result.draws,event.detail>0);
  }catch(e){
    setStatus("保存できませんでした。開封結果は確定していません。");
  }finally{
    working=false;
    render();
  }
}

function mount(context){
  ctx=context;
  try{
    if(!navigator.locks?.request)throw Error("Web Locks unavailable");
    store=storageAdapter(core,localStorage,navigator.locks,()=>ConjRecordTransfer.read(localStorage),catalog);
    state=store.read();
  }catch(e){store=null}
  const wrap=el("div","kd-bar");
  wrap.innerHTML='<button class="ghost kd-entry" id="kdEntry" type="button">言霊の系譜</button><span id="kdNotice" class="kd-notice" role="status" hidden></span>';
  document.querySelector(".wrap>header").after(wrap);

  const box=el("dialog","kd-dialog kd-collection");
  box.id="kdCollection";
  box.setAttribute("aria-labelledby","kdCollectionTitle");
  box.innerHTML=`
    <header class="kd-top">
      <h2 id="kdCollectionTitle">言霊の系譜<span>助動詞の図鑑</span></h2>
      <button id="kdClose" type="button" autofocus>学習に戻る</button>
    </header>
    <div class="kd-collection-scroll" id="kdCollectionScroll">
      <p class="kd-muted">非公開試用版。カード記録は端末内に保存され、既存のQRでは移行できません。</p>
      <section class="kd-pack">
        <h3>言霊パック <span id="kdPackCount"></span></h3>
        <button id="kdOpen" type="button">開封する <small>N2枚・R1枚</small></button>
        <p id="kdStatus" role="status"></p>
      </section>
      <section aria-labelledby="kdProgress" class="kd-album">
        <h3 id="kdProgress"></h3>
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
        <div id="kdFront" class="kd-face kd-face-front"></div>
        <div id="kdBack" class="kd-face kd-face-back" inert>
          <div id="kdBackScroll" class="kd-back-scroll" tabindex="0" role="region" aria-label="カード裏面">
            <div class="kd-back-heading"><h2 id="kdBackWord"></h2><span id="kdBackRank" class="kd-back-rank"></span></div>
            <p id="kdMeaning"></p>
            <p id="kdConnection"></p>
            <section class="table-panel" id="kdTablePanel">
              <div class="table-title">活用表</div>
              <div class="track-heads" aria-hidden="true"><span id="kdTrackLeft"></span><span id="kdTrackRight"></span><span class="spacer">活用形</span></div>
              <table class="katsuyo" id="kdKatsuyo" aria-label="活用表"><tbody id="kdFormBody"></tbody></table>
              <div id="kdRowNote" class="row-note"></div>
            </section>
            <p id="kdTip" class="kd-tip"><span id="kdTipText"></span> <small>校正前</small></p>
          </div>
          <div id="kdScrollHint" class="kd-scroll-hint" aria-hidden="true" hidden>↓ 下に続きます</div>
        </div>
      </div>
    </div>
    <p id="kdCardCount" class="kd-card-count"></p>
    <p class="kd-drag-hint">左右にドラッグで回転</p>`;

  const results=el("dialog","kd-dialog kd-pack-result");
  results.id="kdPackResult";
  results.setAttribute("aria-labelledby","kdResultTitle");
  results.innerHTML=`
    <header class="kd-top">
      <button id="kdResultAlbum" type="button" autofocus>図鑑で確認</button>
      <button id="kdResultStudy" type="button">学習に戻る</button>
    </header>
    <div class="kd-result-content">
      <h2 id="kdResultTitle">言霊パックの開封結果</h2>
      <div class="kd-skip-row"><button id="kdSkip" type="button" hidden>演出をスキップ</button></div>
      <ul id="kdResults" class="kd-result-grid"></ul>
    </div>`;

  document.body.append(box,d,results);
  $("kdFlip").prepend(icon("flip"));
  const collectionScroll=$("kdCollectionScroll");
  let collectionTop=0, collectionFocus="", returningToAlbum=false;
  collectionScroll.addEventListener("focusin",event=>{if(event.target.id)collectionFocus=event.target.id});
  const openCollection=()=>{
    box.showModal();
    $("kdNotice").hidden=true;
    render();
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
    render();
  };
  $("kdDetailClose").onclick=()=>d.close();
  d.addEventListener("close",()=>$(detailOpener)?.focus({preventScroll:true}));
  $("kdFlip").onclick=event=>{
    movedCard=false;
    flipCard(event);
  };
  bindCardDrag($("kdStage"));
  $("kdBackScroll").addEventListener("scroll",updateBackScroll,{passive:true});
  $("kdTurn").addEventListener("transitionend",event=>{if(event.target===$("kdTurn"))syncCardTable()});
  window.addEventListener("resize",()=>requestAnimationFrame(syncCardTable),{passive:true});
  document.fonts.ready.then(syncCardTable);

  const finishReveal=()=>{
    $("kdResults").classList.remove("kd-reveal");
    const skip=$("kdSkip");
    if(document.activeElement===skip)$("kdResultAlbum").focus({preventScroll:true});
    skip.hidden=true;
  };
  $("kdResults").addEventListener("animationend",event=>{
    if(event.target===$("kdResults").lastElementChild)finishReveal();
  });
  $("kdSkip").onclick=finishReveal;
  $("kdResultAlbum").onclick=()=>{returningToAlbum=true;results.close()};
  $("kdResultStudy").onclick=()=>{
    results.close();
    closeCollection();
  };
  results.addEventListener("close",()=>{
    finishReveal();
    if(box.open){
      const target=returningToAlbum?$("kdFilter").querySelector("[aria-pressed=true]"):$("kdOpen").disabled?$("kdClose"):$("kdOpen");
      target.focus({preventScroll:!returningToAlbum});
    }
    returningToAlbum=false;
  });
  $("kdOpen").onclick=openPack;
  render();
  if(!store){
    setStatus("カード記録を安全に保存できない環境です。学習は通常どおり利用できます。");
    return;
  }
  refresh();
  window.addEventListener("storage",e=>{if(e.key===store.KEY||e.key===ConjRecordTransfer.KEY)refresh()});
}

window.Kotodama={mount,candidate(x,correct){try{if(!ctx||!store||!correct||x?.pos!=="aux")return null;return {grammarId:x.id,correct:true,allowedIds:ctx.allowed()}}catch{return null}},prepare(e,c){try{store?.pending(e,c)}catch{setStatus("報酬の記録準備に失敗しました。学習は続けられます。")}},cancel(e){try{store?.cancel(e.id)}catch{}},complete(){refresh()},isOpen(){return !!($("kdCollection")?.open||$("kdDetail")?.open)}};
})();
