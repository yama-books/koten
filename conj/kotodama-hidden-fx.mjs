// Hidden card effects for the private Kotodama trial.
// A touch shows a faint light. Holding on a card that has an effect gathers the light until it fires once.
// Effects only replay information that is already printed on the card. They never grant cards or change records.

const CHARGE_MS=1450, TAP_GLOW_MS=420, DECAY_MS=300;

// Optional effect attribute per card. Cards without an entry only reflect light.
export const HIDDEN_EFFECTS={
  "keri:N:0":"reveal",
  "zu:N:0":"vanish"
};

const reducedMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;

function node(doc,cls){const x=doc.createElement("span");x.className=cls;x.setAttribute("aria-hidden","true");return x}

// Connection first, then meaning: each rises large at the centre and settles into its printed place.
function reveal(host){
  const anims=[], clones=[];
  const stage=host.querySelector(".kd-front-content")||host;
  const targets=[".kc-connection",".kc-meaning"].map(s=>stage.querySelector(s)).filter(Boolean);
  const box=stage.getBoundingClientRect();
  targets.forEach((target,index)=>{
    const r=target.getBoundingClientRect();
    const clone=target.cloneNode(true);
    clone.removeAttribute("id");
    clone.classList.add("kd-fx-clone");
    clone.setAttribute("aria-hidden","true");
    clone.style.left=(r.left-box.left)+"px";
    clone.style.top=(r.top-box.top)+"px";
    clone.style.width=r.width+"px";
    stage.append(clone);
    clones.push(clone);
    const dx=box.width/2-(r.left-box.left+r.width/2), dy=box.height*.42-(r.top-box.top+r.height/2);
    const delay=index*900;
    anims.push(target.animate([{opacity:1},{opacity:0,offset:.08},{opacity:0,offset:.82},{opacity:1}],
      {duration:1700,delay,easing:"linear",fill:"backwards"}));
    anims.push(clone.animate([
      {opacity:0,transform:`translate(${dx}px,${dy}px) scale(.7)`,filter:"blur(3px)"},
      {opacity:1,transform:`translate(${dx}px,${dy}px) scale(1.55)`,filter:"blur(0)",offset:.28},
      {opacity:1,transform:`translate(${dx}px,${dy}px) scale(1.5)`,offset:.55},
      {opacity:1,transform:"none",offset:.9},
      {opacity:0,transform:"none"}
    ],{duration:1700,delay,easing:"cubic-bezier(.2,.7,.2,1)",fill:"both"}));
  });
  return {
    done:Promise.all(anims.map(a=>a.finished)).catch(()=>{}),
    cancel(){anims.forEach(a=>a.cancel());clones.forEach(c=>c.remove())},
    cleanup(){clones.forEach(c=>c.remove())}
  };
}

// ず (打消): the word dissolves into rising specks, holds as a faint trace, then returns.
function vanish(host){
  const doc=host.ownerDocument, anims=[], specks=[];
  const word=host.querySelector(".kc-word");
  if(!word)return null;
  const box=host.getBoundingClientRect(), r=word.getBoundingClientRect();
  anims.push(word.animate([
    {opacity:1,filter:"blur(0)",transform:"none"},
    {opacity:.06,filter:"blur(6px)",transform:"translateY(-4%) scale(1.04)",offset:.3},
    {opacity:.06,filter:"blur(6px)",transform:"translateY(-4%) scale(1.04)",offset:.62},
    {opacity:1,filter:"blur(0)",transform:"none"}
  ],{duration:2600,easing:"ease-in-out"}));
  for(let i=0;i<18;i++){
    const s=node(doc,"kd-fx-speck");
    const x=r.left-box.left+r.width*(.15+.7*Math.random()), y=r.top-box.top+r.height*(.1+.8*Math.random());
    s.style.left=x+"px";s.style.top=y+"px";
    host.append(s);specks.push(s);
    const rise=-(30+Math.random()*70), drift=(Math.random()-.5)*40;
    anims.push(s.animate([
      {opacity:0,transform:"translate(0,0) scale(1)"},
      {opacity:1,offset:.15},
      {opacity:0,transform:`translate(${drift}px,${rise}px) scale(.4)`}
    ],{duration:1100+Math.random()*500,delay:Math.random()*350,easing:"ease-out",fill:"both"}));
  }
  return {
    done:Promise.all(anims.map(a=>a.finished)).catch(()=>{}),
    cancel(){anims.forEach(a=>a.cancel());specks.forEach(s=>s.remove())},
    cleanup(){specks.forEach(s=>s.remove())}
  };
}

