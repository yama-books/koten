// 押したときの揺れと、画面の切り替わり。値は百人一首（press-puyo.ts と RouteViewportV03.tsx）と同じ。
// 見た目だけを受け持つ。動かせない環境や、動きを減らす設定では何もしない。
(function(global){
  "use strict";

  const PRESS_TARGET='button,summary,[role="button"],.example-toggle';
  // transform ではなく scale だけを動かす。ボタンが自分で持つ transform と重なっても位置が飛ばない。
  const WOBBLE=[
    {scale:"1"},
    {scale:"1.04 .93",offset:.25},
    {scale:".98 1.04",offset:.5},
    {scale:"1.01 .99",offset:.75},
    {scale:"1"}
  ];
  const ENTER={forward:{duration:280,offset:24},back:{duration:240,offset:-24}};

  function play(element,frames,timing){
    if(!element || document.hidden || global.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try{
      element.animate(frames,timing);
    }catch(_error){ /* 動かなくても操作は続ける */ }
  }
  function enter(element,direction){
    const {duration,offset}=ENTER[direction];
    play(element,[
      {transform:`translateX(${offset}px)`,opacity:0},
      {transform:"none",opacity:1}
    ],{duration,easing:"cubic-bezier(.2,0,0,1)"});
  }

  document.addEventListener("pointerdown",event=>{
    if(event.button!==0 || !(event.target instanceof Element)) return;
    const target=event.target.closest(PRESS_TARGET);
    if(!target || target.matches(':disabled,[aria-disabled="true"]')) return;
    play(target,WOBBLE,{duration:420,easing:"ease-out"});
  },{capture:true,passive:true});

  global.ConjMotion={enter};
})(globalThis);
