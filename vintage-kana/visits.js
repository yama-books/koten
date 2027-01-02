/* 利用の目安にする数だけを、対戦サーバーの受け口（/v1/visit）へ送る。個人や端末を見分ける番号は作らない。
 * 送るのは「開いた」「この端末では今日はじめて」「答えた問題の数」「変換した」「画像を書き出した」だけで、日ごとの数はサーバーが足す。
 * 入力された言葉は送らない。
 * 送れなくても、練習や画面には何も起こさない。 */
(root=>{
"use strict";
const URL_="https://app007-trial.moyashimisoshiru.workers.dev/v1/visit";
const DAY_KEY="vintage-kana:visit-day",OPEN_KEY="vintage-kana:visit-sent",BATCH=5;
let answers=0;
// 公開ページだけで数える。手元の確認や自動検査は数に入れない。
const counted=()=>root.location.hostname==="yama-books.github.io"&&!root.navigator.webdriver;
function send(body){
 if(!counted())return;
 try{root.fetch(URL_,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({app:"vintage-kana",...body}),
   credentials:"omit",referrerPolicy:"no-referrer",keepalive:true}).catch(()=>{});}catch{}
}
function opened(){
 if(!counted())return;
 // シンプル版と詳しい版を行き来しても、開いたのは1回と数える。
 // 保存が使えない端末では、行き来のたびに数えてしまうので送らない。
 let first=false;
 try{
  if(root.sessionStorage.getItem(OPEN_KEY))return;
  root.sessionStorage.setItem(OPEN_KEY,"1");
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  first=root.localStorage.getItem(DAY_KEY)!==today;
  if(first)root.localStorage.setItem(DAY_KEY,today);
 }catch{return;}
 send({event:"open",first});
}
function flush(){if(!answers)return;const count=answers;answers=0;send({event:"answer",count});}
function answered(){answers+=1;if(answers>=BATCH)flush();}
root.VintageKanaVisits={answered,converted:()=>send({event:"convert"}),exported:()=>send({event:"image"})};
root.document.addEventListener("visibilitychange",()=>{if(root.document.visibilityState==="hidden")flush();});
opened();
})(window);
