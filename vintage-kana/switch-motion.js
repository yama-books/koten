/* 切り替えの動きの向きを、最初の描画より前に決める。<head> で、止めずに読む指定（async・defer）を付けずに読む。 */
(()=>{
const root=document.documentElement;
const side=url=>/\/detail\.html$/.test(new URL(url,location.href).pathname)?"detail":"simple";
const here=side(location.href);
const from=window.navigation?.activation?.from?.url||document.referrer;
let switched=false;
try{const url=new URL(from);switched=url.origin===location.origin&&new URL("./",url).pathname===new URL("./",location.href).pathname&&side(url)!==here;}catch{}
// もう片方から来たときだけ、画面がそろってから動かす。初めて開くときは、待機画面をすぐ出す。
if(switched&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
 const link=document.createElement("link");link.rel="expect";link.href="#vkSwitchReady";link.blocking="render";document.head.append(link);
}
// iPhone のホーム画面から開いたアプリでは、ページをまたぐ動きが働かない。対応していないブラウザも含めて、
// 押された画面を先に送り出し、次の画面がそろってから送り込む。両方が重なって動かないよう、もとの動きは切る。
const own=navigator.standalone===true||!("onpagereveal" in window);
if(own){
 const KEY="vintage-kana:switch-slide:v1",still=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
 const style=document.createElement("style");style.textContent="@view-transition{navigation:none}";document.head.append(style);
 const clear=()=>{delete root.dataset.vkSlide;};
 let coming=false;
 try{coming=sessionStorage.getItem(KEY)===here;sessionStorage.removeItem(KEY);}catch{}
 if(coming&&!still()){
  root.dataset.vkSlide="wait-"+here;
  document.addEventListener("DOMContentLoaded",()=>{
   const limit=performance.now()+1000;
   const start=()=>{
    const boot=document.getElementById("vkmStartup")||document.getElementById("vkmBoot");
    if(boot&&!boot.hidden&&performance.now()<limit)return requestAnimationFrame(start);
    root.dataset.vkSlide="in-"+here;setTimeout(clear,600);
   };
   requestAnimationFrame(start);
  });
  // 何かで止まっても、画面が隠れたままにならないようにする。
  setTimeout(()=>{if(root.dataset.vkSlide?.startsWith("wait"))clear();},4000);
 }
 document.addEventListener("click",event=>{
  const link=event.target.closest?.(".detail-link,.modeLink");
  if(!link||event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||still())return;
  const to=side(link.href);if(to===here)return;
  event.preventDefault();if(root.dataset.vkSlide?.startsWith("out"))return;
  try{sessionStorage.setItem(KEY,to);}catch{}
  root.dataset.vkSlide="out-"+to;
  setTimeout(()=>{location.href=link.href;},300);
  setTimeout(clear,5000);
 });
 // 「戻る」で前の画面がそのまま出てきたとき、送り出したままにしない。
 window.addEventListener("pageshow",event=>{if(event.persisted)clear();});
 return;
}
window.addEventListener("pagereveal",event=>{
 const transition=event.viewTransition;if(!transition)return;
 // 行き先だけで向きが決まるので、ボタンでもブラウザの「戻る」でも、逆向きに動く。
 root.dataset.vkSwitch=here;
 transition.ready.catch(()=>{});
 transition.finished.catch(()=>{}).then(()=>{delete root.dataset.vkSwitch;});
});
})();
