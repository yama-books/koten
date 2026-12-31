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
window.addEventListener("pagereveal",event=>{
 const transition=event.viewTransition;if(!transition)return;
 // 行き先だけで向きが決まるので、ボタンでもブラウザの「戻る」でも、逆向きに動く。
 root.dataset.vkSwitch=here;
 transition.ready.catch(()=>{});
 transition.finished.catch(()=>{}).then(()=>{delete root.dataset.vkSwitch;});
});
})();
