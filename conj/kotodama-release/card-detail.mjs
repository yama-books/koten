// Card detail view. Reads the shared grammar and example data; holds no copy of it.
function splitPassage(example){
 if(typeof example?.example!=="string"||typeof example.target!=="string"||!example.target||!Number.isSafeInteger(example.occurrence)||example.occurrence<0)return null;
 let p=-1;
 for(let i=0;i<=example.occurrence;i++){p=example.example.indexOf(example.target,p<0?0:p+example.target.length);if(p<0)return null}
 return [example.example.slice(0,p),example.target,example.example.slice(p+example.target.length)];
}

// The phrase on an example card, cut from the example itself so the two can never differ.
function phraseLines(card,example){
 const parts=splitPassage(example),phrase=(card?.lines||[]).join("");
 if(!parts||!phrase)return null;
 const at=parts[0].length,end=at+parts[1].length;
 let start=example.example.indexOf(phrase);
 while(start>=0&&!(start<=at&&end<=start+phrase.length))start=example.example.indexOf(phrase,start+1);
 if(start<0)return null;
 return card.lines.map(line=>{
  const from=Math.max(0,Math.min(line.length,at-start)),to=Math.max(0,Math.min(line.length,end-start));
  start+=line.length;
  return [line.slice(0,from),line.slice(from,to),line.slice(to)];
 });
}

function cardModel(card,item,{preview=false,owned=false,examples=[],meanings=[],approvedExampleIds=[],title=null}={}){
 if(!card||!item||card.grammarId!==item.id||!item.lemma||typeof item.meaning!=="string"||typeof item.connection!=="string")throw Error("Card/item mismatch");
 const template=card.backTemplate,kind=card.kind;
 if(!["table","tip","example","legacy"].includes(template))throw Error("Unknown card back");
 if((card.previewOnly||card.eligible!==true)&&!preview&&!owned)throw Error("Inactive card");
 const showContent=card.eligible===true&&!card.previewOnly;
 const rank=["N","R","SR","UR"].includes(card.rank)?card.rank:"N";
 const model={cardId:card.cardId,grammarId:item.id,rank,lemma:item.lemma,word:kind==="form"&&card.surfaces?.length?card.surfaces.join("・"):item.lemma,form:kind==="form"?card.form||"":"",pos:"助動詞",meaning:item.meaning,connection:item.connection,title:showContent&&["SR","UR"].includes(rank)&&kind==="complete"&&typeof title==="string"?title:"",template,table:template==="table",highlight:kind==="form"&&template==="table"?{track:card.track,formIndex:card.formIndex}:null,tip:null,example:null,unavailable:false};
 if(template==="tip"){
  if(showContent&&typeof card.text==="string"&&card.text.trim()&&!/[\r\n]/.test(card.text))model.tip={text:card.text,heading:typeof card.heading==="string"?card.heading:""};
  else model.unavailable=true;
 }else if(template==="legacy"){model.unavailable=true}
 if(template==="example"||kind==="form"){
  const ids=kind==="form"?(card.exampleIds||[]):[card.exampleId];
  const allowed=new Set(approvedExampleIds);
  const ex=showContent?examples.find(e=>ids.includes(e.id)&&allowed.has(e.id)&&e.itemId===item.id&&(kind!=="form"||(e.track===card.track&&e.formIndex===card.formIndex))):null;
  const parts=splitPassage(ex);
  if(parts){
   const m=meanings.find(m=>m.id===ex.id&&m.itemId===ex.itemId&&m.target===ex.target&&m.occurrence===ex.occurrence&&m.status==="audited");
   model.example={parts,lines:kind==="example"?phraseLines(card,ex):null,form:ex.form,meaning:m?[...(m.exampleMeanings||[]),...(m.altMeanings||[])].join("・"):"",confidence:m?.confidence||"",note:ex.hardNote?.card||ex.hardNote?.text||"",translation:kind==="example"?ex.translation||"":"",credit:ex.poem!=null?"百人一首 "+ex.poem+"番":ex.source||ex.work||""};
  }else if(template==="example")model.unavailable=true;
 }
 return model;
}

function renderDetail(model,item,ui,{renderTable,tableTarget,highlightCell=()=>{}}={}){
 const {front,back,tablePanel,copy}=ui;
 const d=front.ownerDocument;
 const node=(tag,cls,text)=>{const x=d.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x};
 const add=(parent,tag,cls,text)=>{const x=node(tag,cls,text);parent.append(x);return x};
 front.replaceChildren();
 front.dataset.rank=model.rank;
 add(front,"span","kc-pos",model.pos);
 add(front,"span","kc-word",model.word);
 if(model.form)add(front,"span","kc-form",model.lemma+"・"+model.form);
 add(front,"span","kc-meaning",model.meaning);
 add(front,"span","kc-connection","接続 "+model.connection);
 if(model.title)add(front,"span","kc-title",model.title);
 add(front,"span","kc-rank",model.rank);
 back.dataset.rank=model.rank;
 back.dataset.template=model.template;
 copy.replaceChildren();
 copy.lang="ja";
 tablePanel.hidden=!model.table;
 if(model.table){
  if(typeof renderTable!=="function")throw Error("Canonical table renderer required");
  renderTable(item,tableTarget);
  if(model.highlight)highlightCell(model.highlight);
 }
 if(model.tip){
  if(model.tip.heading)add(copy,"p","kc-tip-heading",model.tip.heading);
  add(copy,"p","kc-tip",model.tip.text);
 }
 if(model.example){
  const ex=model.example;
  add(copy,"p","kc-example-kind",[ex.form,ex.meaning].filter(Boolean).join("・"));
  const p=add(copy,"p","kc-example");
  p.append(d.createTextNode(ex.parts[0]),node("mark","",ex.parts[1]),d.createTextNode(ex.parts[2]));
  if(ex.note){
   const note=add(copy,"p","kc-hard-note");
   add(note,"span","hard-badge","難");
   note.append(d.createTextNode(ex.note));
  }
  if(ex.translation)add(copy,"p","kc-translation",ex.translation);
  if(ex.confidence==="要確認")add(copy,"p","kc-source","用法は要確認");
  if(ex.credit)add(copy,"cite","kc-source",ex.credit);
 }
 if(model.unavailable)add(copy,"p","kc-unavailable","内容未収録");
 copy.hidden=!copy.childNodes.length;
 return model;
}

