// 見本だけに出る、動きを選ぶ帯。本番には入れない。
(()=>{
 const names={slide:"A 横",cube:"B サイコロ",flip:"C めくる"};
 const get=k=>sessionStorage.getItem("vk-proto:"+k);
 const bar=document.createElement("div");bar.id="vkProtoBar";
 bar.innerHTML=`<style>#vkProtoBar{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));translate:-50%;z-index:3000;display:flex;gap:4px;padding:5px;border-radius:999px;background:#2f3138;view-transition-name:vk-proto-bar;white-space:nowrap}
 #vkProtoBar button{all:unset;box-sizing:border-box;min-height:40px;padding:8px 13px;border-radius:999px;color:#fff;font:700 13px/24px sans-serif;cursor:pointer}#vkProtoBar button[aria-pressed=true]{background:#fff;color:#2f3138}</style>`;
 const draw=()=>bar.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.m?b.dataset.m===(get("motion")||"slide"):get("slow")==="4")));
 for(const [m,label] of Object.entries(names))bar.insertAdjacentHTML("beforeend",`<button type="button" data-m="${m}">${label}</button>`);
 bar.insertAdjacentHTML("beforeend",`<button type="button">ゆっくり</button>`);
 bar.onclick=e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.m)sessionStorage.setItem("vk-proto:motion",b.dataset.m);else sessionStorage.setItem("vk-proto:slow",get("slow")==="4"?"1":"4");draw();};
 document.body.append(bar);draw();
})();
