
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
 function open(id,allowed){return exclusive(()=>{const s=read(),r=core.openPack(s,id,catalog,Math.random,allowed);if(r.state!==s)storage.setItem(KEY,JSON.stringify(r.state));return r})}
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
function card(v,clickable=true){const x=item(v.grammarId), b=el(clickable?"button":"div","kd-tile kd-"+v.rank);if(clickable){b.type="button";b.onclick=()=>detail(v);b.setAttribute("aria-label",label(x)+" "+v.rank+" "+v.bg.title)}const im=el("img","kd-bg");im.src="./kotodama-bg/"+v.bg.file;im.alt="";im.loading="lazy";b.append(im);if(v.rank==="N"){const cat=el("img","kd-cat");cat.src="./img/record-cat.webp";cat.alt="";cat.onerror=()=>cat.remove();b.append(cat)}b.append(el("span","kd-word",x.lemma),el("span","kd-rank",v.rank==="R"?"★★ R":"★ N"));if(v.rank==="R")b.append(el("span","kd-title",byNote.get(x.id)?.title||""));return b}
function render(){if(!$("kdGallery"))return;const packs=Object.values(state.packs).filter(x=>x.status==="sealed");$("kdEntry").textContent="言霊の系譜"+(packs.length?" ("+packs.length+")":"");$("kdPackCount").textContent="未開封 "+packs.length+" 個";$("kdOpen").disabled=working||!packs.length;if(!$("kdCollection").open)return;const g=$("kdGallery");g.replaceChildren();let owned=0;for(const id of core.IDS){const vs=catalog.filter(v=>v.grammarId===id&&state.inventory[v.id]);if(vs.length)owned++;if($("kdFilter").value==="owned"&&!vs.length)continue;const group=el("section","kd-group");group.append(el("h3","",label(item(id))),el("p","kd-muted","有効正解 "+(state.counts[id]||0)+" 回"));const row=el("div","kd-grid");if(vs.length)for(const v of vs){const wrap=el("div","kd-cardwrap");wrap.append(card(v),el("small","",v.bg.title+" ×"+state.inventory[v.id].total));row.append(wrap)}else row.append(el("div","kd-lock","未獲得"));group.append(row);g.append(group)}$("kdProgress").textContent=owned+" / "+core.IDS.length}
function refresh(){if(!store)return Promise.resolve();return store.reconcile().then(r=>{state=r.state;if(r.granted.length){const n=r.granted.filter(x=>x.type==="card").length,m=r.granted.length-n;$("kdNotice").textContent=[n?"カード "+n+" 枚":null,m?"パック "+m+" 個":null].filter(Boolean).join("・")+" 獲得！";$("kdNotice").hidden=false}render()}).catch(()=>setStatus("カード記録を読み込めません。学習記録には影響しません。"))}
function cardTableTarget(){
  return {panel:$("kdTablePanel"),table:$("kdKatsuyo"),body:$("kdFormBody"),
    left:$("kdTrackLeft"),right:$("kdTrackRight"),note:$("kdRowNote")};
}

function showCardFace(back,animate=false){
  const turn=$("kdTurn");
  turn.dataset.animate=String(animate);
  turn.dataset.face=back?"back":"front";
  $("kdFront").inert=back;
  $("kdBack").inert=!back;
  $("kdFlip").textContent=back?"表面を見る":"裏面を見る";
  if(back){
    $("kdBackScroll").scrollTop=0;
    ctx.renderTable(item(selected.grammarId),cardTableTarget());
  }
}

function detail(v){
  selected=v;
  const x=item(v.grammarId);
  const artwork=card(v,false);
  const own=state.inventory[v.id];
  $("kdFront").replaceChildren(artwork);
  $("kdCardCount").textContent=v.bg.title+" ／ 習得報酬 "+own.earned+"・パック "+own.pack;
  artwork.onclick=()=>{if($("kdTurn").dataset.face==="front")showCardFace(true,true)};
  $("kdBackWord").textContent=label(x);
  $("kdMeaning").textContent=x.meaning;
  $("kdConnection").textContent="接続："+x.connection;
  $("kdTip").textContent="豆知識（校正前）："+(byNote.get(x.id)?.tip||"");
  showCardFace(false);
  $("kdDetail").showModal();
}