const EFFECTS={reveal,vanish};

export function createHiddenFx(){
  let host=null, layer=null, effect=null, raf=0, press=null, running=null, fired=false;
  const enabled=new URLSearchParams(location.search).get("hiddenFx")!=="0";

  function stopLoop(){if(raf)cancelAnimationFrame(raf);raf=0}
  function setCharge(level){
    if(!host)return;
    host.style.setProperty("--kd-charge",level.toFixed(3));
    host.classList.toggle("kd-charging",level>0);
  }
  function clearSpot(){layer?.querySelector(".kd-fx-core")?.remove()}

  function attach(tile,cardId){
    reset();
    host=tile;
    effect=enabled?HIDDEN_EFFECTS[cardId]||null:null;
    fired=false;
    layer=node(tile.ownerDocument,"kd-fx");
    tile.append(layer);
  }

  // Reduced motion keeps the light but drops its growth: opacity only.
  function tapGlow(x,y){
    if(!layer)return;
    const g=node(layer.ownerDocument,"kd-fx-tap");
    g.style.left=x+"px";g.style.top=y+"px";
    layer.append(g);
    const still=reducedMotion();
    g.animate(still?[{opacity:0},{opacity:1,offset:.3},{opacity:0}]
      :[{opacity:0,transform:"translate(-50%,-50%) scale(.5)"},{opacity:1,offset:.3},{opacity:0,transform:"translate(-50%,-50%) scale(1.25)"}],
      {duration:TAP_GLOW_MS,easing:"ease-out"}).finished.then(()=>g.remove(),()=>g.remove());
  }

  // x, y are pixel offsets inside the card face.
  function down(x,y){
    if(!host)return;
    tapGlow(x,y);
    if(!effect||fired||running||reducedMotion())return;
    const core=node(layer.ownerDocument,"kd-fx-core");
    core.style.left=x+"px";core.style.top=y+"px";
    core.append(node(layer.ownerDocument,"kd-fx-rays"));
    layer.append(core);
    press={t0:performance.now(),level:0};
    const tick=now=>{
      if(!press)return;
      // Ease in so a short tap stays a small glint.
      const t=Math.min(1,(now-press.t0)/CHARGE_MS);
      press.level=t*t*(1.6-.6*t);
      setCharge(press.level);
      if(t>=1){fire();return}
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }

  function decay(){
    stopLoop();
    const from=press?.level||0;
    press=null;
    if(!from){setCharge(0);clearSpot();return}
    const t0=performance.now();
    const tick=now=>{
      const t=Math.min(1,(now-t0)/DECAY_MS);
      setCharge(from*(1-t));
      if(t<1)raf=requestAnimationFrame(tick);else{raf=0;clearSpot()}
    };
    raf=requestAnimationFrame(tick);
  }

  function fire(){
    stopLoop();
    press=null;
    fired=true;
    const burst=node(layer.ownerDocument,"kd-fx-burst");
    const core=layer.querySelector(".kd-fx-core");
    if(core){burst.style.left=core.style.left;burst.style.top=core.style.top}
    layer.append(burst);
    clearSpot();
    setCharge(0);
    host.classList.add("kd-fx-fired");
    burst.animate([{opacity:.9,transform:"translate(-50%,-50%) scale(.3)"},{opacity:0,transform:"translate(-50%,-50%) scale(2.6)"}],
      {duration:520,easing:"cubic-bezier(.1,.6,.3,1)"}).finished.then(()=>burst.remove(),()=>burst.remove());
    const play=EFFECTS[effect];
    running=play?play(host):null;
    running?.done.then(()=>{running?.cleanup();running=null;host?.classList.remove("kd-fx-fired")});
  }

  // Released before the light is full: let it fade. A finished effect stays still.
  function up(){if(press)decay()}

  // Drag, scroll, pinch, page change, close or hidden page: stop without firing.
  function cancel(){
    stopLoop();
    press=null;
    setCharge(0);
    clearSpot();
  }

  function reset(){
    cancel();
    running?.cancel();
    running=null;
    host?.classList.remove("kd-fx-fired","kd-charging");
    host?.style.removeProperty("--kd-charge");
    layer?.remove();
    host=layer=effect=null;
    fired=false;
  }

  return {attach,down,up,cancel,reset,get hasEffect(){return !!effect}};
}
