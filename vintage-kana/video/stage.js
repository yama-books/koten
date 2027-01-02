/* 本番のシンプル版を、見えない枠の中でもう一度動かし、1コマごとの位置・回転・透明度・字を数値で取り出す。 */
(root=>{
"use strict";
const KEEP=/mastery-summary\.js|decipher-engine\.js|motion-seam\.js/;
const wait=ms=>new Promise(resolve=>root.setTimeout(resolve,ms));
// 元の文は、枠の中央に置いた形から始める（入力欄の見た目は動画に入れない）。
function centered(win,text){
 const lines=String(text).split("\n").flatMap(line=>{const units=win.kanaUnits(line),out=[];for(let i=0;i<units.length;i+=14)out.push(units.slice(i,i+14));return out;});
 const longest=Math.max(1,...lines.map(line=>line.length)),size=Math.max(22.7,Math.min(42,(win.innerWidth-50)/longest));
 const pts=lines.flatMap((line,row)=>line.map((_,i)=>({x:(i-(line.length-1)/2)*size,y:-60+(row-(lines.length-1)/2)*size*1.5})));
 return {pts,fontSize:size/54*58};
}
async function open({base,clock,width,height,source,units,mode,seed,previousStamp="",preset=null}){
 const page=(await (await fetch(new URL("index.html",base))).text())
  .replace(/<script\b[^>]*\bsrc="([^"]*)"[^>]*><\/script>/g,(tag,src)=>KEEP.test(src)?tag:"")
  .replace("<head>",()=>`<head><base href="${base}"><script>${clock}<\/script>`);
 const frame=root.document.createElement("iframe");
 frame.setAttribute("aria-hidden","true");frame.tabIndex=-1;
 Object.assign(frame.style,{position:"fixed",left:"0",top:"0",width:width+"px",height:height+"px",border:"0",opacity:"0",pointerEvents:"none",zIndex:"-1"});
 const loaded=new Promise(resolve=>frame.addEventListener("load",resolve,{once:true}));
 frame.srcdoc=page;root.document.body.append(frame);await loaded;
 const win=frame.contentWindow,doc=win.document,clockOf=win.KanaVideoClock;
 const get=id=>doc.getElementById(id),state={done:false};
 win.showResult=()=>{state.done=true;};
 win.settleKeyboard=async()=>true;
 win.transformUnits=()=>units;
 const original=win.measureOrigins;
 win.measureOrigins=text=>({...original(text),...centered(win,text)});
 try{win.navigator.vibrate=undefined;}catch{}
 const letters=[...new Set((source+units.join("")).replace(/\s/g,""))].join("");
 for(let i=0;i<40&&!doc.fonts.check('600 76px "Noto Serif Hentaigana"',letters);i++){
  await clockOf.tick(clockOf.now()+100);await Promise.race([doc.fonts.load('600 76px "Noto Serif Hentaigana"',letters).catch(()=>{}),wait(200)]);
 }
 get("input").value=source;get("input").style.fontFamily=win.sourceFontFor(source);
 doc.querySelector(`input[name="conversionMode"][value="${mode}"]`).checked=true;
 clockOf.seed(seed);
 win.eval(`replayTake=${JSON.stringify({seed,previousStamp,preset})}`);
 win.play();
 for(let i=0;i<200&&!get("stage").classList.contains("active");i++){await clockOf.tick(clockOf.now());await wait(10);}
 if(!get("stage").classList.contains("active"))throw new Error("stage did not start");
 const t0=clockOf.now(),core=get("core"),board=get("stampboard");
 const number=value=>Number.parseFloat(value)||0;
 const look=el=>{const s=win.getComputedStyle(el);return {opacity:number(s.opacity),transform:s.transform,filter:s.filter,shadow:s.textShadow,color:s.color,font:{family:s.fontFamily,weight:s.fontWeight,size:number(s.fontSize)}};};
 const plain=el=>{const s=win.getComputedStyle(el);return {opacity:number(s.opacity),transform:s.transform};};
 function sample(){
  const boardLook=plain(board);
  return {
   stage:plain(get("stage")).transform,white:{...plain(get("whiteRoom")),flat:!!get("whiteRoom").style.background},
   rush:{opacity:number(get("rushLines").style.opacity),lines:[...get("rushLines").children].map(line=>({left:number(line.style.left),...plain(line)}))},
   portal:plain(get("portalGlow")),glow:plain(get("doneGlow")),flash:plain(get("flash")),
   label:{text:get("resultLabel").textContent,...plain(get("resultLabel"))},
   core:{width:core.clientWidth,height:core.clientHeight},
   glyphs:[...core.querySelectorAll(":scope>.glyph")].map(el=>({text:el.textContent,...look(el)})),
   sparks:[...core.querySelectorAll(":scope>.spark")].map(el=>plain(el)),
   board:boardLook,
   stamps:boardLook.opacity?[...board.querySelectorAll(".stamp")].map(el=>({text:el.textContent,x:el.offsetLeft+el.offsetWidth/2-board.clientWidth/2,y:el.offsetTop+el.offsetHeight/2-board.clientHeight/2,...look(el)})):[],
   waves:[...board.querySelectorAll(".impactWave")].map(el=>({size:el.offsetWidth,x:el.offsetLeft+el.offsetWidth/2-board.clientWidth/2,y:el.offsetTop+el.offsetHeight/2-board.clientHeight/2,...plain(el)})),
  };
 }
 return {win,doc,sample,plan:()=>JSON.parse(get("stage").dataset.motionPlan||"{}"),done:()=>state.done,
  async seek(ms){while(clockOf.now()-t0<ms-.001)await clockOf.tick(Math.min(t0+ms,clockOf.now()+1000/60));},
  close(){frame.remove();}};
}
root.KanaVideoStage={open};
})(window);
