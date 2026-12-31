// 入力した文字と設定を、切り替えの間だけ持ち回る（見本）。同じタブの中だけで、閉じると消える。
(()=>{
 const KEY="vintage-kana:switch-state:v1";
 const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||"{}")||{}}catch{return {}}};
 const write=patch=>{try{sessionStorage.setItem(KEY,JSON.stringify({...read(),...patch}))}catch{}};
 const simple=document.getElementById("input");
 const field=simple||document.getElementById("sourceText");
 const pressed=(sel,on)=>document.querySelectorAll(sel).forEach(b=>b.classList.toggle("active",on(b)));
 function save(){
  if(!field.value)return;
  if(simple){
   const mode=getConversionMode();
   // 「平仮名にする」の入力は変体仮名なので、くわしい版へは渡さない。
   write(mode==="forward"?{mode,text:field.value}:{mode,reverseText:field.value});
  }else write({text:field.value,detail:{composeMode,smallKanaEnabled,verticalWriting,perCharEnabled,selected:{...selected},selectedAt}});
 }
 function restore(){
  const s=read();
  if(simple){
   const reverse=s.mode==="reverse";
   if(reverse){document.querySelector('input[name="conversionMode"][value="reverse"]').checked=true;updateConversionUi();}
   const text=reverse?s.reverseText:s.text;
   if(text){field.value=text;initialPhraseEdited=true;}
   return;
  }
  if(s.text){field.value=s.text;field.dataset.userEdited="true";}
  const d=s.detail;
  if(d){
   composeMode=d.composeMode;smallKanaEnabled=d.smallKanaEnabled;verticalWriting=d.verticalWriting;perCharEnabled=d.perCharEnabled;
   Object.assign(selected,d.selected);selectedAt=d.selectedAt||[];
   pressed(".composeModeBtn",b=>b.dataset.composeMode===composeMode);
   pressed(".previewDirBtn",b=>(b.dataset.writing==="vertical")===verticalWriting);
   document.getElementById("smallKanaToggle").checked=smallKanaEnabled;
   document.getElementById("perCharToggle").setAttribute("aria-pressed",String(perCharEnabled));
  }
  if(GLYPHS.length)renderCompose();
 }
 // 再読み込みのときは、今までどおりブラウザに任せる。
 const nav=performance.getEntriesByType("navigation")[0]?.type;
 let shown=false;
 if(nav!=="reload")restore();
 // 「戻る」では、ブラウザがあとから古い入力を書き戻すので、表示が済んだところで当て直す。
 addEventListener("pageshow",e=>{if(e.persisted||nav!=="reload")restore();shown=true;});
 document.addEventListener("input",save);
 for(const type of ["change","click"])document.addEventListener(type,()=>{if(shown)save();});
 addEventListener("pagehide",()=>{if(shown)save();});
})();