function setFoil(stage,pitch=0,yaw=0,reduced=false){
 const clamp=(v)=>Math.max(-1,Math.min(1,v));
 const x=reduced?0:clamp(Math.sin(yaw*Math.PI/180)),y=reduced?0:clamp(Math.sin(pitch*Math.PI/180));
 stage.style.setProperty("--kc-light-x",String(50+x*38)+"%");
 stage.style.setProperty("--kc-light-y",String(48+y*36)+"%");
}

function connectPager({prev,next,count},getState,show){
 const update=()=>{
  const s=getState(),i=s.view.findIndex(c=>c.cardId===s.cardId);
  prev.disabled=i<=0;next.disabled=i<0||i>=s.view.length-1;
  count.textContent=i<0?"":(i+1)+" / "+s.view.length;
 };
 const go=delta=>{const s=getState(),i=s.view.findIndex(c=>c.cardId===s.cardId),j=i+delta;if(i<0||j<0||j>=s.view.length)return;show(s.view[j].cardId,s.face);update()};
 prev.setAttribute("aria-label","前のカード");next.setAttribute("aria-label","次のカード");
 const left=()=>go(-1),right=()=>go(1);
 prev.addEventListener("click",left);next.addEventListener("click",right);update();
 return {update,destroy(){prev.removeEventListener("click",left);next.removeEventListener("click",right)}};
}
const DETAIL_CSS="\n/* Scope to new shared detail. Existing 3D transforms and table CSS unchanged. */\n.kc-front {position:relative;isolation:isolate;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto auto;place-items:center;gap:.25em;padding:8%;box-sizing:border-box;color:var(--kc-ink,#534431);overflow:hidden;border-radius:inherit}\n.kc-word {font:600 clamp(1.5rem,12cqw,3.8rem)/1.2 var(--conj-font-classical,serif);writing-mode:vertical-rl;text-orientation:mixed;max-height:100%}\n.kc-pos,.kc-form,.kc-connection {font-size:.73rem;text-align:center}\n.kc-meaning {font-size:.88rem;text-align:center;overflow-wrap:anywhere}\n.kc-title {font-size:.82rem;text-align:center;border:1px solid currentColor;border-radius:4px;padding:2px 5px}\n.kc-rank {font-size:.7rem}\n.kc-front::after,.kc-back::after {content:\"\";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:radial-gradient(ellipse at var(--kc-light-x,50%) var(--kc-light-y,48%),rgba(255,255,255,var(--kc-light,.22)),transparent 60%);z-index:1}\n.kc-front[data-rank=\"R\"] {--kc-light:.34}\n.kc-front:is([data-rank=\"SR\"],[data-rank=\"UR\"]) {--kc-light:.46;box-shadow:inset 0 0 0 2px #c6aa70,inset 0 0 0 5px #e9d7ad}\n.kc-back {position:relative;isolation:isolate;--kc-light:.08}\n.kc-back::after {background:radial-gradient(ellipse at var(--kc-light-x,50%) var(--kc-light-y,48%),transparent 65%,rgba(255,255,255,var(--kc-light)))}\n.kc-copy {writing-mode:vertical-rl;text-orientation:mixed;line-break:strict;word-break:normal;overflow-wrap:break-word;line-height:1.65;overflow:auto;min-width:0;min-height:0;max-width:100%;max-height:100%;font-family:var(--conj-font-classical,serif)}\n.kc-copy p,.kc-copy cite {margin:0 0 0 .65em}\n.kc-source,.kc-example-kind {font-size:.8em}\n.kc-copy mark {color:inherit;background:#e6cb9c}\n.kc-back[data-template=\"tip\"] .kc-copy,.kc-back[data-template=\"example\"] .kc-copy {font-size:clamp(.82rem,4.5cqw,1.05rem)}\n.kc-copy[hidden],.kc-back [hidden] {display:none!important}\n.kc-pager {display:flex;align-items:center;justify-content:space-between;gap:8px}\n.kc-pager button {min-width:44px;min-height:44px}\n@media(prefers-reduced-motion:reduce){.kc-front::after,.kc-back::after {background:none}}\n";
export { phraseLines, cardModel, renderDetail, setFoil, connectPager, DETAIL_CSS };
