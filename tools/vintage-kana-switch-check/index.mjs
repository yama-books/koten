// 変体仮名メーカーのシンプル版と詳しい版の切り替えの検査（動きの向き、文字と設定の引き継ぎ、動きを減らす設定）。
// 使い方: node tools/vintage-kana-switch-check/index.mjs [--webkit] [--still 動きを切って引き継ぎだけ見る]
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit} from 'playwright';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../vintage-kana');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  let file=path.resolve(app,'.'+decodeURIComponent(url.pathname.replace(/^\/vintage-kana/,'')));
  if(!url.pathname.startsWith('/vintage-kana/')||(file!==app&&!file.startsWith(app+path.sep))){res.writeHead(404).end();return;}
  if((await stat(file)).isDirectory())file=path.join(file,'index.html');
  res.setHeader('content-type',(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');
  res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/vintage-kana/`;
const useWebkit=process.argv.includes('--webkit'),still=process.argv.includes('--still');
const browser=await(useWebkit?webkit.launch():chromium.launch({ignoreDefaultArgs:['--disable-back-forward-cache']}));
const errors=[],passed=[];
async function open(options={}){
 const context=await browser.newContext({viewport:{width:390,height:844},...(still?{reducedMotion:'reduce'}:{}),...options});
 await context.route(/fonts\.(googleapis|gstatic)\.com/,route=>route.abort());
 const page=await context.newPage();
 // ブラウザが動きを省いたお知らせは、画面側で受け止められないことがある。アプリのエラーには数えず、動きは下の記録で見る。
 page.on('pageerror',e=>{if(e.message!=='Transition was skipped')errors.push(e.message);});
 // 動きは画面に出た順に、行き先と動きの名前で記録する。ブラウザが動きを省いたときは skipped と残し、動きを見る項目で不合格にする。
 await page.addInitScript(()=>{localStorage.setItem('vintageKanaInstallNoticeDismissed','true');window.__switch=[];
  addEventListener('pagereveal',e=>{const vt=e.viewTransition;if(!vt)return;window.__vt=vt;vt.ready.then(()=>window.__switch.push(document.getAnimations().map(a=>a.animationName).filter(n=>/^vk-(in|out)/.test(n)).sort().join(' ')),()=>window.__switch.push('skipped'));});});
 return page;
}
const ready=async page=>{await page.waitForFunction(()=>(document.getElementById('vkmStartup')||document.getElementById('vkmBoot'))?.hidden,null,{timeout:15000});await page.evaluate(()=>window.__vt?.finished);};
const toDetail=async page=>{await page.click('.detail-link');await page.waitForURL(/detail/);await ready(page);};
const toSimple=async(page,back)=>{await(back?page.goBack():page.click('.modeLink'));await page.waitForURL(u=>!/detail/.test(u.href));await ready(page);};
const last=page=>page.evaluate(()=>window.__switch.at(-1));
const GO='vk-in-right vk-out-left',BACK='vk-in-left vk-out-right';
const cases={
 '文字と設定が残り、行きと戻りで逆向きに動く':async()=>{
  const page=await open();await page.goto(base);await ready(page);
  if(!still)assert.ok(await page.evaluate(()=>'onpagereveal' in window),'このブラウザはページをまたぐ動きに対応していない');
  assert.equal(await page.locator('link[rel=expect]').count(),0,'初めて開いたときは描画を待たせない');
  await page.fill('#input','はるのかぜ');await toDetail(page);
  assert.equal(await page.inputValue('#sourceText'),'はるのかぜ');if(!still)assert.equal(await last(page),GO);
  assert.equal(await page.evaluate(()=>document.documentElement.hasAttribute('data-vk-switch')),false);
  await page.click('[data-compose-mode=manual]');await page.click('[data-writing=vertical]');await page.fill('#sourceText','なつのそら');
  const picked=()=>page.evaluate(()=>JSON.stringify(Object.entries(selected).sort()));const before=await picked();
  await toSimple(page,true);assert.equal(await page.inputValue('#input'),'なつのそら');if(!still)assert.equal(await last(page),BACK);
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),'なつのそら');if(!still)assert.equal(await last(page),GO);assert.equal(await picked(),before);
  assert.equal(await page.evaluate(()=>composeMode+' '+verticalWriting+' '+document.querySelector('.composeModeBtn.active').dataset.composeMode),'manual true manual');
  await toSimple(page);if(!still)assert.equal(await last(page),BACK);
  await page.context().close();
 },
 '「平仮名にする」の入力は詳しい版へ渡さず、戻ると残る':async()=>{
  const page=await open();await page.goto(base);await ready(page);await page.fill('#input','あきのつき');
  await page.check('input[value=reverse]',{force:true});await page.fill('#input','𛀂𛀆');await toDetail(page);
  assert.equal(await page.inputValue('#sourceText'),'あきのつき');
  await toSimple(page);assert.equal(await page.inputValue('#input'),'𛀂𛀆');assert.ok(await page.isChecked('input[value=reverse]'));
  await page.context().close();
 },
 '80字を超える文は、シンプル版を通っても失わない':async()=>{
  const long='あいうえお'.repeat(20);const page=await open();await page.goto(base+'detail.html');await ready(page);await page.fill('#sourceText',long);
  await toSimple(page);assert.ok((await page.inputValue('#input')).length<=80);
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),long);
  await page.context().close();
 },
 '再読み込みを挟んでも、打った文字が例文に変わらない':async()=>{
  const long='あいうえお'.repeat(20);const page=await open();await page.goto(base);await ready(page);await page.fill('#input','あきのつき');
  await toDetail(page);await page.reload();await ready(page);assert.equal(await page.inputValue('#sourceText'),'あきのつき');
  await toSimple(page,true);assert.equal(await page.inputValue('#input'),'あきのつき');
  await toDetail(page);await page.fill('#sourceText',long);await toSimple(page);await page.reload();await ready(page);
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),long);
  await page.context().close();
 },
 '変換の向きだけを戻しても、変体仮名を詳しい版へ渡さない':async()=>{
  const page=await open();await page.goto(base);await ready(page);await page.fill('#input','あきのつき');
  await page.check('input[value=reverse]',{force:true});await page.fill('#input','𛀂𛀆');await page.check('input[value=forward]',{force:true});
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),'あきのつき');
  await page.context().close();
 },
 '文字を全部消して切り替えると、空のまま残る':async()=>{
  const page=await open();await page.goto(base);await ready(page);await page.fill('#input','あきのつき');await toDetail(page);
  await page.fill('#sourceText','');await page.click('[data-compose-mode=manual]');await toSimple(page,true);assert.equal(await page.inputValue('#input'),'');
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),'');assert.equal(await page.evaluate(()=>composeMode),'manual');
  await page.reload();await ready(page);await page.waitForFunction(()=>document.getElementById('sourceText').value);
  await page.fill('#sourceText','ゆき');await toSimple(page);await page.fill('#input','');await toDetail(page);assert.equal(await page.inputValue('#sourceText'),'');
  await page.context().close();
 },
 '空にしただけでは、別の欄の文や長い文を失わない':async()=>{
  const long='あいうえお'.repeat(20);const page=await open();await page.goto(base);await ready(page);await page.fill('#input','あきのつき');
  await page.check('input[value=reverse]',{force:true});await page.fill('#input','');await page.check('input[value=forward]',{force:true});
  await toDetail(page);assert.equal(await page.inputValue('#sourceText'),'あきのつき');
  await page.fill('#sourceText',long);await toSimple(page);await page.fill('#input','');await toDetail(page);assert.equal(await page.inputValue('#sourceText'),long);
  await page.context().close();
 },
 'ホーム画面のアプリでは、自前の動きで送り出して送り込む':async()=>{
  if(still)return;
  const page=await open();
  await page.addInitScript(()=>{Object.defineProperty(navigator,'standalone',{value:true});window.__slide=[];document.addEventListener('animationstart',e=>{if(/^vk-/.test(e.animationName)){window.__slide.push(e.animationName);sessionStorage.setItem('t',(sessionStorage.getItem('t')||'')+e.animationName+' ');}});});
  await page.goto(base);await ready(page);assert.equal(await page.evaluate(()=>document.documentElement.dataset.vkSlide),undefined);
  await page.fill('#input','はるのかぜ');await toDetail(page);
  await page.waitForFunction(()=>window.__slide.length&&!document.documentElement.dataset.vkSlide);
  assert.equal(await page.inputValue('#sourceText'),'はるのかぜ');await toSimple(page);
  await page.waitForFunction(()=>window.__slide.length&&!document.documentElement.dataset.vkSlide);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('t').trim()),'vk-out-left vk-in-right vk-out-right vk-in-left');
  assert.deepEqual(await page.evaluate(()=>window.__switch),[],'ブラウザの動きと重ならない');
  await toDetail(page);await toSimple(page,true);assert.equal(await page.evaluate(()=>getComputedStyle(document.body).transform),'none');
  await page.context().close();
 },
 'さっきの変体仮名を、吹き出しからも「平仮名にする」からも平仮名に戻せる':async()=>{
  const page=await open();await page.goto(base);await ready(page);
  const bubble=page.locator('#returnBubble');
  const finish=async()=>{await page.waitForFunction(()=>document.getElementById('stage').classList.contains('active')&&lastOut);await page.click('#skip');await page.waitForSelector('#resultActions:not([hidden])');};
  const shown=()=>page.evaluate(()=>document.getElementById('stampboard').textContent);
  await page.fill('#input','きょうは');assert.ok(await bubble.isHidden());
  await page.click('#convert');await finish();const hentai=await shown();assert.match(hentai,/^[\u{1B000}-\u{1B16F}]/u);
  await page.click('#playAgain');assert.equal(await page.inputValue('#input'),'きょうは');
  assert.ok((await bubble.textContent()).includes(hentai));
  await page.check('input[value=reverse]',{force:true});assert.equal(await page.inputValue('#input'),hentai);assert.ok(await bubble.isHidden());
  await page.check('input[value=forward]',{force:true});assert.equal(await page.inputValue('#input'),'きょうは');
  await page.click('#convert');await finish();const again=await shown();await page.click('#playAgain');
  await bubble.click();await finish();assert.equal(await shown(),'きょうは');
  await page.click('#playAgain');assert.equal(await page.inputValue('#input'),again);assert.ok(await bubble.isHidden());
  await page.check('input[value=forward]',{force:true});await page.click('#convert');await finish();await page.click('#playAgain');
  await page.fill('#input','ゆき');assert.ok(await bubble.isHidden());
  await page.check('input[value=reverse]',{force:true});assert.equal(await page.inputValue('#input'),'ゆき');
  await page.context().close();
 },
 '演出を飛ばしても、入力画面が透けない':async()=>{
  const page=await open();await page.goto(base);await ready(page);await page.fill('#input','こんにちは');
  const white=()=>page.evaluate(()=>getComputedStyle(document.getElementById('whiteRoom')).opacity);
  await page.click('#convert');await page.waitForFunction(()=>document.getElementById('stage').classList.contains('active')&&lastOut);
  await page.click('#skip');assert.equal(await white(),'1');
  await page.waitForSelector('#resultActions:not([hidden])');assert.equal(await white(),'1');
  await page.click('#playAgain');assert.equal(await white(),'0');
  await page.context().close();
 },
 '変体仮名の入力欄は、詳しい版から戻っても変体仮名の書体を使う':async()=>{
  const page=await open();await page.goto(base);await ready(page);
  await page.check('input[value=reverse]',{force:true});await page.fill('#input','𛀂𛀆');await toDetail(page);await toSimple(page);
  assert.equal(await page.inputValue('#input'),'𛀂𛀆');
  assert.match(await page.evaluate(()=>getComputedStyle(document.getElementById('input')).fontFamily),/Noto Serif Hentaigana/);
  await page.context().close();
 },
 '動きを減らす設定では動かない':async()=>{
  const page=await open({reducedMotion:'reduce'});await page.goto(base);await ready(page);await toDetail(page);
  assert.deepEqual(await page.evaluate(()=>window.__switch),[]);await page.context().close();
 },
};
try{
 // 動きの向きを見る項目は、ほかの画面と重なるとブラウザが動きを省くことがあるので、先に1つずつ動かす。
 const one=async([name,run])=>{await run();passed.push(name);};
 const all=Object.entries(cases),moving=([name])=>/逆向きに動く|自前の動き/.test(name);
 assert.equal(all.filter(moving).length,2);
 for(const item of all.filter(moving))await one(item);
 await Promise.all(all.filter(item=>!moving(item)).map(one));
 assert.deepEqual(errors,[]);
}finally{for(const name of passed)console.log('PASS '+name);if(errors.length)console.log(errors.join('\n'));await browser.close();server.close();}
