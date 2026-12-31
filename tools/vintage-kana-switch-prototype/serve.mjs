// 切り替えの動きの見本。本番の vintage-kana/ は変えず、配るときにだけ動きを差し込む。
// 使い方: node tools/vintage-kana-switch-prototype/serve.mjs [port]  →  http://127.0.0.1:8799/vintage-kana/?motion=slide
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),app=path.resolve(here,'../../vintage-kana');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const read=f=>readFile(path.join(here,f),'utf8');
export async function start(port=0,{bar=true,plain=false}={}){
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://x');
   let file=path.resolve(app,'.'+decodeURIComponent(url.pathname.replace(/^\/vintage-kana/,'')));
   if(!url.pathname.startsWith('/vintage-kana/')||(file!==app&&!file.startsWith(app+path.sep))){res.writeHead(404).end();return;}
   if((await stat(file)).isDirectory())file=path.join(file,'index.html');
   let body=await readFile(file);
   if(!plain&&['index.html','detail.html'].includes(path.basename(file))&&path.dirname(file)===app){
    const [css,head,state,barJs]=await Promise.all(['motion.css','head.js','state.js','bar.js'].map(read));
    body=body.toString().replace('</head>',()=>`<style>${css}</style><script>${head}</script><link rel="expect" href="#vkEnd" blocking="render">\n</head>`)
     .replace(/<\/body>\s*<\/html>\s*$/,()=>`<script>${state}</script>${bar?`<script>${barJs}</script>`:''}<div id="vkEnd" hidden></div></body></html>`);
   }
   res.setHeader('content-type',(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');
   res.setHeader('cache-control','max-age=600');
   res.end(body);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(port,'127.0.0.1',r));
 return {server,base:`http://127.0.0.1:${server.address().port}/vintage-kana/`};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const {base}=await start(Number(process.argv[2]||8799));console.log(base+'?motion=slide');}
