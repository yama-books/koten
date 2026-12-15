// conj/index.html に組み込まれた動詞・形容詞の項目（活用表と組み込みの用例）を JSON で標準出力に出す（build.py が使う）。
const fs=require('fs');
const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','..','index.html'),'utf8');
const start=html.indexOf('const items=[')+'const items=['.length-1;
let depth=0,i=start,quote='';
for(;i<html.length;i++){
  const c=html[i];
  if(quote){ if(c==='\\') i++; else if(c===quote) quote=''; continue; }
  if(c==='"'||c==="'"||c==='`'){ quote=c; continue; }
  if(c==='[') depth++;
  else if(c===']' && --depth===0){ i++; break; }
}
const items=new Function('const F=a=>a; return '+html.slice(start,i)+';')();
const words=items.filter(x=>x.pos==='verb'||x.pos==='adj').map(x=>({id:x.id,pos:x.pos,lemma:x.lemma,kind:x.kind,forms:x.forms,forms2:x.forms2||null,target:x.target,example:x.example,poem:x.poem||null,source:x.source||null}));
process.stdout.write(JSON.stringify(words));
