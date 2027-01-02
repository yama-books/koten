// 「動画を保存」の検査。動画用に取り出した位置が、画面の位置と全部の動きで一致するかを、Chromium で測る。
// 圧縮（H.264）は Playwright の Chromium にはないため、ここでは確かめない。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const TYPES={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json'};
const server=createServer(async(request,response)=>{
 let name=decodeURIComponent(new URL(request.url,'http://x').pathname);if(name.endsWith('/'))name+='index.html';
 if(name==='/vintage-kana/blank.html'){response.setHeader('content-type',TYPES.html);return response.end('<!DOCTYPE html><body style="margin:0"><script src="video/stage.js"></script><script src="video/render.js"></script>');}
 const file=path.join(root,name);
 try{if(!file.startsWith(root))throw new Error();const body=await readFile(file);response.setHeader('content-type',TYPES[name.split('.').pop()]??'application/octet-stream');response.end(body);}catch{response.statusCode=404;response.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://127.0.0.1:${server.address().port}/vintage-kana/`;
const browser=await chromium.launch();
const word={source:'はるはあけぼの',units:[...'𛂞𛃭𛂦𛀀𛀰𛂄𛂙'],mode:'forward'};
const long='いろはにほへとちりぬるをわかよたれそつねならむうゐのおくやまけふこえてあさきゆめみしゑひもせす'.repeat(2).slice(0,80);
const cases=[
 ...['orbit','formation','chick','column','column-random','pinball','side-sync','side-random','diagonal-sync','diagonal-random'].map((name,i)=>[name,{...word,seed:100+i,preset:'front-'+name}]),
 ['stamp-insert',{...word,seed:31,preset:'stamp-insert'}],['stamp-slide',{...word,seed:32,preset:'stamp-slide'}],...[51,52,53].map(seed=>['stamp-gag-'+seed,{...word,seed,preset:'stamp-gag'}]),
 ['80文字',{source:long,units:[...long],mode:'forward',seed:41}],['1文字',{source:'あ',units:['𛀂'],mode:'forward',seed:42}],
 ['改行',{source:'はる\nあけぼの',units:[...'𛂞𛃭\n𛀀𛀰𛂄𛂙'],mode:'forward',seed:43}],['平仮名に戻す',{source:'𛂞𛃭𛂦𛀀𛀰𛂄𛂙',units:[...word.source],mode:'reverse',seed:44}],
];
async function measure([name,take]){
 const page=await browser.newPage({viewport:{width:405,height:720}}),errors=[];page.on('pageerror',error=>errors.push(String(error)));
 await page.goto(url+'blank.html');
 const result=await page.evaluate(async take=>{
  const base=new URL('./',document.baseURI).href,clock=await (await fetch('video/clock.js')).text();
  const open=()=>KanaVideoStage.open({base,clock,width:405,height:720,...take});
  const stage=await open(),render=KanaVideoRender.create({doc:stage.doc,width:405,height:720,scale:1}),trail=[];
  let worst={glyph:0,stamp:0},where='',compared=0,ms=0;
  const near=(el,m,w,h)=>{
   const points=[[-w/2,-h/2],[w/2,-h/2],[-w/2,h/2],[w/2,h/2]].map(([x,y])=>m.transformPoint(new DOMPoint(x,y)));
   if(points.some(p=>p.w<=.05))return;
   const xs=points.map(p=>p.x/p.w+202.5),ys=points.map(p=>p.y/p.w+360),r=el.getBoundingClientRect();
   // 枠の外は、画面側の値が切り詰められることがあるので比べない。
   if(Math.max(...xs)<0||Math.min(...xs)>405||Math.max(...ys)<0||Math.min(...ys)>720)return;
   const gap=Math.max(Math.abs(r.left-Math.min(...xs)),Math.abs(r.right-Math.max(...xs)),Math.abs(r.top-Math.min(...ys)),Math.abs(r.bottom-Math.max(...ys)));compared++;
   const kind=el.classList.contains('stamp')?'stamp':'glyph';if(gap>worst[kind]){worst[kind]=gap;where=[ms,el.className,Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height),+gap.toFixed(2)].join(' ');}
  };
  const matrix=text=>text==='none'?new DOMMatrix():new DOMMatrix(text);
  for(;ms<90000&&!stage.done();ms+=350){
   await stage.seek(ms);const frame=stage.sample(),world=matrix(frame.stage).multiply(KanaVideoRender.LENS);
   const glyphs=stage.doc.querySelectorAll('#core>.glyph'),stamps=stage.doc.querySelectorAll('.stamp');
   frame.glyphs.forEach((g,i)=>near(glyphs[i],world.multiply(matrix(g.transform)),70,90));
   const plane=world.multiply(matrix(frame.board.transform));
   frame.stamps.forEach((s,i)=>{if(s.opacity>0)near(stamps[i],plane.translate(s.x,s.y).multiply(matrix(s.transform)),stamps[i].offsetWidth,stamps[i].offsetHeight);});
   if(ms%1400===0)render.draw(frame);
   if(ms<9000)trail.push(JSON.stringify(frame.glyphs.map(g=>g.transform)));
  }
  const last=stage.sample(),text=last.stamps.map(s=>s.text).join('');stage.close();
  const again=await open();let same=true;
  for(let t=0;t<9000;t+=350){await again.seek(t);if(JSON.stringify(again.sample().glyphs.map(g=>g.transform))!==trail[t/350])same=false;}
  again.close();
  return {ms,worst,where,compared,same,text,left:document.querySelectorAll('iframe').length};
 },take);
 await page.close();
 assert.deepEqual(errors,[],name);assert.ok(result.ms<89000,`${name}: 最後まで進む`);assert.ok(result.compared>20,`${name}: 比べた数`);
 assert.ok(result.worst.glyph<.5,`${name}: 動く文字のずれ ${result.worst.glyph}px（${result.where}）`);
 // 着地した文字の位置は、ブラウザーが整数に丸めた値を使う。
 assert.ok(result.worst.stamp<1.6,`${name}: 着地した文字のずれ ${result.worst.stamp}px（${result.where}）`);assert.ok(result.same,`${name}: 同じ種で同じ動き`);
 assert.equal(result.text,take.units.filter(unit=>unit!=='\n').join(''),name);assert.equal(result.left,0);
 console.log(`PASS ${name} ずれ ${result.worst.glyph.toFixed(2)}px・着地 ${result.worst.stamp.toFixed(2)}px（${result.compared}か所、${(result.ms/1000).toFixed(0)}秒）`);
}
try{
 const queue=[...cases];await Promise.all(Array.from({length:4},async()=>{while(queue.length)await measure(queue.shift());}));
 // 圧縮できないブラウザーでは、ボタンを出さない。
 const page=await browser.newPage();await page.addInitScript(()=>{delete window.VideoEncoder;});await page.goto(url);
 assert.equal(await page.locator('#saveVideo').getAttribute('hidden'),'');assert.equal(await page.locator('.kana-video').count(),0);console.log('PASS 対応していないブラウザーではボタンを出さない');
}finally{await browser.close();server.close();}
