/* 動画用の枠の中だけで使う時計。画面の時間を止め、tick() で渡した時刻まで演出を進める。
 * 本番の演出コードは変えず、時刻・タイマー・コマ・乱数・アニメーションの元だけを差し替える。 */
(root=>{
"use strict";
let now=0,nextId=1,frames=[],timers=[];
const started=new Map();
root.performance.now=()=>now;
root.requestAnimationFrame=run=>{const id=nextId++;frames.push({id,run});return id;};
root.cancelAnimationFrame=id=>{frames=frames.filter(f=>f.id!==id);};
root.setTimeout=(run,ms=0,...args)=>{const id=nextId++;timers.push({id,at:now+Math.max(0,Number(ms)||0),run:()=>run(...args)});return id;};
root.clearTimeout=id=>{timers=timers.filter(t=>t.id!==id);};
// 同じ種からは、いつも同じ動きになる。
const seed=value=>{let a=value>>>0;root.Math.random=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};};
// CSS と WAAPI のアニメーションは止めておき、この時計の時刻を入れる。
function syncAnimations(){
 for(const animation of root.document.getAnimations()){
  if(!started.has(animation)){started.set(animation,now);animation.pause();}
  const elapsed=now-started.get(animation),end=animation.effect?.getComputedTiming().endTime??0;
  // 小数の誤差で終わりの直前に止まると、終わりの合図が来ないので、わずかに早めに終える。
  if(elapsed>=end-.01)animation.finish();else animation.currentTime=elapsed;
 }
}
const settle=()=>new Promise(resolve=>{const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();resolve();};c.port2.postMessage(0);});
async function tick(to){
 for(;;){
  timers.sort((a,b)=>a.at-b.at||a.id-b.id);
  if(!timers.length||timers[0].at>to)break;
  const timer=timers.shift();now=Math.max(now,timer.at);syncAnimations();timer.run();await settle();
 }
 now=to;
 const due=frames;frames=[];for(const frame of due)frame.run(now);
 await settle();syncAnimations();await settle();
}
root.KanaVideoClock={tick,seed,now:()=>now};
})(window);
