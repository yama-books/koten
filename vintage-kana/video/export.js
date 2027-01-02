/* 動画を作る入口。stage.js で1コマずつ進め、render.js で描き、WebCodecs で圧縮して MP4 にする。 */
(root=>{
"use strict";
const FPS=30,WIDTH=405,HEIGHT=720,SCALE=8/3,HOLD=45;
const config={codec:"avc1.640028",width:WIDTH*SCALE,height:HEIGHT*SCALE,bitrate:4_000_000,framerate:FPS,avc:{format:"avc"}};
async function supported(){
 if(!root.VideoEncoder||!root.VideoFrame)return false;
 try{return (await root.VideoEncoder.isConfigSupported(config)).supported===true;}catch{return false;}
}
async function make({source,units,mode="forward",seed=Date.now(),preset=null,credit="変体仮名メーカー",onProgress=()=>{},signal}){
 const base=new URL("./",root.document.baseURI).href,clock=await (await fetch(new URL("video/clock.js",base))).text();
 const stage=await root.KanaVideoStage.open({base,clock,width:WIDTH,height:HEIGHT,source,units,mode,seed,preset});
 let encoder;
 try{
  const render=root.KanaVideoRender.create({doc:stage.doc,width:WIDTH,height:HEIGHT,scale:SCALE}),samples=[];
  let description=null,failed=null,last=-1;
  encoder=new root.VideoEncoder({error:error=>{failed=error;},output:(chunk,meta)=>{
   if(meta?.decoderConfig?.description){const d=meta.decoderConfig.description;description=new Uint8Array(d.buffer??d,d.byteOffset??0,d.byteLength).slice();}
   if(chunk.timestamp<=last)failed=new Error("frames came out of order");last=chunk.timestamp;
   const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);samples.push({data,key:chunk.type==="key"});}});
  encoder.configure(config);
  let hold=HOLD;
  for(let i=0;i<FPS*90&&hold>0;i++){
   if(signal?.aborted)throw new DOMException("stopped","AbortError");
   if(failed)throw failed;
   if(stage.done())hold--;else await stage.seek(i*1000/FPS);
   const picture=new root.VideoFrame(render.draw(stage.sample(),{credit}),{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)});
   encoder.encode(picture,{keyFrame:i%(FPS*2)===0});picture.close();
   while(encoder.encodeQueueSize>4)await new Promise(resolve=>root.setTimeout(resolve,2));
   onProgress(i/FPS);
  }
  await encoder.flush();
  if(failed)throw failed;
  if(!description)throw new Error("no decoder description");
  return {blob:root.KanaVideoMp4.mux({width:render.width,height:render.height,fps:FPS,description,samples}),frames:samples.length,plan:stage.plan()};
 }finally{if(encoder&&encoder.state!=="closed")encoder.close();stage.close();}
}
root.KanaVideo={supported,make};
})(window);
