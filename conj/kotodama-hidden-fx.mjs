// Hidden card effects. They are not announced in the UI.
// A touch shows a faint light. Holding on a card that has an effect gathers the light until it fires once.
// Effects only replay information that is already printed on the card. They never grant cards or change records.

const CHARGE_MS=1600, TAP_GLOW_MS=900, DECAY_MS=300, WHITE_MS=1000;
// Reading pace for text that must be read, in ms per character: 180 ms is about 330 characters a
// minute, slower than ordinary silent reading of modern prose (roughly 400 to 600 a minute) because
// this is classical kana verse read vertically while the picture moves.
const READ_MS=180;
// The poem is not just read but taken in: it writes in at about half the reading pace, with a
// breath between its five phrases, and rests on screen before it fades.
const POEM_MS=330, POEM_GAP=550, POEM_REST=3000;

// Optional effect attribute per card. Cards without an entry only reflect light.
export const HIDDEN_EFFECTS={
  "keri:N:0":"reveal",
  "zu:N:0":"vanish",
  "keri:R:0":"world",
  "keri:R:1":"world",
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
// opens out of the card to fill the screen and the camera travels through it in depth: the
// picture is split into a far, a middle and a near layer that move at different rates, with
// mist and blurred lights in front. The senses printed on the card play out, a poem using the
// auxiliary appears, the word itself flies through the layers and lands, and the picture closes
// back into the card. A tap skips to the close. Nothing here changes records.
// Senses come from the card; the gloss lines are the scene's own short school glosses; the poem
// text is the confirmed Hyakunin Isshu text from this repository.
const KERI_BEATS=[
  {sense:"過去",gloss:"〜た",tone:"past"},
  {sense:"詠嘆",gloss:"〜だなあ",tone:"bloom"}
];
// keri built onto other auxiliaries, with their meanings. Checked in Seisen-ban Nihon Kokugo
// Daijiten (JapanKnowledge, 2026-12-12): にけり・たりけり・ざりけり・なりけり have entries of their
// own and the glosses are theirs. ありけり and けるかな have none: ありけり is glossed from the
// examples under けり (「貴くありけり」「むかし、をとこ有りけり」), and けるかな joins the けり gloss
// 「…たのだな」 to the exclamation of かな.
const KERI_PHRASES=[["に","けり","〜てしまったことよ"],["たり","けり","〜たのだった"],["ざり","けり","〜なかった"],
  ["なり","けり","〜であったのだなあ"],["あり","けり","あった・いた"],["","ける","かな　〜たのだなあ"]];
// How the phrases come in: "swirl" sends them flying all at once; "seq" brings them one at a
// time, the phrase landing large and then its meaning. Each hold picks one, swirl more often, so
// the same card now and then plays differently. ?kdVariant=seq|swirl fixes it for checking.
const pickVariant=doc=>{
  const forced=new URLSearchParams(doc.defaultView?.location.search||"").get("kdVariant");
  if(forced==="seq"||forced==="swirl")return forced;
  return Math.random()<.35?"seq":"swirl";
};
const SEQ_COUNT=4, SEQ_LEAD=900, SEQ_REST=1500, SEQ_GAP=300;

// One scene per card. style picks how the picture moves: "depth" travels into layers cut from
// the picture, "kaleido" turns rings of the pattern like a kaleidoscope, "wind" pans across an
// autumn field with the grasses swaying and leaves blown through. Poem texts are the confirmed
// Hyakunin Isshu texts in packages/hyakunin; phrase glosses follow Seisen-ban Nihon Kokugo
// Daijiten where it has the phrase.
const WORLDS={
  // Lotus pond: Hyakunin Isshu 9; the phrases are keri built onto other auxiliaries.
  "keri:R:2":{
    style:"depth",water:true,beats:KERI_BEATS,
    chain:KERI_PHRASES,
    poem:{ku:["花の色は","うつりにけりな","いたづらに","わが身世にふる","ながめせしまに"],key:"けり",author:"小野小町",ref:"百人一首 九"},
    // Where the near layer (the flowers) sits in the picture, as a CSS mask position.
    near:"72% 80%"
  },
  // Shippo pattern: Hyakunin Isshu 37, scattered jewels of dew; the phrases are kakari-musubi
  // closing in keri (ぞ・なむ・や・か close in the attributive ける, こそ in the realis けれ).
  "keri:R:0":{
    style:"kaleido",beats:KERI_BEATS,
    chain:[["ぞ…","ける","連体形で結ぶ"],["なむ…","ける","連体形で結ぶ"],["や…","ける","連体形で結ぶ"],["か…","ける","連体形で結ぶ"],["こそ…","けれ","已然形で結ぶ"]],
    poem:{ku:["白露に","風の吹きしく","秋の野は","つらぬきとめぬ","玉ぞ散りける"],key:"ける",author:"文屋朝康",ref:"百人一首 三七"},
    near:null
  },
  // Crab and water grasses: Hyakunin Isshu 47, autumn come to an overgrown house; the phrases
  // are "...ni keri" as they occur in other Hyakunin Isshu poems.
  "keri:R:1":{
    style:"wind",water:true,beats:KERI_BEATS,
    chain:[["咲きに","けり","百人一首 七三"],["来に","けり","百人一首 四七"],["立ちに","けり","百人一首 四一"],["いでに","けり","百人一首 四〇"],["ふけに","ける","百人一首 六"],["うつりに","けり","百人一首 九"]],
    poem:{ku:["八重むぐら","しげれる宿の","さびしきに","人こそ見えね","秋は来にけり"],key:"けり",author:"恵慶法師",ref:"百人一首 四七"},
    near:"84% 76%"
  }
};

// Catmull-Rom through points, sampled evenly; returns [x,y,angle] per sample.
function trail(points,n){
  const out=[];
  for(let i=0;i<=n;i++){
    const u=i/n*(points.length-1), k=Math.min(points.length-2,Math.floor(u)), t=u-k;
    const p0=points[Math.max(0,k-1)],p1=points[k],p2=points[k+1],p3=points[Math.min(points.length-1,k+2)];
    const f=(a,b,c,d)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
    const g=(a,b,c,d)=>.5*((-a+c)+2*(2*a-5*b+4*c-d)*t+3*(-a+3*b-3*c+d)*t*t);
    out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1]),Math.atan2(g(p0[1],p1[1],p2[1],p3[1]),g(p0[0],p1[0],p2[0],p3[0]))]);
  }
  return out;
}

