/* stage.js が取り出した数値から、1コマを Canvas に描く。字は WebGL で、画面と同じ4×4行列の奥行きをつけて描く。 */
(root=>{
"use strict";
const LEVELS=[0,1,2.5,6,12,20];// ぼかしの強さ（CSS の px）。間の強さは隣り合う2枚を混ぜる。
const perspective=d=>{const m=new DOMMatrix();m.m34=-1/d;return m;};
const LENS=perspective(1100).multiply(perspective(1200));
const matrix=text=>text==="none"?new DOMMatrix():new DOMMatrix(text);
// CSS のグラデーションは透明度を掛けた色で混ぜる。Canvas は掛けずに混ぜるので、間を細かく区切って CSS に合わせる。
const rgba=text=>text==="#fff"?[255,255,255,1]:(text.match(/[\d.]+/g)||[]).map(Number);
function fillStops(gradient,stops){
 for(let i=0;i<stops.length-1;i++){
  const [o,from]=stops[i],[o2,to]=stops[i+1],a=rgba(from),b=rgba(to);
  for(let k=0;k<=8;k++){const t=k/8,alpha=a[3]+(b[3]-a[3])*t,c=[0,1,2].map(j=>alpha?(a[j]*a[3]*(1-t)+b[j]*b[3]*t)/alpha:b[j]);gradient.addColorStop(o+(o2-o)*t,`rgba(${c.map(v=>v.toFixed(1)).join(",")},${alpha.toFixed(4)})`);}
 }
 return gradient;
}
const color=text=>{const v=(text.match(/[\d.]+/g)||[0,0,0]).map(Number);return [v[0]/255,v[1]/255,v[2]/255,v[3]??1];};
function shadowOf(text){
 const m=/^(rgba?\([^)]+\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/.exec(text);
 return m?{color:color(m[1]),x:+m[2],y:+m[3],sigma:m[4]/2}:null;
}
function boxBlur(src,w,h,r){
 const out=new Float32Array(src.length),size=r*2+1;
 for(let y=0;y<h;y++){let sum=0;for(let x=-r;x<w;x++){if(x+r<w)sum+=src[y*w+x+r];if(x-r-1>=0)sum-=src[y*w+x-r-1];if(x>=0)out[y*w+x]=sum/size;}}
 const last=new Float32Array(src.length);
 for(let x=0;x<w;x++){let sum=0;for(let y=-r;y<h;y++){if(y+r<h)sum+=out[(y+r)*w+x];if(y-r-1>=0)sum-=out[(y-r-1)*w+x];if(y>=0)last[y*w+x]=sum/size;}}
 return last;
}
function create({doc,width,height,scale}){
 const W=Math.round(width*scale),H=Math.round(height*scale);
 const make=(w,h)=>{const c=doc.createElement("canvas");c.width=w;c.height=h;return c;};
 const canvas=make(W,H),ctx=canvas.getContext("2d",{alpha:false}),layer=make(W,H);
 const gl=layer.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw new Error("WebGL is unavailable");
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,"attribute vec2 a;uniform mat4 m;uniform vec4 r;varying vec2 uv;void main(){uv=a;gl_Position=m*vec4(mix(r.xy,r.zw,a),0.,1.);}"));
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,"precision mediump float;varying vec2 uv;uniform sampler2D t;uniform vec4 c;uniform float own;void main(){vec4 p=texture2D(t,uv);gl_FragColor=own>.5?p*c.a:vec4(c.rgb,1.)*p.a*c.a;}"));
 gl.linkProgram(program);gl.useProgram(program);
 const at=name=>gl.getUniformLocation(program,name),U={m:at("m"),r:at("r"),c:at("c"),own:at("own")};
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(program,"a");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.viewport(0,0,W,H);
 const toClip=new DOMMatrix([2/width,0,0,0,0,-2/height,0,0,0,0,0,0,0,0,0,1]);
 function texture(source){
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  return t;
 }
 const cache=new Map();
 function letter(text,font,level){
  const key=[text,font.family,font.weight,font.size,level].join("|");
  if(cache.has(key))return cache.get(key);
  const sigma=LEVELS[level],half=font.size*1.05+sigma*3;
  const density=sigma?Math.min(scale*1.25,4/sigma):scale*1.25,side=Math.ceil(half*2*density),c=make(side,side),x=c.getContext("2d",{willReadFrequently:!!sigma});
  x.scale(density,density);x.font=`${font.weight} ${font.size}px ${font.family}`;x.textAlign="center";x.textBaseline="alphabetic";
  const m=x.measureText(text);x.fillText(text,half,half+(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2);
  if(sigma){
   const image=x.getImageData(0,0,side,side);let alpha=new Float32Array(side*side);
   for(let i=0;i<alpha.length;i++)alpha[i]=image.data[i*4+3];
   // 3回の箱ぼかしで、ガウスぼかしに近づける。
   const r=Math.max(1,Math.round((Math.sqrt(4*(sigma*density)**2+1)-1)/2));
   for(let i=0;i<3;i++)alpha=boxBlur(alpha,side,side,r);
   for(let i=0;i<alpha.length;i++)image.data[i*4+3]=alpha[i];
   x.putImageData(image,0,0);
  }
  const made={texture:texture(c),half};cache.set(key,made);return made;
 }
 function quad(m,item,rgba,own=false,dx=0,dy=0){
  gl.bindTexture(gl.TEXTURE_2D,item.texture);
  gl.uniformMatrix4fv(U.m,false,toClip.multiply(m).toFloat32Array());
  gl.uniform4f(U.r,dx-item.half,dy-item.half,dx+item.half,dy+item.half);
  gl.uniform4f(U.c,...rgba);gl.uniform1f(U.own,own?1:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 }
 function blurred(m,text,font,sigma,rgba,dx=0,dy=0){
  let hi=LEVELS.findIndex(v=>v>=sigma-.05);if(hi<0)hi=LEVELS.length-1;
  const lo=Math.max(0,hi-1),t=hi===lo||hi===0?1:Math.min(1,(sigma-LEVELS[lo])/(LEVELS[hi]-LEVELS[lo]));
  if(t<.98)quad(m,letter(text,font,lo),[...rgba.slice(0,3),rgba[3]*(1-t)],false,dx,dy);
  quad(m,letter(text,font,hi),[...rgba.slice(0,3),rgba[3]*t],false,dx,dy);
 }
 // 裏を向いた字は、画面と同じく描かない。
 const project=(m,x,y)=>{const p=m.transformPoint(new DOMPoint(x,y));return [p.x/p.w,p.y/p.w,p.w];};
 const facing=m=>{const [ax,ay]=project(m,0,0),[bx,by]=project(m,1,0),[cx,cy]=project(m,0,1);return (bx-ax)*(cy-ay)-(by-ay)*(cx-ax)>0;};
 function write(el,base){
  const bright=Number(/brightness\(([\d.]+)\)/.exec(el.filter)?.[1]??1),sigma=Number(/blur\(([\d.]+)px\)/.exec(el.filter)?.[1]??0);
  const ink=color(el.color),shadow=shadowOf(el.shadow);
  if(shadow&&shadow.color[3]>.01)blurred(base,el.text,el.font,Math.hypot(shadow.sigma,sigma),[...shadow.color.slice(0,3),shadow.color[3]*el.opacity],shadow.x,shadow.y);
  blurred(base,el.text,el.font,sigma,[...ink.slice(0,3).map(v=>Math.min(1,v*bright)),ink[3]*el.opacity]);
 }
 const sprite=(half,paint)=>{const d=scale*2,c=make(Math.ceil(half*2*d),Math.ceil(half*2*d)),x=c.getContext("2d");x.scale(d,d);x.translate(half,half);paint(x);return {texture:texture(c),half};};
 // 画面の火花は「スクリーン」で重なり、白い背景の上ではかすかに見える。その見え方に合わせて薄くする。
 const SPARK=.22;
 const spark=sprite(30,x=>{
  const g=x.createRadialGradient(0,0,2,0,0,26);g.addColorStop(0,"rgba(255,246,214,.9)");g.addColorStop(.3,"rgba(255,236,166,.5)");g.addColorStop(1,"rgba(255,236,166,0)");
  x.fillStyle=g;x.fillRect(-30,-30,60,60);x.fillStyle="rgba(255,255,255,.92)";x.fillRect(-9,-.5,18,1);x.fillRect(-.5,-9,1,18);x.fillStyle="#fffdf4";x.beginPath();x.arc(0,0,3,0,7);x.fill();});
 const ring=sprite(150,x=>{const g=x.createRadialGradient(0,0,60,0,0,140);g.addColorStop(0,"rgba(255,229,151,.62)");g.addColorStop(.16,"rgba(255,229,151,.55)");g.addColorStop(.5,"rgba(255,229,151,.17)");g.addColorStop(.8,"rgba(255,229,151,0)");x.fillStyle=g;x.beginPath();x.arc(0,0,148,0,7);x.fill();x.save();x.globalCompositeOperation="destination-out";x.beginPath();x.arc(0,0,64,0,7);x.fill();x.restore();const h=x.createRadialGradient(0,0,20,0,0,61);h.addColorStop(0,"rgba(255,255,255,0)");h.addColorStop(.5,"rgba(255,255,255,.12)");h.addColorStop(1,"rgba(255,255,255,.55)");x.fillStyle=h;x.beginPath();x.arc(0,0,61,0,7);x.fill();x.strokeStyle="rgba(255,244,209,.96)";x.lineWidth=5;x.beginPath();x.arc(0,0,63.5,0,7);x.stroke();});
 // 白い部屋の放射状の筋は、最初に1枚だけ作る。
 const rays=(()=>{
  const size=Math.ceil(1.3*Math.max(width,height)*.42*scale),c=make(size,size),x=c.getContext("2d"),r=size/2;
  if(x.createConicGradient){
   const g=x.createConicGradient(-Math.PI/2,r,r),turns=360/8.8;
   for(let i=0;i<turns;i++)for(const [deg,v] of [[0,0],[7,0],[7.5,.075],[8.8,0]])g.addColorStop(Math.min(1,(i*8.8+deg)/360),`rgba(185,174,154,${v})`);
   x.fillStyle=g;x.fillRect(0,0,size,size);x.globalCompositeOperation="destination-in";
   const mask=x.createRadialGradient(r,r,0,r,r,r*Math.SQRT2);mask.addColorStop(0,"#000");mask.addColorStop(.15,"#000");mask.addColorStop(.34,"rgba(0,0,0,.76)");mask.addColorStop(.68,"transparent");
   x.fillStyle=mask;x.fillRect(0,0,size,size);
  }
  return c;
 })();
 const radial=(x,y,rx,ry,stops)=>{ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.fillStyle=fillStops(ctx.createRadialGradient(0,0,0,0,0,1),stops);ctx.fillRect(-50,-50,100,100);ctx.restore();};
 const place=(m)=>ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
 function draw(frame,{credit=""}={}){
  const cx=width/2,cy=height/2,stage=matrix(frame.stage);
  ctx.setTransform(scale,0,0,scale,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
  const paper=ctx.createLinearGradient(0,0,width*.34,height);paper.addColorStop(0,"#f5f0e8");paper.addColorStop(1,"#ebe2d4");ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  radial(cx,height*.12,width*.6,height*.34,[[0,"rgba(255,255,255,.9)"],[1,"rgba(255,255,255,0)"]]);
  const space=()=>{ctx.translate(cx,cy);place(stage);};
  if(frame.white.opacity>0){
   ctx.save();space();place(matrix(frame.white.transform));ctx.globalAlpha=frame.white.opacity;
   if(frame.white.flat){ctx.fillStyle="#fff";ctx.fillRect(-width,-height,width*2,height*2);}
   else radial(0,-height*.04,width*.5*Math.SQRT2,height*.54*Math.SQRT2,[[0,"#fff"],[.34,"rgba(255,255,255,.99)"],[.68,"rgba(250,249,246,.98)"],[1,"rgba(238,234,226,.96)"]]);
   const side=rays.width/scale;ctx.globalAlpha=frame.white.opacity*.62;ctx.drawImage(rays,-side/2,-side/2,side,side);
   if(frame.rush.opacity>0)for(const line of frame.rush.lines){
    const m=matrix(line.transform),h=height*.32;ctx.save();ctx.translate(-cx+width*line.left/100+.75,-cy-height*.38+h/2);place(m);ctx.globalAlpha=frame.white.opacity*frame.rush.opacity*line.opacity;
    const g=ctx.createLinearGradient(0,-h/2,0,h/2);for(const [o,v] of [[0,0],[.18,.08],[.56,.34],[1,0]])g.addColorStop(o,`rgba(156,143,122,${v})`);ctx.fillStyle=g;ctx.fillRect(-.75,-h/2,1.5,h);ctx.restore();
   }
   if(frame.portal.opacity>0){const m=matrix(frame.portal.transform),p=Math.min(width*.72,560)/2;ctx.globalAlpha=frame.white.opacity*frame.portal.opacity;
    ctx.save();ctx.scale(m.a,m.d);ctx.beginPath();ctx.arc(0,0,p*1.02,0,7);ctx.clip();radial(0,0,p*Math.SQRT2,p*Math.SQRT2,[[0,"rgba(255,255,255,.98)"],[.12,"rgba(255,255,255,.98)"],[.32,"rgba(255,248,228,.72)"],[.54,"rgba(215,199,165,.15)"],[.72,"rgba(215,199,165,0)"]]);ctx.restore();}
   ctx.globalAlpha=frame.white.opacity;const r=Math.min(width*.88,720)/2;
   ctx.save();ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.clip();radial(0,0,r*Math.SQRT2,r*Math.SQRT2,[[0,"#fff"],[.08,"#fff"],[.22,"rgba(255,255,255,.88)"],[.48,"rgba(230,223,210,.16)"],[.72,"rgba(230,223,210,0)"]]);ctx.restore();
   ctx.restore();
  }
  if(frame.glow.opacity>0){const m=matrix(frame.glow.transform),r=frame.core.width*.275*m.a;ctx.save();space();ctx.globalAlpha=frame.glow.opacity;ctx.translate(0,frame.core.height*.04);ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.clip();radial(0,0,r*Math.SQRT2,r*Math.SQRT2,[[0,"rgba(230,201,135,.24)"],[.68,"rgba(230,201,135,0)"]]);ctx.restore();}
  if(frame.label.opacity>0){ctx.save();space();ctx.globalAlpha=frame.label.opacity;ctx.fillStyle="rgba(29,26,23,.58)";ctx.font="11px sans-serif";ctx.textAlign="center";if("letterSpacing" in ctx)ctx.letterSpacing="2.4px";ctx.fillText(frame.label.text,0,frame.core.height*(.22-.5)+12);ctx.restore();}
  if(credit&&frame.label.opacity>0){ctx.save();ctx.globalAlpha=frame.label.opacity;ctx.fillStyle="rgba(29,26,23,.55)";ctx.font='500 13px "Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif';ctx.textAlign="center";ctx.fillText(credit,cx,height-46);ctx.restore();}
  if(frame.board.opacity>0){const k=project(LENS.multiply(matrix(frame.board.transform)),1,0)[0],w=Math.min(frame.core.width*.86,720)*k;ctx.save();space();ctx.globalAlpha=frame.board.opacity;const g=ctx.createLinearGradient(-w/2,0,w/2,0);for(const [o,v] of [[0,0],[.5,.25],[1,0]])g.addColorStop(o,`rgba(70,53,32,${v})`);ctx.fillStyle=g;ctx.fillRect(-w/2,frame.core.height*.22*k-k,w,k);ctx.restore();}
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  const world=stage.multiply(LENS),items=[];
  for(const g of frame.glyphs)if(g.opacity>.002){const local=matrix(g.transform),m=world.multiply(local);items.push({z:local.m43,run:()=>{if(facing(m))write(g,m);}});}
  for(const s of frame.sparks)if(s.opacity>.002){const local=matrix(s.transform);items.push({z:local.m43,run:()=>quad(world.multiply(local),spark,[1,1,1,s.opacity*SPARK],true)});}
  items.sort((p,q)=>p.z-q.z).forEach(item=>item.run());
  if(frame.board.opacity>0){
   const plane=world.multiply(matrix(frame.board.transform));
   for(const w of frame.waves)if(w.opacity>.002)quad(plane.translate(w.x,w.y).multiply(matrix(w.transform)).scale(w.size/132),ring,[1,1,1,w.opacity],true);
   for(const s of frame.stamps)if(s.opacity>.002)write(s,plane.translate(s.x,s.y).multiply(matrix(s.transform)));
  }
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(layer,0,0);
  if(frame.flash.opacity>0){ctx.setTransform(scale,0,0,scale,0,0);ctx.globalCompositeOperation="screen";ctx.globalAlpha=Math.min(1,frame.flash.opacity);
   radial(cx,cy,width*.6*Math.SQRT2,height*.6*Math.SQRT2,[[0,"#fff"],[.18,"#fff"],[.3,"rgba(255,250,228,.98)"],[.48,"rgba(255,244,192,.72)"],[.72,"rgba(255,244,192,0)"]]);}
  return canvas;
 }
 return {canvas,draw,width:W,height:H};
}
root.KanaVideoRender={create,LENS};
})(window);
