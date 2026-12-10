// Hidden card effects for the private Kotodama trial.
// A touch shows a faint light. Holding on a card that has an effect gathers the light until it fires once.
// Effects only replay information that is already printed on the card. They never grant cards or change records.

const CHARGE_MS=1450, TAP_GLOW_MS=460, DECAY_MS=300;

// Optional effect attribute per card. Cards without an entry only reflect light.
export const HIDDEN_EFFECTS={
  "keri:N:0":"reveal",
  "zu:N:0":"vanish",
  "keri:R:2":"world"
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

// Immersive scenes for a few rare cards with a background picture. After the burst the picture
// opens out of the card to fill the screen, the auxiliary's senses play out in it, and the
// picture closes back into the card. A tap skips to the close. Nothing here changes records.
// Senses come from the card itself; the gloss lines are the scene's own short school glosses.
const WORLDS={
  keri:{
    beats:[
      {sense:"過去",gloss:"〜た",tone:"past"},
      {sense:"詠嘆",gloss:"〜だなあ",tone:"bloom"}
    ]
  }
};

function world(host,cardId){
  const doc=host.ownerDocument, dialog=host.closest("dialog")||doc.body;
  const cfg=WORLDS[cardId.split(":")[0]];
  const img=host.querySelector("img.kd-bg");
  if(!cfg||!img)return null;
  const senses=(host.querySelector(".kc-meaning")?.textContent||"").split("・").map(s=>s.trim()).filter(Boolean);
  const conn=host.querySelector(".kd-fc-conn")?.textContent.trim()||"";
  const word=host.querySelector(".kc-word")?.textContent.trim()||"";
  const beats=cfg.beats.filter(b=>senses.includes(b.sense));
  const r=host.getBoundingClientRect(), vw=innerWidth, vh=innerHeight;
  const from=`inset(${r.top}px ${vw-r.right}px ${vh-r.bottom}px ${r.left}px round 13px)`;
  const scene=doc.createElement("div");
  scene.className="kd-world";scene.setAttribute("aria-hidden","true");
  const pic=doc.createElement("img");pic.className="kd-world-pic";pic.src=img.currentSrc||img.src;pic.alt="";
  const tint=node(doc,"kd-world-tint"), water=node(doc,"kd-world-water"), motes=node(doc,"kd-world-motes"), words=node(doc,"kd-world-words");
  scene.append(pic,tint,water,motes,words);
  dialog.append(scene);
  const anims=[];
  const run=(el,frames,opt)=>{const a=el.animate(frames,{fill:"both",...opt});anims.push(a);return a};
  const OPEN=650, BEAT=2100, CONN=1300, CLOSE=700;
  let t=OPEN-150;
  run(scene,[{clipPath:from},{clipPath:"inset(0px 0px 0px 0px round 0px)"}],{duration:OPEN,easing:"cubic-bezier(.6,0,.2,1)"});
  const total=OPEN+beats.length*BEAT+CONN;
  // A slow travel down the picture from the empty paper to the water.
  run(pic,[{transform:"scale(1.32) translate(4%,12%)"},{transform:"scale(1.12) translate(-3%,-6%)"}],{duration:total,easing:"ease-in-out"});
  const slam=(text,cls,at,hold)=>{
    const w=node(doc,cls);w.textContent=text;words.append(w);
    // Easing per step: a hard landing, a slow swell while it holds, a quick fade.
    run(w,[
      {opacity:0,transform:"scale(1.9)",filter:"blur(8px)",easing:"cubic-bezier(.2,.9,.25,1)"},
      {opacity:1,transform:"scale(.96)",filter:"blur(0px)",offset:.1,easing:"ease-out"},
      {opacity:1,transform:"scale(1)",filter:"blur(0px)",offset:.16,easing:"linear"},
      {opacity:1,transform:"scale(1.03)",filter:"blur(0px)",offset:.88,easing:"ease-in"},
      {opacity:0,transform:"scale(1.08)",filter:"blur(3px)"}
    ],{duration:hold,delay:at});
    return w;
  };
  for(const b of beats){
    if(b.tone==="past"){
      scene.classList.add("kd-world-past");
      run(tint,[{opacity:0},{opacity:.55,offset:.2},{opacity:.55,offset:.85},{opacity:0}],{duration:BEAT,delay:t});
      for(let i=0;i<4;i++){
        const ring=node(doc,"kd-world-ripple");
        ring.style.left=(18+i*19+Math.random()*8)+"%";ring.style.top=(76+Math.random()*12)+"%";
        water.append(ring);
        run(ring,[{opacity:0,transform:"translate(-50%,-50%) scale(.2)"},{opacity:.9,offset:.2},{opacity:0,transform:"translate(-50%,-50%) scale(3.4)"}],
          {duration:1700,delay:t+200+i*380,easing:"ease-out"});
      }
    }else{
      const flash=node(doc,"kd-world-flash");scene.append(flash);
      run(flash,[{opacity:0},{opacity:.85,offset:.18},{opacity:0}],{duration:900,delay:t-120,easing:"ease-out"});
      run(pic,[{filter:"sepia(.85) saturate(.45) brightness(.98)"},{filter:"sepia(0) saturate(1.25) brightness(1.08)",offset:.35},{filter:"sepia(0) saturate(1.1) brightness(1.03)"}],{duration:BEAT,delay:t});
      for(let i=0;i<22;i++){
        const m=node(doc,"kd-world-mote");
        m.style.left=(40+Math.random()*58)+"%";m.style.top=(62+Math.random()*34)+"%";
        motes.append(m);
        run(m,[{opacity:0,transform:"translate(0,0) scale(.6)"},{opacity:1,offset:.25},{opacity:0,transform:`translate(${(Math.random()-.5)*60}px,${-(120+Math.random()*220)}px) scale(1.2)`}],
          {duration:1600+Math.random()*900,delay:t+150+Math.random()*700,easing:"ease-out"});
      }
    }
    slam(b.sense,"kd-world-sense",t,BEAT);
    const g=node(doc,"kd-world-gloss");g.textContent=b.gloss;words.append(g);
    run(g,[{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none",offset:.3},{opacity:1,offset:.85},{opacity:0}],{duration:BEAT-300,delay:t+300});
    t+=BEAT;
  }
  // Connection: what the word attaches to, then the word itself lands with a jolt.
  if(conn){
    slam(conn,"kd-world-conn",t,CONN);
    slam("＋"+word,"kd-world-word",t+260,CONN-260);
    run(scene,[{transform:"none"},{transform:"translate(-6px,3px)",offset:.05},{transform:"translate(5px,-4px)",offset:.1},{transform:"translate(-3px,2px)",offset:.15},{transform:"none",offset:.22},{transform:"none"}],{duration:CONN,delay:t+260});
    t+=CONN;
  }
  const end=t;
  let finish, closer=null;
  const done=new Promise(r=>finish=r);
  const close=at=>{
    closer?.cancel();
    closer=scene.animate([{clipPath:"inset(0px 0px 0px 0px round 0px)",opacity:1},{clipPath:from,opacity:1,offset:.85},{clipPath:from,opacity:0}],
      {duration:CLOSE,delay:at,easing:"cubic-bezier(.6,0,.3,1)",fill:"both"});
    const mine=closer;
    mine.finished.then(()=>{if(closer===mine)finish()},()=>{});
  };
  // Tap to skip: drop the remaining beats and close now.
  let skipped=false;
  scene.addEventListener("pointerdown",event=>{
    event.preventDefault();
    if(skipped)return;
    skipped=true;
    anims.forEach(a=>{if(a.effect?.target!==scene)a.cancel()});
    words.replaceChildren();
    close(0);
  });
  close(end);
  return {
    done,
    cancel(){anims.forEach(a=>a.cancel());closer?.cancel();scene.remove();finish()},
    cleanup(){scene.remove()}
  };
}

const EFFECTS={reveal,vanish,world};

const rand=(a,b)=>a+Math.random()*(b-a);

// The whole card takes on light: an inner veil over the face plus a halo around the frame.
function aura(host,layer,strength,duration){
  const doc=layer.ownerDocument, veil=node(doc,"kd-fx-veil");
  layer.append(veil);
  const a=veil.animate([{opacity:0},{opacity:strength,offset:.25},{opacity:0}],{duration,easing:"ease-out"});
  a.finished.then(()=>veil.remove(),()=>veil.remove());
  const halo=`0 0 ${Math.round(10+18*strength)}px ${Math.round(2+4*strength)}px rgb(255 206 110 / ${(.45+.4*strength).toFixed(2)})`;
  const h=host.animate([{boxShadow:"0 0 0 0 rgb(255 206 110 / 0)"},{boxShadow:halo,offset:.25},{boxShadow:"0 0 0 0 rgb(255 206 110 / 0)"}],{duration,easing:"ease-out"});
  return [a,h];
}

export function createHiddenFx(){
  let host=null, layer=null, effect=null, raf=0, press=null, running=null, fired=false, glow=[];
  const enabled=new URLSearchParams(location.search).get("hiddenFx")!=="0";

  function stopLoop(){if(raf)cancelAnimationFrame(raf);raf=0}
  // --kd-charge drives everything that grows; --kd-flick is a slow uneven shimmer on top of it.
  function setCharge(level,now=performance.now()){
    if(!host)return;
    const s=now/1000, flick=level?(.5+.22*Math.sin(s*7.3)+.17*Math.sin(s*12.9+1.7)+.11*Math.sin(s*21.1+.4)):0;
    host.style.setProperty("--kd-charge",level.toFixed(3));
    host.style.setProperty("--kd-flick",flick.toFixed(3));
    host.classList.toggle("kd-charging",level>0);
  }
  function clearSpot(){layer?.querySelector(".kd-fx-charge")?.remove()}

  let cardId="";
  function attach(tile,id){
    reset();
    host=tile;cardId=id;
    effect=enabled?HIDDEN_EFFECTS[id]||null:null;
    fired=false;
    layer=node(tile.ownerDocument,"kd-fx");
    tile.append(layer);
  }

  // Any card: the touched spot glints and the whole card, frame included, briefly takes on light.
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
    glow.forEach(a=>a.cancel());
    glow=aura(host,layer,.55,520);
  }

  // Uneven light gathering over the card: flares scattered across the face and streaks of unequal
  // length and angle around the finger. Each flickers on its own clock.
  function chargeLayer(x,y){
    const doc=layer.ownerDocument, box=node(doc,"kd-fx-charge");
    box.append(node(doc,"kd-fx-fill"));
    const w=host.clientWidth||1, h=host.clientHeight||1;
    for(let i=0;i<14;i++){
      const f=node(doc,"kd-fx-flare");
      f.style.left=rand(6,94)+"%";f.style.top=rand(5,95)+"%";
      f.style.setProperty("--s",rand(10,30).toFixed(1));
      f.style.setProperty("--d",rand(.45,1.25).toFixed(2)+"s");
      f.style.animationDelay=(-rand(0,1.2)).toFixed(2)+"s";
      box.append(f);
    }
    const core=node(doc,"kd-fx-core");
    core.style.left=x+"px";core.style.top=y+"px";
    let angle=rand(0,30);
    for(let i=0;i<12;i++){
      const r=node(doc,"kd-fx-streak");
      angle+=rand(18,42);
      r.style.setProperty("--a",angle.toFixed(1)+"deg");
      r.style.setProperty("--l",rand(.35,1).toFixed(2));
      r.style.setProperty("--t",rand(1,3.2).toFixed(1)+"px");
      r.style.setProperty("--d",rand(.3,.9).toFixed(2)+"s");
      r.style.animationDelay=(-rand(0,.9)).toFixed(2)+"s";
      core.append(r);
    }
    core.style.setProperty("--reach",Math.hypot(w,h).toFixed(0)+"px");
    box.append(core);
    layer.append(box);
  }

  // x, y are pixel offsets inside the card face.
  function down(x,y){
    if(!host)return;
    tapGlow(x,y);
    if(!effect||fired||running||reducedMotion())return;
    chargeLayer(x,y);
    press={t0:performance.now(),level:0,x,y};
    const tick=now=>{
      if(!press)return;
      // Ease in so a short tap stays a small glint.
      const t=Math.min(1,(now-press.t0)/CHARGE_MS);
      press.level=t*t*(1.6-.6*t);
      setCharge(press.level,now);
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
      setCharge(from*(1-t),now);
      if(t<1)raf=requestAnimationFrame(tick);else{raf=0;clearSpot()}
    };
    raf=requestAnimationFrame(tick);
  }

  // The gathered light breaks out: a flash over the whole card, a wide halo, the streaks shoot
  // past the edges and sparks spray from the finger.
  function burstOut(x,y){
    const doc=layer.ownerDocument, anims=[], parts=[];
    const ring=node(doc,"kd-fx-burst");
    ring.style.left=x+"px";ring.style.top=y+"px";
    layer.append(ring);parts.push(ring);
    anims.push(ring.animate([{opacity:.95,transform:"translate(-50%,-50%) scale(.3)"},{opacity:0,transform:"translate(-50%,-50%) scale(3.2)"}],
      {duration:620,easing:"cubic-bezier(.1,.6,.3,1)"}));
    anims.push(...aura(host,layer,1,900));
    const reach=Math.hypot(host.clientWidth,host.clientHeight);
    for(let i=0;i<26;i++){
      const s=node(doc,"kd-fx-spark");
      s.style.left=x+"px";s.style.top=y+"px";
      layer.append(s);parts.push(s);
      const a=rand(0,Math.PI*2), d=reach*rand(.25,.7), len=rand(6,18);
      anims.push(s.animate([
        {opacity:1,transform:`translate(-50%,-50%) rotate(${a}rad) translateX(0) scaleX(${len/4})`},
        {opacity:0,transform:`translate(-50%,-50%) rotate(${a}rad) translateX(${d}px) scaleX(1)`}
      ],{duration:rand(420,760),delay:rand(0,90),easing:"cubic-bezier(.15,.7,.3,1)",fill:"both"}));
    }
    layer.querySelectorAll(".kd-fx-streak").forEach(r=>{
      const c=r.cloneNode();c.classList.add("kd-fx-shot");
      ring.after(c);parts.push(c);
      c.style.left=x+"px";c.style.top=y+"px";c.style.setProperty("--reach",reach.toFixed(0)+"px");
      anims.push(c.animate([{opacity:1,transform:`rotate(${r.style.getPropertyValue("--a")}) scaleX(.6)`},
        {opacity:0,transform:`rotate(${r.style.getPropertyValue("--a")}) scaleX(1.6)`}],{duration:480,easing:"ease-out",fill:"both"}));
    });
    Promise.all(anims.map(a=>a.finished)).catch(()=>{}).then(()=>parts.forEach(p=>p.remove()));
  }

  function fire(){
    stopLoop();
    const {x,y}=press||{x:host.clientWidth/2,y:host.clientHeight/2};
    press=null;
    fired=true;
    burstOut(x,y);
    clearSpot();
    setCharge(0);
    host.classList.add("kd-fx-fired");
    const play=EFFECTS[effect];
    running=play?play(host,cardId):null;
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
    glow.forEach(a=>a.cancel());glow=[];
    host?.classList.remove("kd-fx-fired","kd-charging");
    host?.style.removeProperty("--kd-charge");
    host?.style.removeProperty("--kd-flick");
    layer?.remove();
    host=layer=effect=null;
    fired=false;
  }

  return {attach,down,up,cancel,reset,get hasEffect(){return !!effect}};
}
