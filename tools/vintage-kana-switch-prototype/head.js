// 切り替えの動きの向きを決める（見本）。<head> で、最初の描画より前に動かす。
(()=>{
 const root=document.documentElement;
 const isDetail=/detail\.html$/.test(location.pathname);
 const asked=new URLSearchParams(location.search).get("motion");
 if(asked)sessionStorage.setItem("vk-proto:motion",asked);
 addEventListener("pagereveal",e=>{
  if(!e.viewTransition)return;
  root.dataset.vkMotion=sessionStorage.getItem("vk-proto:motion")||"slide";
  // 行き先だけで向きが決まるので、ブラウザの「戻る」でもボタンでも逆向きになる。
  root.dataset.vkDir=isDetail?"go":"back";
  root.dataset.vkMoving="";
  root.style.setProperty("--vk-slow",sessionStorage.getItem("vk-proto:slow")||"1");
  const vt=e.viewTransition;window.__vkVT=vt;
  vt.ready.catch(()=>{});
  vt.finished.finally(()=>{delete root.dataset.vkMoving;delete root.dataset.vkMotion;delete root.dataset.vkDir;});
 });
})();
