/* H.264 のコマを1本の MP4 に収める。音声なし、固定のコマ数。 */
(root=>{
"use strict";
const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>>8&255,n&255],text=s=>[...s].map(c=>c.charCodeAt(0)),zero=n=>new Array(n).fill(0);
const box=(name,...parts)=>{const body=parts.flat();return [...u32(body.length+8),...text(name),...body];};
const full=(name,flags,...parts)=>box(name,u32(flags),...parts);
const MATRIX=[...u32(0x10000),...zero(12),...u32(0x10000),...zero(12),...u32(0x40000000)];
/** samples: [{data:Uint8Array,key:boolean}]、description: avcC の中身 */
function mux({width,height,fps,description,samples}){
 const scale=fps*1000,delta=1000,duration=samples.length*delta;
 const ftyp=box("ftyp",text("isom"),u32(512),text("isomiso2avc1mp41"));
 const moov=offset=>box("moov",
  full("mvhd",0,u32(0),u32(0),u32(scale),u32(duration),u32(0x10000),u16(0x100),zero(10),MATRIX,zero(24),u32(2)),
  box("trak",
   full("tkhd",3,u32(0),u32(0),u32(1),u32(0),u32(duration),zero(8),u16(0),u16(0),u16(0),u16(0),MATRIX,u32(width*65536),u32(height*65536)),
   box("mdia",
    full("mdhd",0,u32(0),u32(0),u32(scale),u32(duration),u16(0x55c4),u16(0)),
    full("hdlr",0,u32(0),text("vide"),zero(12),text("video"),[0]),
    box("minf",full("vmhd",1,zero(8)),box("dinf",full("dref",0,u32(1),full("url ",1))),
     box("stbl",
      full("stsd",0,u32(1),box("avc1",zero(6),u16(1),zero(16),u16(width),u16(height),u32(0x480000),u32(0x480000),u32(0),u16(1),zero(32),u16(24),u16(0xffff),
       box("avcC",[...description]),box("colr",text("nclx"),u16(1),u16(1),u16(1),[0]))),
      full("stts",0,u32(1),u32(samples.length),u32(delta)),
      full("stss",0,u32(samples.filter(s=>s.key).length),samples.flatMap((s,i)=>s.key?u32(i+1):[])),
      full("stsc",0,u32(1),u32(1),u32(samples.length),u32(1)),
      full("stsz",0,u32(0),u32(samples.length),samples.flatMap(s=>u32(s.data.byteLength))),
      full("stco",0,u32(1),u32(offset)))))));
 const head=ftyp.length+moov(0).length+8,bytes=samples.reduce((n,s)=>n+s.data.byteLength,0);
 return new Blob([new Uint8Array([...ftyp,...moov(head),...u32(bytes+8),...text("mdat")]),...samples.map(s=>s.data)],{type:"video/mp4"});
}
root.KanaVideoMp4={mux};
})(window);
