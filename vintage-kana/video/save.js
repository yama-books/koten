/* 変換が終わった画面の「動画を保存」。作る部品は、押したときにだけ読み込む。
 * 動画は端末の中だけで作り、文も動画も外へは送らない。 */
(root=>{
"use strict";
const doc=root.document,button=doc.getElementById("saveVideo"),VERSION="1";
if(!button||!root.VideoEncoder||!root.VideoFrame||!root.HTMLDialogElement)return;
const here=new URL("./",doc.currentScript.src),PARTS=["stage.js","render.js","mp4.js","export.js"];
const load=name=>new Promise((resolve,reject)=>{const s=doc.createElement("script");s.src=new URL(name+"?v="+VERSION,here);s.async=false;s.onload=resolve;s.onerror=()=>{s.remove();reject(new Error(name));};doc.head.append(s);});
let parts=null;
const ready=()=>parts??=Promise.all(PARTS.map(load)).catch(error=>{parts=null;throw error;});
// 縦長の動画を圧縮できる端末だけに、ボタンを出す。
root.VideoEncoder.isConfigSupported({codec:"avc1.640028",width:1080,height:1920,bitrate:4_000_000,framerate:30,avc:{format:"avc"}})
 .then(answer=>{button.hidden=!answer.supported;}).catch(()=>{});

const style=doc.createElement("style");
style.textContent=`.kana-video{width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 32px);box-sizing:border-box;padding:22px;border:0;border-radius:24px;background:#fffdf8;color:#1d1a17;font-family:var(--font-ui);text-align:center;box-shadow:0 20px 60px rgba(29,26,23,.25)}
.kana-video::backdrop{background:rgba(29,26,23,.35)}
.kana-video h2{margin:0 0 14px;font-size:17px;letter-spacing:.04em}
.kana-video video{display:block;height:min(56dvh,560px);max-width:100%;aspect-ratio:9/16;margin:0 auto 14px;border-radius:14px;border:1px solid rgba(65,56,48,.14);background:#f5f0e8}
.kana-video progress{width:100%;height:10px;accent-color:#aa6078}
.kana-video p{margin:12px 0 0;font-size:13px;line-height:1.7;color:#5d534c}
.kana-video p:empty{display:none}
.kana-video div{display:grid;gap:10px;margin-top:16px}
.kana-video button{width:100%;min-height:48px;border-radius:999px;font:700 15px var(--font-ui);letter-spacing:.04em}
.kana-video .quiet{background:#fff;color:#1d1a17;border:1px solid rgba(65,56,48,.2);box-shadow:none}
.kana-video [hidden]{display:none!important}`;
doc.head.append(style);
const dialog=doc.createElement("dialog");
dialog.className="kana-video";dialog.setAttribute("aria-labelledby","kanaVideoTitle");
dialog.innerHTML=`<h2 id="kanaVideoTitle"></h2><video playsinline muted loop controls hidden></video><progress max="1" value="0" aria-label="動画の進み具合"></progress><p role="status" aria-live="polite"></p><div><button type="button" class="do"></button><button type="button" class="quiet"></button></div>`;
doc.body.append(dialog);
const $=s=>dialog.querySelector(s),title=$("h2"),video=$("video"),bar=$("progress"),note=$("p"),act=$(".do"),close=$(".quiet");
let job=null,file=null,url="",wake=null;
function show({heading,text="",working=false,action="",done="閉じる",preview=false}){
 title.textContent=heading;note.textContent=text;bar.hidden=!working;video.hidden=!preview;act.hidden=!action;act.textContent=action;close.textContent=done;
}
function clear(){
 job?.abort();job=null;file=null;video.pause();video.removeAttribute("src");video.load();
 if(url)root.URL.revokeObjectURL(url);url="";wake?.release?.().catch(()=>{});wake=null;
}
async function make(){
 clear();
 const mine=job=new AbortController(),take=root.eval("lastTake");
 if(!take)return;
 bar.value=0;show({heading:"動画を作っています",text:"この画面を開いたまま、お待ちください。",working:true,done:"やめる"});
 if(!dialog.open)dialog.showModal();
 root.navigator.wakeLock?.request("screen").then(lock=>{if(job===mine&&!file)wake=lock;else lock.release();}).catch(()=>{});
 try{
  await ready();
  const made=await root.KanaVideo.make({...take,signal:mine.signal,onProgress:value=>{if(job===mine)bar.value=value;}});
  if(job!==mine)return;
  const now=new Date(),stamp=[now.getFullYear(),now.getMonth()+1,now.getDate(),now.getHours(),now.getMinutes()].map(v=>String(v).padStart(2,"0")).join("");
  file=new File([made.blob],`hentaigana-${stamp}.mp4`,{type:"video/mp4"});
  url=root.URL.createObjectURL(file);video.src=url;video.play().catch(()=>{});
  wake?.release?.().catch(()=>{});wake=null;
  show({heading:"動画ができました",action:"保存する",preview:true});act.focus({preventScroll:true});
 }catch(error){
  if(job!==mine||mine.signal.aborted)return;
  console.error("[kana-video]",error);
  show({heading:"動画を作れませんでした",text:"ほかのアプリを閉じてから、もう一度お試しください。",action:"もう一度作る"});
 }
}
async function save(){
 // スマホとタブレットは共有の画面から保存し、パソコンはそのままファイルに保存する。
 if(root.matchMedia("(pointer:coarse)").matches&&root.navigator.canShare?.({files:[file]})){
  try{await root.navigator.share({files:[file]});return;}catch(error){if(error?.name==="AbortError")return;}
 }
 const a=doc.createElement("a");a.href=url;a.download=file.name;doc.body.append(a);a.click();a.remove();
 note.textContent="動画を書き出しました。";
}
button.addEventListener("click",make);
act.addEventListener("click",()=>file?save():make());
close.addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>{clear();button.focus({preventScroll:true});});
})(window);
