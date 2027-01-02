import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";

const read=(file:string)=>readFileSync(new URL("../../vintage-kana/"+file,import.meta.url),"utf8");

test("MP4 は、コマの位置・大きさ・長さを正しく指す",async()=>{
 const window:Record<string,any>={};vm.runInNewContext(read("video/mp4.js"),{window,Blob,Uint8Array});
 const samples=[[1,2,3],[4,5],[6,7,8,9]].map((v,i)=>({data:new Uint8Array(v),key:i!==1}));
 const bytes=new Uint8Array(await window.KanaVideoMp4.mux({width:1080,height:1920,fps:30,description:new Uint8Array([1,100,0,40]),samples}).arrayBuffer());
 const view=new DataView(bytes.buffer),name=(at:number)=>String.fromCharCode(...bytes.subarray(at+4,at+8));
 const boxes:string[]=[];for(let at=0;at<bytes.length;at+=view.getUint32(at))boxes.push(name(at));
 assert.deepEqual(boxes,["ftyp","moov","mdat"]);
 const find=(type:string)=>{const at=Buffer.from(bytes).indexOf(type);assert.ok(at>0,type);return at-4;};
 const first=view.getUint32(find("stco")+16);assert.deepEqual([...bytes.subarray(first)],[1,2,3,4,5,6,7,8,9]);
 const size=find("stsz");assert.deepEqual([0,1,2].map(i=>view.getUint32(size+20+i*4)),[3,2,4]);
 const key=find("stss");assert.deepEqual([view.getUint32(key+12),view.getUint32(key+16),view.getUint32(key+20)],[2,1,3]);
 const head=find("mvhd");assert.equal(view.getUint32(head+24)/view.getUint32(head+20),.1,"3コマで0.1秒");
 const avc=Buffer.from(bytes).lastIndexOf("avc1")-4;assert.deepEqual([view.getUint16(avc+32),view.getUint16(avc+34)],[1080,1920]);
});

test("動画用の時計は、渡した時刻までだけ進み、終わりの直前で止まらない",async()=>{
 const finished:string[]=[];
 const animation={effect:{getComputedTiming:()=>({endTime:800})},pause(){},finish(){finished.push("x");},currentTime:0};
 const window:Record<string,any>={performance:{},Math:Object.create(Math),document:{getAnimations:()=>[animation]}};
 vm.runInNewContext(read("video/clock.js"),{window,MessageChannel,Map,Promise});
 const seen:unknown[]=[];
 window.setTimeout((v:string)=>seen.push([v,window.performance.now()]),50,"b");window.setTimeout((v:string)=>seen.push([v,window.performance.now()]),20,"a");
 window.requestAnimationFrame((now:number)=>seen.push(["frame",now]));
 await window.KanaVideoClock.tick(30);assert.deepEqual(seen,[["a",20],["frame",30]]);
 await window.KanaVideoClock.tick(60);assert.deepEqual(seen.at(-1),["b",50]);
 await window.KanaVideoClock.tick(819.9999999);assert.equal(finished.length>0,true);
});

test("シンプル版は演出の種を残し、端末の外へ送る部品を動画に使わない",()=>{
 const page=read("index.html");
 assert.match(page,/chance=seededRandom\(lastTake\.seed\)/);
 const play=page.slice(page.indexOf("const forcedPreset=lastTake.preset"),page.indexOf('input.addEventListener("blur"'));
 assert.ok(!play.includes("Math.random"),"演出の中の乱数は、すべて種から作る");
 assert.match(page,/<button class="more" id="saveVideo" type="button" hidden>/);
 for(const file of ["save","stage","render","mp4","export","clock"])assert.ok(!/https?:\/\/|sendBeacon|XMLHttpRequest/.test(read(`video/${file}.js`)),file);
});
