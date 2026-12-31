// 見本の動きを確かめる: 向き、文字と設定の引き継ぎ、動きを減らす設定、非対応ブラウザ。
// node tools/vintage-kana-switch-prototype/check.mjs [--webkit] [--still 動きなしで引き継ぎだけ] [--shots <folder>]
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {start} from './serve.mjs';
const shots=process.argv.includes('--shots')?process.argv[process.argv.indexOf('--shots')+1]:null;
const engine=process.argv.includes('--webkit')?webkit:chromium;
const {server,base}=await start(0,{bar:!shots});
const browser=await engine.launch(engine===chromium?{ignoreDefaultArgs:['--disable-back-forward-cache']}:{});
const errors=[];
async function open(opts={},init){
 const ctx=await browser.newContext({...(process.argv.includes('--still')?{reducedMotion:'reduce'}:{}),viewport:{width:390,height:844},deviceScaleFactor:shots?2:1,...opts});
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('vintageKanaInstallNoticeDismissed','true');window.__seen=[];
  addEventListener('pagereveal',e=>{if(e.viewTransition)setTimeout(()=>window.__seen.push([document.documentElement.dataset.vkMotion,document.documentElement.dataset.vkDir].join(':')))});});
 if(init)await page.addInitScript(init);
 return page;
}
const ready=page=>page.waitForFunction(()=>(document.getElementById('vkmStartup')||document.getElementById('vkmBoot'))?.hidden,null,{timeout:15000});
const settle=page=>page.evaluate(()=>window.__vkVT?.finished);
const out=[];
try{
 await Promise.all(['slide','cube','flip'].map(async motion=>{
  const page=await open();
  await page.goto(base+'?motion='+motion);await ready(page);
  await page.fill('#input','はるのかぜ');
  const vt=!process.argv.includes('--still')&&await page.evaluate(()=>'onpagereveal' in window&&CSS.supports('view-transition-name','root'));
  await page.click('.detail-link');await page.waitForURL(/detail/);await ready(page);await settle(page);
  assert.equal(await page.inputValue('#sourceText'),'はるのかぜ');
  if(vt)assert.deepEqual(await page.evaluate(()=>window.__seen),[motion+':go']);
  if(shots)await page.screenshot({path:`${shots}/detail.png`});
  await page.click('[data-compose-mode=manual]');await page.click('[data-writing=vertical]');
  await page.fill('#sourceText','なつのそら');
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(selected).sort()));
  await page.goBack();await page.waitForURL(u=>!/detail/.test(u.href));await ready(page);await settle(page);
  assert.equal(await page.inputValue('#input'),'なつのそら');
  if(vt)assert.equal((await page.evaluate(()=>window.__seen)).at(-1),motion+':back');
  if(shots)await page.screenshot({path:`${shots}/simple.png`});
  await page.click('.detail-link');await page.waitForURL(/detail/);await ready(page);await settle(page);
  assert.equal(await page.inputValue('#sourceText'),'なつのそら');
  assert.equal(await page.evaluate(()=>composeMode+verticalWriting),'manualtrue');
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(selected).sort())),before);
  await page.click('.modeLink');await page.waitForURL(u=>!/detail/.test(u.href));await ready(page);await settle(page);
  if(vt)assert.equal((await page.evaluate(()=>window.__seen)).at(-1),motion+':back');
  // 「平仮名にする」側の設定と文字
  await page.check('input[value=reverse]',{force:true});await page.fill('#input','𛀂𛀆');
  await page.click('.detail-link');await page.waitForURL(/detail/);await ready(page);
  assert.equal(await page.inputValue('#sourceText'),'なつのそら');
  await page.click('.modeLink');await page.waitForURL(u=>!/detail/.test(u.href));await ready(page);
  assert.equal(await page.inputValue('#input'),'𛀂𛀆');assert.ok(await page.isChecked('input[value=reverse]'));
  out.push(`PASS ${motion} (ページをまたぐ動き: ${vt?'あり':'非対応'})`);
  await page.context().close();
 }));
 {const page=await open({reducedMotion:'reduce'});await page.goto(base);await ready(page);await page.click('.detail-link');await page.waitForURL(/detail/);await ready(page);
  assert.deepEqual(await page.evaluate(()=>window.__seen),[]);out.push('PASS 動きを減らす設定では動かない');}
 if(shots)for(const motion of ['slide','cube','flip'])for(const dir of ['go','back']){
  const page=await open();await page.goto(base+(dir==='go'?'?motion=':'detail.html?motion=')+motion);await ready(page);
  await page.evaluate(()=>sessionStorage.setItem('vk-proto:slow','8'));
  await page.click(dir==='go'?'.detail-link':'.modeLink');await page.waitForFunction(()=>window.__vkVT);
  await page.evaluate(async()=>{await window.__vkVT.ready;for(const a of document.getAnimations()){a.pause();a.currentTime=a.effect.getComputedTiming().duration*.42;}});
  await page.screenshot({path:`${shots}/${motion}-${dir}.png`,animations:'allow'});await page.context().close();
 }
 assert.deepEqual(errors,[]);
}finally{console.log(out.join('\n'));if(errors.length)console.log('ERRORS',errors);await browser.close();server.close();}