function world(host,cardId){
  const doc=host.ownerDocument, dialog=host.closest("dialog")||doc.body;
  const cfg=WORLDS[cardId];
  const img=host.querySelector("img.kd-bg");
  if(!cfg||!img)return null;
  const senses=(host.querySelector(".kc-meaning")?.textContent||"").split("・").map(s=>s.trim()).filter(Boolean);
  const conn=host.querySelector(".kd-fc-conn")?.textContent.trim()||"";
  const word=host.querySelector(".kc-word")?.textContent.trim()||"";
  const beats=cfg.beats.filter(b=>senses.includes(b.sense));
  const r=host.getBoundingClientRect(), vw=innerWidth, vh=innerHeight, vmin=Math.min(vw,vh);
  const from=`inset(${r.top}px ${vw-r.right}px ${vh-r.bottom}px ${r.left}px round 13px)`;
  const src=img.currentSrc||img.src;
  const mk=(cls,parent)=>{const n=node(doc,cls);parent?.append(n);return n};
  const pic=cls=>{const i=doc.createElement("img");i.className="kd-world-layer "+cls;i.src=src;i.alt="";return i};

  const scene=doc.createElement("div");
  scene.className="kd-world";scene.setAttribute("aria-hidden","true");
  scene.style.setProperty("--near",cfg.near||"70% 78%");
  if(!cfg.near)scene.classList.add("kd-world-flat");
  const style=cfg.style||"depth";
  const cam=mk("kd-world-cam",scene);
  const far=pic("kd-world-far"), mid=pic("kd-world-mid"), near=pic("kd-world-near");
  const mistBack=mk("kd-world-mist kd-world-mist-back"), dusk=mk("kd-world-dusk"), dragonLayer=mk("kd-world-dragon"), mistFront=mk("kd-world-mist kd-world-mist-front");
  cam.append(far,mistBack,mid,dusk,dragonLayer,near,mistFront);
  if(!cfg.near)near.remove();
  // Kaleidoscope: two lattices of shippo rings turn against each other over the picture.
  const rings=style==="kaleido"?[mk("kd-world-shippo kd-world-shippo-back"),mk("kd-world-shippo kd-world-shippo-front")]:[];
  [...rings].reverse().forEach(r=>mid.after(r));
  const tint=mk("kd-world-tint",scene), water=mk("kd-world-water",scene), motes=mk("kd-world-motes",scene),
    bokeh=mk("kd-world-bokeh",scene), poemBox=mk("kd-world-poem",scene), words=mk("kd-world-words",scene);
  dialog.append(scene);

  const anims=[];
  const run=(el,frames,opt)=>{const a=el.animate(frames,{fill:"both",...opt});anims.push(a);return a};
  const soft="cubic-bezier(.45,0,.55,1)";
  // The poem is paced for reading: each column writes in at READ_MS per character, then the
  // signature at the same pace, then a pause to take in the whole poem before it fades.
  const plan={cols:[],key:0,sig:0,sigDur:0,end:0};
  if(cfg.poem){
    let w=300;
    cfg.poem.ku.forEach(ku=>{
      const d=ku.length*POEM_MS, k=ku.indexOf(cfg.poem.key);
      if(k>=0&&!plan.key)plan.key=w+k*POEM_MS;
      plan.cols.push([w,d]);w+=d+POEM_GAP;
    });
    plan.sig=w+200;plan.sigDur=(cfg.poem.author+cfg.poem.ref).replace(/\s/g,"").length*READ_MS;
    plan.end=plan.sig+plan.sigDur+POEM_REST+1200;
  }
  const variant=cfg.chain?pickVariant(doc):"swirl";
  scene.dataset.variant=variant;
  // seq: a few phrases drawn at random, each held for the phrase, its meaning and a rest.
  const seq=[];
  if(variant==="seq"){
    const pool=[...KERI_PHRASES].sort(()=>Math.random()-.5).slice(0,SEQ_COUNT);
    let w=0;
    for(const [pre,k,gl] of pool){
      const meaning=gl.replace(/^かな　/,""), dur=SEQ_LEAD+(pre+k).length*READ_MS+meaning.length*READ_MS+SEQ_REST;
      seq.push({pre,k,kana:gl.startsWith("かな"),meaning,at:w,dur});w+=dur+SEQ_GAP;
    }
    seq.span=w+600;
  }
  const T={open:1100,beat:2700,poem:plan.end,fly:1050,swirl:variant==="seq"?seq.span:4600,bang:2800,close:1000};
  const tPast=T.open-150, tPoem=tPast+beats.length*T.beat, tDragon=tPoem+(cfg.poem?T.poem:0),
    tSwirl=tDragon+T.fly-150, tBang=tSwirl+(cfg.chain?T.swirl:0), end=tBang+T.bang;
  const total=end;

  run(scene,[{clipPath:from},{clipPath:"inset(0px 0px 0px 0px round 0px)"}],{duration:T.open,easing:"cubic-bezier(.6,0,.2,1)"});
  // The card was white with light when the scene began: the white spreads out with it and slowly clears.
  const white=mk("kd-world-white",scene);
  run(white,[{opacity:1},{opacity:1,offset:.45},{opacity:0}],{duration:T.open+700,easing:soft});

  // Camera: [time 0..1, x %, y %, zoom, roll deg]. Each layer follows it scaled by its depth.
  const at=ms=>Math.min(1,Math.max(0,ms/total));
  const CAMS={
    depth:[[0,0,9,1.3,0],[at(T.open),0,7,1.26,0],[at(tPast+T.beat*.9),-3,4,1.2,-.6],[at(tPoem),1,-1,1.16,.3],
      [at(tDragon),-5,-8,1.32,.8],[at(tSwirl),4,-3,1.42,-1],[at(tBang-200),-2,-6,1.62,1.2],[at(tBang+300),0,-3,1.4,0],[1,0,-2,1.36,0]],
    // Turns about the centre, never travels.
    kaleido:[[0,0,0,1.18,0],[at(T.open),0,0,1.15,-3],[at(tPoem),0,0,1.12,4],[at(tDragon),0,0,1.2,-6],
      [at(tSwirl),0,0,1.3,7],[at(tBang-200),0,0,1.48,-5],[at(tBang+300),0,0,1.26,0],[1,0,0,1.22,0]],
    // A slow pan from right to left across the field, as if unrolling a scroll.
    wind:[[0,8,2,1.26,0],[at(T.open),7,2,1.25,0],[at(tPoem),2,0,1.2,0],[at(tDragon),-2,-2,1.26,.4],
      [at(tSwirl),-5,-3,1.32,-.4],[at(tBang-200),-7,-4,1.44,.6],[at(tBang+300),-4,-2,1.3,0],[1,-3,-1,1.28,0]]
  };
  const CAM=CAMS[style]||CAMS.depth;
  const follow=(el,d,extra="")=>run(el,CAM.map(([o,x,y,z,ro])=>({offset:o,easing:soft,
    transform:`translate(${(x*d).toFixed(2)}%,${(y*d).toFixed(2)}%) scale(${(1+(z-1)*d).toFixed(3)}) rotate(${(ro*d).toFixed(2)}deg)${extra}`})),{duration:total});
  follow(far,.45," scale(1.08)");follow(mistBack,.7);follow(mid,1);follow(near,1.75);follow(mistFront,2.3);
  run(mistBack,[{translate:"-12% 0"},{translate:"10% 0"}],{duration:total,easing:"linear"});
  run(mistFront,[{translate:"14% 2%"},{translate:"-16% -2%"}],{duration:total,easing:"linear"});
  if(rings.length){
    run(rings[0],[{rotate:"0deg",opacity:0},{opacity:.4,offset:.08},{opacity:.3,offset:.5},{opacity:.45,offset:at(tBang)},{rotate:"38deg",opacity:.3}],{duration:total,easing:"linear"});
    run(rings[1],[{rotate:"0deg",scale:"1",opacity:0},{opacity:.38,offset:.1},{scale:"1.08",opacity:.28,offset:.5},{scale:"1.2",opacity:.42,offset:at(tBang)},{rotate:"-62deg",scale:"1.1",opacity:.3}],{duration:total,easing:"linear"});
  }
  if(style==="wind"){
    // The grasses sway from their roots; gusts and leaves cross the field right to left.
    near.style.transformOrigin="84% 100%";
    run(near,[{rotate:"-.4deg"},{rotate:"1.1deg"}],{duration:2300,iterations:Infinity,direction:"alternate",easing:soft});
    const gusts=mk("kd-world-gusts",scene);
    for(let i=0;i<9;i++){
      const g=mk("kd-world-gust",gusts);
      g.style.top=rand(8,92)+"%";g.style.width=rand(18,40)+"vw";
      run(g,[{transform:"translateX(110vw)",opacity:0},{opacity:.7,offset:.2},{opacity:.7,offset:.7},{transform:"translateX(-50vw)",opacity:0}],
        {duration:rand(1600,2600),delay:rand(0,2500),iterations:Infinity,easing:"cubic-bezier(.4,0,.6,1)"});
    }
    for(let i=0;i<14;i++){
      const l=mk("kd-world-leaf",gusts);
      l.style.top=rand(5,85)+"%";l.style.setProperty("--s",rand(1.4,3.2).toFixed(1)+"vmin");
      if(i%3===0)l.classList.add("kd-world-leaf-red");
      const lift=rand(-14,6), spin=rand(360,900)*(i%2?1:-1);
      run(l,[{transform:"translate(108vw,0) rotate(0deg)"},{transform:`translate(60vw,${lift*.6}vh) rotate(${spin*.4}deg)`,offset:.35},
        {transform:`translate(25vw,${lift}vh) rotate(${spin*.7}deg)`,offset:.65},{transform:`translate(-12vw,${lift*.4}vh) rotate(${spin}deg)`}],
        {duration:rand(3200,5200),delay:rand(0,4000),iterations:Infinity,easing:"linear"});
    }
  }
  for(let i=0;i<7;i++){
    const b=mk("kd-world-bokeh-dot",bokeh);
    b.style.left=(Math.random()*100)+"%";b.style.top=(Math.random()*100)+"%";
    b.style.setProperty("--s",(14+Math.random()*22).toFixed(0)+"vmin");
    run(b,[{opacity:0,transform:"translate(0,0)"},{opacity:.55,offset:.2},{opacity:.4,offset:.8},
      {opacity:0,transform:`translate(${(Math.random()-.5)*40}vw,${-(10+Math.random()*25)}vh)`}],{duration:total,easing:"linear"});
  }

  // Big words land hard, swell slowly while held, and leave quickly. A light ring blooms behind them.
  const shake=(delay,amp=1)=>run(cam,[{translate:"0 0"},{translate:`${-7*amp}px ${4*amp}px`,offset:.08},{translate:`${6*amp}px ${-5*amp}px`,offset:.18},
    {translate:`${-3*amp}px ${2*amp}px`,offset:.3},{translate:"0 0",offset:.45},{translate:"0 0"}],{duration:600,delay,fill:"none"});
  const slam=(text,cls,delay,hold,{ring=true,jolt=1}={})=>{
    const w=mk(cls,words);w.textContent=text;
    run(w,[
      {opacity:0,transform:"scale(2.6)",filter:"blur(10px)",easing:"cubic-bezier(.2,.9,.25,1)"},
      {opacity:1,transform:"scale(.94)",filter:"blur(0px)",offset:.09,easing:"ease-out"},
      {opacity:1,transform:"scale(1)",filter:"blur(0px)",offset:.15,easing:"linear"},
      {opacity:1,transform:"scale(1.05)",filter:"blur(0px)",offset:.86,easing:"ease-in"},
      {opacity:0,transform:"scale(1.12)",filter:"blur(4px)"}
    ],{duration:hold,delay});
    if(ring){
      const h=mk("kd-world-ring",words);h.classList.add(cls+"-ring");
      run(h,[{opacity:0,transform:"translate(-50%,-50%) scale(.2)"},{opacity:.9,offset:.25},{opacity:0,transform:"translate(-50%,-50%) scale(2.4)"}],
        {duration:900,delay:delay+40,easing:"cubic-bezier(.2,.7,.3,1)"});
    }
    if(jolt)shake(delay+hold*.08,jolt);
    return w;
  };

  let t=tPast;
  const filterPast="sepia(.85) saturate(.45) brightness(.98)", filterNow="sepia(0) saturate(1.12) brightness(1.03)";
  if(beats[0]?.tone==="past")cam.style.filter=filterPast;
  for(const b of beats){
    if(b.tone==="past"){
      run(tint,[{opacity:0},{opacity:.5,offset:.2},{opacity:.5,offset:.85},{opacity:0}],{duration:T.beat,delay:t});
      for(let i=0;i<(cfg.water?4:0);i++){
        const ring=mk("kd-world-ripple",water);
        ring.style.left=(16+i*20+Math.random()*8)+"%";ring.style.top=(78+Math.random()*12)+"%";
        run(ring,[{opacity:0,transform:"translate(-50%,-50%) scale(.2)"},{opacity:.85,offset:.2},{opacity:0,transform:"translate(-50%,-50%) scale(3.4)"}],
          {duration:1900,delay:t+200+i*360,easing:"ease-out"});
      }
    }else{
      const flash=mk("kd-world-flash",scene);
      run(flash,[{opacity:0},{opacity:.8,offset:.2},{opacity:0}],{duration:1100,delay:t-150,easing:soft});
      run(cam,[{filter:filterPast},{filter:filterNow,offset:.4},{filter:"none"}],{duration:T.beat,delay:t,easing:soft});
      for(let i=0;i<24;i++){
        const m=mk("kd-world-mote",motes);
        m.style.left=(36+Math.random()*62)+"%";m.style.top=(60+Math.random()*36)+"%";
        run(m,[{opacity:0,transform:"translate(0,0) scale(.6)"},{opacity:1,offset:.25},{opacity:0,transform:`translate(${(Math.random()-.5)*60}px,${-(140+Math.random()*240)}px) scale(1.2)`}],
          {duration:1800+Math.random()*900,delay:t+150+Math.random()*700,easing:"ease-out"});
      }
    }
    slam(b.sense,"kd-world-sense",t,T.beat);
    const g=mk("kd-world-gloss",words);g.textContent=b.gloss;
    run(g,[{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none",offset:.3},{opacity:1,offset:.85},{opacity:0}],{duration:T.beat-300,delay:t+300});
    t+=T.beat;
  }

  // The poem writes itself in, column by column from the right; the auxiliary inside it glows.
  let key=null;
  if(cfg.poem){
    const cols=mk("kd-world-poem-cols",poemBox);
    cfg.poem.ku.forEach((ku,i)=>{
      const col=mk("kd-world-ku",cols);
      const at=ku.indexOf(cfg.poem.key);
      if(at>=0){
        col.append(ku.slice(0,at));
        key=mk("kd-world-key",col);key.textContent=cfg.poem.key;
        col.append(ku.slice(at+cfg.poem.key.length));
      }else col.textContent=ku;
      const [w,d]=plan.cols[i];
      run(col,[{clipPath:"inset(-20% -60% 100% -60%)",opacity:.35,filter:"blur(1.5px)"},{clipPath:"inset(-20% -60% -20% -60%)",opacity:1,filter:"blur(0px)"}],{duration:d,delay:tPoem+w,easing:"linear"});
    });
    // The signature is the last, lower column, written vertically like the poem.
    const sig=mk("kd-world-sig",cols);sig.textContent=cfg.poem.author+"　"+cfg.poem.ref;
    run(sig,[{clipPath:"inset(0 0 100% 0)",opacity:.35},{clipPath:"inset(0 0 0% 0)",opacity:1}],{duration:plan.sigDur,delay:tPoem+plan.sig,easing:"linear"});
    run(poemBox,[{opacity:1,transform:"none"},{opacity:1,offset:(T.poem-1200)/T.poem},{opacity:0,transform:"scale(1.04)"}],{duration:T.poem,delay:tPoem,easing:soft});
    // The auxiliary is in its own colour from the start; as the brush reaches it, it swells and
    // takes on a gold glow, and keeps the glow while the poem rests.
    if(key)run(key,[
      {transform:"scale(1)",textShadow:"0 0 14px #fffaf0, 0 0 4px #fffaf0",easing:"cubic-bezier(.2,.8,.3,1)"},
      {transform:"scale(1.45)",textShadow:"0 0 30px #ffb43c, 0 0 12px #ffd98a, 0 0 2px #fff",offset:.3,easing:soft},
      {transform:"scale(1.15)",textShadow:"0 0 22px #ffb43c, 0 0 8px #ffd98a, 0 0 2px #fff"}],{duration:1400,delay:tPoem+plan.key});
  }

  // Kaleido: as 散りける is written, a string of dew beads appears under the poem and breaks.
  const dew=(when,y,count)=>{
    for(let i=0;i<count;i++){
      const d=mk("kd-world-dew",motes);
      const x=8+84*i/(count-1), sag=Math.sin(Math.PI*i/(count-1))*4;
      d.style.left=x+"%";d.style.top=(y+sag)+"%";d.style.setProperty("--s",rand(1.2,2.4).toFixed(1)+"vmin");
      run(d,[{opacity:0,transform:"translate(-50%,-50%) scale(.3)"},{opacity:1,transform:"translate(-50%,-50%) scale(1)",offset:.08},
        {opacity:1,transform:"translate(-50%,-50%) scale(1)",offset:.4},
        {opacity:0,transform:`translate(calc(-50% + ${rand(-40,40).toFixed(0)}px),calc(-50% + ${(vh*rand(.25,.5)).toFixed(0)}px)) scale(.8)`,easing:"cubic-bezier(.5,0,.9,.6)"}],
        {duration:2600+rand(0,500),delay:when+i*45});
    }
  };
  if(style==="kaleido"&&cfg.poem)dew(tPoem+plan.key,62,19);

  // The word lifts out of the poem and darts through the layers, fast, then dives into the
  // depth of the picture. Set phrases built on it swirl behind like a revolving lantern, crossing
  // at different depths, and then the word bursts out toward the viewer.
  const start=key?.getBoundingClientRect();
  const P0=[start?start.left+start.width/2:vw*.6,start?start.top+start.height/2:vh*.3];
  const P=style==="kaleido"
    // A tightening spiral round the centre of the rings.
    ?[P0,...[0,1,2,3,4].map(j=>{const a=-.6+j*1.9, r=vmin*.44*(1-j/5.5);return [vw*.5+Math.cos(a)*r,vh*.46+Math.sin(a)*r]}),[vw*.5,vh*.46]]
    :style==="wind"
    // Blown back and forth across the field.
    ?[P0,[vw*.9,vh*.62],[vw*.1,vh*.46],[vw*.9,vh*.3],[vw*.3,vh*.5],[vw*.5,vh*.46]]
    :[P0,[vw*.14,vh*.56],[vw*.56,vh*.86],[vw*.9,vh*.52],[vw*.58,vh*.24],[vw*.5,vh*.46]];
  const path=trail(P,40), fly=T.fly;
  const fs=Math.round(vmin*.3);
  // Dusk falls while the word flies and the phrases swirl, so their light carries.
  const dusky=tBang-tDragon+200;
  run(dusk,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.85},{opacity:0}],{duration:dusky,delay:tDragon-150,easing:soft});
  run(near,[{filter:"brightness(1)"},{filter:"brightness(.6) saturate(.8)",offset:.12},{filter:"brightness(.6) saturate(.8)",offset:.85},{filter:"brightness(1)"}],{duration:dusky,delay:tDragon-150,easing:soft});
  const TAIL=10;
  for(let i=TAIL;i>=0;i--){
    const d=mk("kd-world-wyrm",dragonLayer);d.textContent=word;
    d.style.fontSize=fs+"px";
    if(i){d.classList.add("kd-world-wyrm-tail");d.style.filter=`blur(${(i*.6).toFixed(1)}px)`}
    const frames=path.map(([x,y,a],k)=>{const u=k/path.length;return {offset:u,
      transform:`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) rotate(${(a*57.3*.35).toFixed(1)}deg) scale(${(.6+.9*Math.sin(Math.PI*Math.min(u*1.15,1))-.035*i).toFixed(3)})`}});
    frames.push({offset:1,transform:`translate(${vw*.5}px,${vh*.46}px) translate(-50%,-50%) scale(.08)`});
    const o=i?(.75-.6*i/TAIL):1;
    run(d,[{opacity:0,offset:0},{opacity:o,offset:.05},{opacity:o,offset:.8},{opacity:0,offset:1}],{duration:fly,delay:tDragon+i*30});
    run(d,frames,{duration:fly,delay:tDragon+i*30,easing:"cubic-bezier(.3,0,.6,1)"});
  }
  if(key)run(key,[{opacity:1},{opacity:0}],{duration:250,delay:tDragon});

  if(variant==="seq"){
    for(const it of seq){
      const t0=tSwirl+it.at;
      const ph=mk("kd-world-phrase",words);
      ph.append(it.pre);mk("kd-world-phrase-key",ph).textContent=it.k;if(it.kana)ph.append("かな");
      const me=mk("kd-world-meaning",words);me.textContent=it.meaning;
      const land=hold=>[
        {opacity:0,transform:"scale(2.4)",filter:"blur(10px)",easing:"cubic-bezier(.2,.9,.25,1)"},
        {opacity:1,transform:"scale(.95)",filter:"blur(0px)",offset:Math.min(.2,380/hold),easing:"ease-out"},
        {opacity:1,transform:"scale(1)",filter:"blur(0px)",offset:Math.min(.3,600/hold),easing:"linear"},
        {opacity:1,transform:"scale(1.04)",filter:"blur(0px)",offset:.9,easing:"ease-in"},
        {opacity:0,transform:"scale(1.1)",filter:"blur(4px)"}];
      run(ph,land(it.dur),{duration:it.dur,delay:t0});
      run(me,land(it.dur-SEQ_LEAD),{duration:it.dur-SEQ_LEAD,delay:t0+SEQ_LEAD});
      const h=mk("kd-world-ring kd-world-phrase-ring",words);
      run(h,[{opacity:0,transform:"translate(-50%,-50%) scale(.2)"},{opacity:.9,offset:.25},{opacity:0,transform:"translate(-50%,-50%) scale(2.4)"}],
        {duration:900,delay:t0+40,easing:"cubic-bezier(.2,.7,.3,1)"});
      shake(t0+120,1.2);
    }
  }else if(cfg.chain){
    const N=13, step=(T.swirl-2600)/(N-1);
    for(let i=0;i<N;i++){
      const [pre,k,gl]=cfg.chain[i%cfg.chain.length];
      const c=mk("kd-world-chain",dragonLayer);
      c.classList.add("kd-world-chain-v");
      const line=mk("kd-world-chain-line",c);
      line.append(pre);mk("kd-world-chain-key",line).textContent=k;
      const g=mk("kd-world-chain-gloss",c);g.textContent=gl.replace(/^かな　/,"");
      if(gl.startsWith("かな"))line.append("かな");
      // Depth 0 is far (small, blurred, faint); 1 is near (large, sharp).
      // Every third phrase comes near and stays long enough to read (phrase and gloss at READ_MS);
      // the others pass far off, quickly, as the crowd behind.
      const nearby=i%3===0, depth=nearby?rand(.75,1):rand(0,.55);
      // All phrases are written vertically. Near phrases take turns in four columns across the
      // screen so two never sit on each other.
      const bandX=[.26,-.12,.1,-.28][(i/3|0)%4];
      const x0=nearby?50+bandX*100:rand(12,88), y0=nearby?rand(40,52):rand(26,70), dx=rand(-14,14), dy=rand(-10,10);
      c.style.left=x0+"%";c.style.top=y0+"%";
      // Where each phrase travels while it shows: a drift (depth), an arc round the centre
      // (kaleido) or across the field with the wind (wind). Coordinates are viewport units.
      let path;
      const band=bandX*vw;
      if(style==="kaleido"){
        // Far phrases ride big rings round the centre; near ones turn on a small arc in their band.
        const r=nearby?vmin*.08:Math.max(vw,vh)*rand(.32,.5), a0=rand(0,Math.PI*2), da=(i%2?1:-1)*(nearby?rand(.8,1.2):rand(.5,.9));
        const cx=nearby?band:0;
        c.style.left="50%";c.style.top="46%";
        path=[0,.25,.5,.75,1].map(u=>[cx+Math.cos(a0+da*u)*r,Math.sin(a0+da*u)*r]);
      }else if(style==="wind"){
        const y=nearby?rand(-4,4)*vh/100:rand(-30,26)*vh/100, x1=nearby?band+vw*.07:vw*.62, x2=nearby?band-vw*.07:-vw*.62;
        c.style.left="50%";c.style.top="46%";
        path=[0,.25,.5,.75,1].map(u=>[x1+(x2-x1)*u,y+Math.sin(u*Math.PI*2)*vh*.03]);
      }
      c.style.fontSize=Math.round(vmin*(style==="depth"?.075+.1*depth:.06+.07*depth))+"px";
      const blur=((1-depth)*3.2).toFixed(1)+"px", peak=(.45+.5*depth).toFixed(2);
      const s0=(.7+.2*depth).toFixed(2), s1=(1.05+.45*depth).toFixed(2);
      const readable=(pre+k+gl).replace(/[\s〜]/g,"").length*READ_MS;
      const dur=nearby?Math.round(readable/.67):rand(1400,1800), at=tSwirl+i*step+rand(-60,60);
      const p1=nearby?.15:.25, p2=nearby?.82:.7;
      if(path){
        run(c,[{opacity:0,filter:`blur(${blur}) blur(6px)`},{opacity:peak,offset:p1,filter:`blur(${blur})`},
          {opacity:peak,offset:p2,filter:`blur(${blur})`},{opacity:0,filter:`blur(${blur}) blur(4px)`}],{duration:dur,delay:at,easing:"linear"});
        run(c,path.map(([x,y],k)=>({offset:k/(path.length-1),
          transform:`translate(calc(-50% + ${x.toFixed(0)}px),calc(-50% + ${y.toFixed(0)}px)) scale(${(+s0+(s1-s0)*k/(path.length-1)).toFixed(3)})`})),
          {duration:dur,delay:at,easing:"linear"});
      }else run(c,[
        {opacity:0,transform:`translate(-50%,-50%) scale(${s0})`,filter:`blur(${blur}) blur(6px)`},
        {opacity:peak,offset:p1,filter:`blur(${blur})`},
        {opacity:peak,offset:p2,filter:`blur(${blur})`},
        {opacity:0,transform:`translate(calc(-50% + ${dx}vw),calc(-50% + ${dy}vh)) scale(${s1})`,filter:`blur(${blur}) blur(4px)`}
      ],{duration:dur,delay:at,easing:"cubic-bezier(.3,.1,.5,1)"});
    }
  }

  // The burst: gold light floods in, the word lands huge with a hard jolt, sparks fly out,
  // then its connection settles above it.
  const flash=mk("kd-world-flash kd-world-flash-gold",scene);
  run(flash,[{opacity:0},{opacity:.85,offset:.1},{opacity:0}],{duration:1100,delay:tBang-120,easing:soft});
  for(let i=0;i<30;i++){
    const m=mk(style==="kaleido"?"kd-world-dew kd-world-spark":"kd-world-mote kd-world-spark",motes);
    if(style==="kaleido")m.style.setProperty("--s",rand(1,2.2).toFixed(1)+"vmin");
    m.style.left="50%";m.style.top="50%";
    const ang=rand(0,Math.PI*2), dist=vmin*rand(.3,.75);
    run(m,[{opacity:0,transform:"translate(-50%,-50%) scale(1.2)"},{opacity:1,offset:.12},
      {opacity:0,transform:`translate(calc(-50% + ${(Math.cos(ang)*dist).toFixed(0)}px),calc(-50% + ${(Math.sin(ang)*dist).toFixed(0)}px)) scale(.5)`}],
      {duration:rand(900,1500),delay:tBang+rand(0,120),easing:"cubic-bezier(.15,.7,.3,1)"});
  }
  // The connection and the word are stamped down one character at a time in a single column:
  // 連 用 形 ＋ け り. The word's own characters land larger and harder.
  const stamp=mk("kd-world-stamp",words);
  const chars=[...[...conn].map(ch=>[ch,"conn"]),["＋","plus"],...[...word].map(ch=>[ch,"word"])];
  const STAMP_GAP=260;
  chars.forEach(([ch,kind],i)=>{
    const sp=mk("kd-world-stamp-ch kd-world-stamp-"+kind,stamp);sp.textContent=ch;
    const at=tBang+i*STAMP_GAP+(kind==="word"?180:0), hold=end-at;
    run(sp,[
      {opacity:0,transform:"scale(2.8)",filter:"blur(8px)",easing:"cubic-bezier(.2,.9,.25,1)"},
      {opacity:1,transform:"scale(.92)",filter:"blur(0px)",offset:Math.min(.12,160/hold),easing:"ease-out"},
      {opacity:1,transform:"scale(1)",filter:"blur(0px)",offset:Math.min(.2,320/hold),easing:"linear"},
      {opacity:1,transform:"scale(1.03)",filter:"blur(0px)",offset:.86,easing:"ease-in"},
      {opacity:0,transform:"scale(1.08)",filter:"blur(4px)"}
    ],{duration:hold,delay:at});
    shake(at+40,kind==="word"?1.8:.7);
  });

  let finish, closer=null;
  const done=new Promise(r=>finish=r);
  const close=delay=>{
    closer?.cancel();
    closer=scene.animate([{clipPath:"inset(0px 0px 0px 0px round 0px)",opacity:1},{clipPath:from,opacity:1,offset:.85},{clipPath:from,opacity:0}],
      {duration:T.close,delay,easing:"cubic-bezier(.6,0,.3,1)",fill:"both"});
    const mine=closer;
    mine.finished.then(()=>{if(closer===mine)finish()},()=>{});
  };
  // Tap to skip: drop the remaining beats and close now.
  let skipped=false;
  scene.addEventListener("pointerdown",event=>{
    event.preventDefault();
    if(skipped)return;
    skipped=true;
    anims.forEach(a=>{if(a.effect?.target!==scene&&a.effect?.target!==cam&&!cam.contains(a.effect?.target))a.cancel()});
    words.replaceChildren();poemBox.replaceChildren();dragonLayer.replaceChildren();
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
  const ease={easing:"cubic-bezier(.45,0,.55,1)"};
  const a=veil.animate([{opacity:0,...ease},{opacity:strength,offset:.35,...ease},{opacity:0}],{duration});
  a.finished.then(()=>veil.remove(),()=>veil.remove());
  const halo=`0 0 ${Math.round(14+22*strength)}px ${Math.round(3+5*strength)}px rgb(255 210 120 / ${(.35+.4*strength).toFixed(2)})`;
  const none="0 0 0 0 rgb(255 210 120 / 0)";
  const h=host.animate([{boxShadow:none,...ease},{boxShadow:halo,offset:.35,...ease},{boxShadow:none}],{duration});
  return [a,h];
}

export function createHiddenFx(){
  let host=null, layer=null, effect=null, raf=0, press=null, running=null, fired=false, glow=[];
  const enabled=new URLSearchParams(location.search).get("hiddenFx")!=="0";

  function stopLoop(){if(raf)cancelAnimationFrame(raf);raf=0}
  // --kd-charge drives everything that grows; --kd-flick is a slow, uneven breath on top of it.
  function setCharge(level,now=performance.now()){
    if(!host)return;
    const s=now/1000, flick=level?(.5+.3*Math.sin(s*2.1)+.12*Math.sin(s*3.4+1.3)):0;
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
    const still=reducedMotion(), soft="cubic-bezier(.45,0,.55,1)";
    g.animate(still?[{opacity:0,easing:soft},{opacity:.9,offset:.3,easing:soft},{opacity:0}]
      :[{opacity:0,transform:"translate(-50%,-50%) scale(.7)",easing:soft},{opacity:.9,offset:.3,easing:soft},{opacity:0,transform:"translate(-50%,-50%) scale(1.3)"}],
      {duration:TAP_GLOW_MS}).finished.then(()=>g.remove(),()=>g.remove());
    glow.forEach(a=>a.cancel());
    glow=aura(host,layer,.5,TAP_GLOW_MS+250);
  }

  // Holding: the card slowly fills with light, like a luminous paint charging. A few large, soft
  // pools drift over the face on slow clocks of their own; nothing flickers.
  function chargeLayer(x,y){
    const doc=layer.ownerDocument, box=node(doc,"kd-fx-charge");
    box.append(node(doc,"kd-fx-fill"));
    for(let i=0;i<4;i++){
      const f=node(doc,"kd-fx-pool");
      f.style.left=rand(15,85)+"%";f.style.top=rand(15,85)+"%";
      f.style.setProperty("--s",rand(55,90).toFixed(0));
      f.style.setProperty("--dx",rand(-14,14).toFixed(1)+"cqw");
      f.style.setProperty("--dy",rand(-12,12).toFixed(1)+"cqh");
      f.style.setProperty("--d",rand(2.6,4.2).toFixed(2)+"s");
      f.style.animationDelay=(-rand(0,3)).toFixed(2)+"s";
      box.append(f);
    }
    const core=node(doc,"kd-fx-core");
    core.style.left=x+"px";core.style.top=y+"px";
    box.append(core);
    layer.append(box);
  }

  // x, y are pixel offsets inside the card face.
  function down(x,y){
    // Only cards that hold something take on light at all.
    if(!host||!effect)return;
    tapGlow(x,y);
    if(fired||running||reducedMotion())return;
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
    // If frames stall, the light still fills on time.
    const mine=press;
    setTimeout(()=>{if(press===mine&&!fired)fire()},CHARGE_MS+40);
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

  // The gathered light breaks out: a soft bloom over the whole card, a wide halo and a spray of
  // slow sparks from the finger.
  function burstOut(x,y){
    const doc=layer.ownerDocument, anims=[], parts=[];
    const ring=node(doc,"kd-fx-burst");
    ring.style.left=x+"px";ring.style.top=y+"px";
    layer.append(ring);parts.push(ring);
    anims.push(ring.animate([{opacity:.85,transform:"translate(-50%,-50%) scale(.4)"},{opacity:0,transform:"translate(-50%,-50%) scale(3.4)"}],
      {duration:1000,easing:"cubic-bezier(.2,.6,.3,1)"}));
    anims.push(...aura(host,layer,1,1300));
    const reach=Math.hypot(host.clientWidth,host.clientHeight);
    for(let i=0;i<22;i++){
      const s=node(doc,"kd-fx-spark");
      s.style.left=x+"px";s.style.top=y+"px";
      layer.append(s);parts.push(s);
      const a=rand(0,Math.PI*2), d=reach*rand(.2,.6);
      anims.push(s.animate([
        {opacity:0,transform:`translate(-50%,-50%) rotate(${a}rad) translateX(0)`},
        {opacity:1,offset:.15},
        {opacity:0,transform:`translate(-50%,-50%) rotate(${a}rad) translateX(${d}px)`}
      ],{duration:rand(800,1300),delay:rand(0,160),easing:"cubic-bezier(.2,.65,.35,1)",fill:"both"}));
    }
    Promise.all(anims.map(a=>a.finished)).catch(()=>{}).then(()=>parts.forEach(p=>p.remove()));
  }

  // Full: the card goes on filling until it is white, slowly, then the light breaks out.
  let whiteTimer=0, whiteNode=null;
  function fire(){
    stopLoop();
    const {x,y}=press||{x:host.clientWidth/2,y:host.clientHeight/2};
    press=null;
    fired=true;
    host.classList.add("kd-fx-fired");
    const w=whiteNode=node(layer.ownerDocument,"kd-fx-white");
    w.style.setProperty("--x",x+"px");w.style.setProperty("--y",y+"px");
    layer.append(w);
    w.animate([{opacity:0},{opacity:1}],{duration:WHITE_MS,easing:"cubic-bezier(.4,0,.7,.5)",fill:"forwards"});
    host.animate([{boxShadow:"0 0 30px 8px rgb(255 214 140 / .7)"},{boxShadow:"0 0 70px 26px rgb(255 252 240 / .95)"}],{duration:WHITE_MS,easing:"ease-in",fill:"none"});
    const breathe=now=>{setCharge(1,now);if(whiteTimer)raf=requestAnimationFrame(breathe)};
    raf=requestAnimationFrame(breathe);
    whiteTimer=setTimeout(()=>{whiteTimer=0;stopLoop();release(x,y)},WHITE_MS);
  }
  function clearWhite(){
    if(whiteTimer){clearTimeout(whiteTimer);whiteTimer=0}
    whiteNode?.remove();whiteNode=null;
  }
  function release(x,y){
    if(!host)return;
    const w=whiteNode;whiteNode=null;
    w?.animate([{opacity:1},{opacity:0}],{duration:900,easing:"cubic-bezier(.3,0,.4,1)",fill:"forwards"}).finished.then(()=>w.remove(),()=>w.remove());
    burstOut(x,y);
    clearSpot();
    setCharge(0);
    const play=EFFECTS[effect];
    running=play?play(host,cardId):null;
    // Once it has played, the card can be charged and played again, as often as wanted.
    const mine=running;
    const again=()=>{if(running!==mine)return;mine?.cleanup();running=null;fired=false;host?.classList.remove("kd-fx-fired")};
    if(mine)mine.done.then(again);else setTimeout(again,1300);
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
    clearWhite();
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
