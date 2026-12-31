// 3つの動きのコマ落ちを測る。node tools/vintage-kana-switch-prototype/measure.mjs [CPU を遅くする倍率] [mobile|desktop] [回数]
import {chromium} from 'playwright';
import {start} from './serve.mjs';
const rate=Number(process.argv[2]||1),view=process.argv[3]||'mobile',rounds=Number(process.argv[4]||5);
const {server,base}=await start(0,{bar:false});
const browser=await chromium.launch({channel:'msedge',ignoreDefaultArgs:['--enable-unsafe-swiftshader','--disable-back-forward-cache'],args:['--enable-gpu','--ignore-gpu-blocklist']});
const ctx=await browser.newContext(view==='mobile'?{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}});
const page=await ctx.newPage();
await page.addInitScript(()=>{localStorage.setItem('vintageKanaInstallNoticeDismissed','true');
 addEventListener('pagereveal',e=>{const vt=e.viewTransition;if(!vt)return;vt.ready.then(()=>performance.mark('vk-start'));vt.finished.then(()=>{performance.mark('vk-end');window.__done=true;});});});
await page.goto(base);
const gpu=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl');const x=g?.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'none'});
const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate});
const ready=()=>page.waitForFunction(()=>(document.getElementById('vkmStartup')||document.getElementById('vkmBoot'))?.hidden,null,{timeout:20000});
await ready();
const res={};
// fade は比べるための物差し（標準のふわっと入れ替わる動き）。
// 1回目は書体や絵の読み込みが混ざるので捨てる。順番を回して、偏りを避ける。
for(let r=0;r<=rounds;r++)for(const motion of ['slide','cube','flip','fade'].map((_,i,a)=>a[(i+r)%4])){
 await page.evaluate(m=>sessionStorage.setItem('vk-proto:motion',m),motion);
 for(const dir of ['go','back']){
  await browser.startTracing(page,{categories:['blink.user_timing','devtools.timeline','disabled-by-default-devtools.timeline.frame']});
  const t0=Date.now();await page.click(dir==='go'?'.detail-link':'.modeLink');
  await page.waitForURL(u=>/detail/.test(u.href)===(dir==='go'));await page.waitForFunction(()=>window.__done);
  const ev=JSON.parse((await browser.stopTracing()).toString()).traceEvents;await ready();
  if(!r)continue;
  const s=ev.filter(e=>e.name==='vk-start').at(-1)?.ts,e_=ev.filter(e=>e.name==='vk-end').at(-1)?.ts;
  const inside=ev.filter(e=>e.ts>=s&&e.ts<=e_);
  const draws=inside.filter(e=>e.name==='DrawFrame').map(e=>e.ts).sort((a,b)=>a-b);
  const gaps=draws.slice(1).map((t,i)=>(t-draws[i])/1000);
  const nav=ev.filter(e=>e.name==='EventDispatch'&&e.args?.data?.type==='click').at(-1)?.ts;
  (res[motion]??=[]).push({ms:(e_-s)/1000,frames:draws.length,late:gaps.filter(g=>g>25).length,worst:Math.max(...gaps),wait:nav?(s-nav)/1000:NaN});
 }}
// この環境で出せるコマ数の上限の目安: 小さな四角ひとつを 600ms 動かす。
for(let r=0;r<4;r++){
 await browser.startTracing(page,{categories:['blink.user_timing','devtools.timeline','disabled-by-default-devtools.timeline.frame']});
 await page.evaluate(async()=>{const d=document.createElement('div');d.style.cssText='position:fixed;left:0;top:0;width:40px;height:40px;background:#888;will-change:transform;z-index:9999';document.body.append(d);const a=d.animate({transform:['none','translateX(200px)']},600);await a.ready;performance.mark('box-start');await a.finished;performance.mark('box-end');d.remove();});
 const ev=JSON.parse((await browser.stopTracing()).toString()).traceEvents;const s=ev.find(e=>e.name==='box-start').ts,e_=ev.find(e=>e.name==='box-end').ts;
 const d=ev.filter(e=>e.name==='DrawFrame'&&e.ts>=s&&e.ts<=e_).map(e=>e.ts).sort((a,b)=>a-b),g=d.slice(1).map((t,i)=>(t-d[i])/1000);
 (res['小さな四角だけ']??=[]).push({ms:(e_-s)/1000,frames:d.length,late:g.filter(x=>x>25).length,worst:Math.max(...g),wait:NaN});
}
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
console.log(JSON.stringify({rate,view,gpu}));
for(const [m,a] of Object.entries(res))console.log(m,JSON.stringify({回数:a.length,長さms:Math.round(med(a.map(x=>x.ms))),毎秒コマ:+(med(a.map(x=>x.frames/x.ms*1000))).toFixed(1),遅れコマ計:a.reduce((s,x)=>s+x.late,0),全コマ:a.reduce((s,x)=>s+x.frames,0),最長の間ms中央:+med(a.map(x=>x.worst)).toFixed(1),最長の間ms最大:+Math.max(...a.map(x=>x.worst)).toFixed(1),押して動くまでms:Math.round(med(a.map(x=>x.wait)))}));
await browser.close();server.close();
