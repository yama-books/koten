import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {inflateSync} from "node:zlib";

const app=new URL("../../vintage-kana/",import.meta.url);

/** PNG を最後まで読み、幅、高さ、展開した大きさを返す。途中で切れていれば失敗する。 */
function readPng(file:string){
 const data=readFileSync(new URL(file,app));
 assert.equal(data.subarray(1,4).toString("latin1"),"PNG",file);
 const parts:Buffer[]=[];let at=8,type="";
 while(type!=="IEND"){
  assert.ok(at+12<=data.length,`${file}: 途中で切れている`);
  const size=data.readUInt32BE(at);type=data.toString("latin1",at+4,at+8);
  assert.ok(at+12+size<=data.length,`${file}: ${type} が途中で切れている`);
  if(type==="IDAT")parts.push(data.subarray(at+8,at+8+size));
  at+=12+size;
 }
 return {width:data.readUInt32BE(16),height:data.readUInt32BE(20),pixels:inflateSync(Buffer.concat(parts)).length};
}

test("ホーム画面用のアイコンは、最後まで読めて、書いてある大きさと合う",()=>{
 const icons=JSON.parse(readFileSync(new URL("site.webmanifest",app),"utf8")).icons as {src:string;sizes:string}[];
 for(const {src,sizes} of [...icons,{src:"./apple-touch-icon.png",sizes:"180x180"},{src:"./favicon-32x32.png",sizes:"32x32"}]){
  const png=readPng(src);
  assert.equal(`${png.width}x${png.height}`,sizes,src);
  assert.ok(png.pixels>=png.width*png.height,src);
 }
});