function mount(context){ctx=context;try{if(!navigator.locks?.request)throw Error("Web Locks unavailable");store=storageAdapter(core,localStorage,navigator.locks,()=>ConjRecordTransfer.read(localStorage),catalog);state=store.read()}catch(e){store=null}
 const entry=el("button","ghost kd-entry","言霊の系譜");entry.type="button";entry.id="kdEntry";const notice=el("span","kd-notice");notice.id="kdNotice";notice.setAttribute("role","status");notice.hidden=true;const wrap=el("div","kd-bar");wrap.append(entry,notice);document.querySelector(".wrap>header").after(wrap);
 const box=el("dialog","kd-dialog");box.id="kdCollection";box.innerHTML='<div class="kd-top"><h2>言霊の系譜</h2><button id="kdClose" type="button">閉じる</button></div><p class="kd-muted">非公開試用版・カード記録は端末内のみ。既存QR移行対象外。</p><p id="kdStatus" role="status"></p><section><h3>言霊パック <span id="kdPackCount"></span></h3><button id="kdOpen" type="button">開封する（N2枚・R1枚）</button><div id="kdResults" class="kd-grid"></div></section><section><h3>蒐集録 <span id="kdProgress"></span></h3><label>表示 <select id="kdFilter"><option value="all">すべて</option><option value="owned">獲得済み</option></select></label><div id="kdGallery"></div></section>';
 const d=el("dialog","kd-dialog kd-detail");d.id="kdDetail";d.innerHTML='<div class="kd-top"><button id="kdFlip" type="button">裏面を見る</button><button id="kdDetailClose" type="button">閉じる</button></div><div class="kd-card-stage"><div id="kdTurn" class="kd-turn"><div id="kdFront" class="kd-face kd-face-front"></div><div id="kdBack" class="kd-face kd-face-back" inert><div id="kdBackScroll" class="kd-back-scroll"><h2 id="kdBackWord"></h2><p id="kdMeaning"></p><p id="kdConnection"></p><section class="table-panel" id="kdTablePanel"><div class="table-title">活用表</div><div class="track-heads" aria-hidden="true"><span id="kdTrackLeft"></span><span id="kdTrackRight"></span><span class="spacer">活用形</span></div><table class="katsuyo" id="kdKatsuyo" aria-label="活用表"><tbody id="kdFormBody"></tbody></table><div id="kdRowNote" class="row-note"></div></section><p id="kdTip" class="kd-tip"></p></div></div></div></div><p id="kdCardCount" class="kd-card-count"></p>';
 document.body.append(box,d);entry.onclick=()=>{box.showModal();notice.hidden=true;render();refresh()};$("kdClose").onclick=()=>box.close();$("kdDetailClose").onclick=()=>d.close();$("kdFilter").onchange=render;
 const turn=$("kdTurn");
 $("kdFlip").onclick=event=>showCardFace(turn.dataset.face==="front",event.detail>0);
 function syncCardTable(){
   if(d.open&&turn.dataset.face==="back")ctx.syncTable($("kdTablePanel"),$("kdKatsuyo"));
 }
 turn.addEventListener("transitionend",event=>{if(event.target===turn)syncCardTable()});
 window.addEventListener("resize",()=>requestAnimationFrame(syncCardTable),{passive:true});
 $("kdOpen").onclick=async()=>{if(working||!store)return;const p=Object.values(state.packs).find(x=>x.status==="sealed");if(!p)return;working=true;render();try{const r=await store.open(p.id,ctx.allowed());state=r.state;if(r.blocked)setStatus("現在の範囲では開封できません。パックは保持されます。");else{$("kdResults").replaceChildren(...r.result.map(id=>card(catalog.find(v=>v.id===id))));setStatus("3枚獲得しました。")}}catch(e){setStatus("保存できませんでした。開封結果は確定していません。")}finally{working=false;render()}};
 if(!store){setStatus("カード記録を安全に保存できない環境です。学習は通常どおり利用できます。");$("kdOpen").disabled=true;return}render();refresh();window.addEventListener("storage",e=>{if(e.key===store.KEY||e.key===ConjRecordTransfer.KEY)refresh()});
}
window.Kotodama={mount,candidate(x,correct){try{if(!ctx||!store||!correct||x?.pos!=="aux")return null;return {grammarId:x.id,correct:true,allowedIds:ctx.allowed()}}catch{return null}},prepare(e,c){try{store?.pending(e,c)}catch{setStatus("報酬の記録準備に失敗しました。学習は続けられます。")}},cancel(e){try{store?.cancel(e.id)}catch{}},complete(){refresh()},isOpen(){return !!($("kdCollection")?.open||$("kdDetail")?.open)}};
})();
