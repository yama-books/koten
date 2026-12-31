/* 入力した文字と設定を、シンプル版と詳しい版の切り替えで失わないようにする。
 * このタブの sessionStorage だけに置く。タブを閉じると消え、学習の記録や同期には入らない。 */
(()=>{
const KEY="vintage-kana:switch-state:v1";
const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||"{}")||{}}catch{return {}}};
const write=patch=>{try{sessionStorage.setItem(KEY,JSON.stringify({...read(),...patch}))}catch{}};
const simple=document.getElementById("input");
const field=simple||document.getElementById("sourceText");
const mark=(selector,on)=>document.querySelectorAll(selector).forEach(b=>b.classList.toggle("active",on(b)));
// シンプル版に入りきらない長い文は受け取らない。そのときは、打ち直すまで詳しい版の文を上書きしない。
let declined=false;
let first=true;
function save(edited){
 if(simple){
  // 空欄は、本人が消したときだけ残す。変換の向きを変えただけでは、元の文を空にしない。
  if(!field.value&&!edited)return;
  const mode=getConversionMode();
  // 「平仮名にする」の入力は変体仮名なので、詳しい版へは渡さない。向きだけを戻して変体仮名が残っているときも同じ。
  write(mode==="reverse"?{mode,reverseText:field.value}:declined||/[\u{1B000}-\u{1B16F}]/u.test(field.value)?{mode}:{mode,text:field.value});
 }else write({text:field.value,detail:{composeMode,smallKanaEnabled,verticalWriting,perCharEnabled,selected:{...selected},selectedAt}});
}
function restore(){
 const state=read();
 if(simple){
  const reverse=state.mode==="reverse";
  if(state.mode){document.querySelector('input[name="conversionMode"][value="'+(reverse?"reverse":"forward")+'"]').checked=true;updateConversionUi();}
  const text=reverse?state.reverseText:state.text;
  declined=!reverse&&!!text&&text.length>simple.maxLength;
  if(typeof text==="string"&&!declined){simple.value=text;initialPhraseEdited=true;}
  return;
 }
 if(typeof state.text==="string"){
  // 画面の準備が先に済んでいると、最初の例文の字体がもう選ばれている。引き継ぐ前に一度だけ消す。
  if(first)for(const ch of Object.keys(selected))delete selected[ch];
  field.value=state.text;field.dataset.userEdited="true";
 }
 first=false;
 const d=state.detail;
 if(d){
  composeMode=d.composeMode;smallKanaEnabled=d.smallKanaEnabled;verticalWriting=d.verticalWriting;perCharEnabled=d.perCharEnabled;
  Object.assign(selected,d.selected);selectedAt=d.selectedAt||[];
  mark(".composeModeBtn",b=>b.dataset.composeMode===composeMode);
  mark(".previewDirBtn",b=>(b.dataset.writing==="vertical")===verticalWriting);
  document.getElementById("smallKanaToggle").checked=smallKanaEnabled;
  document.getElementById("perCharToggle").setAttribute("aria-pressed",String(perCharEnabled));
 }
 if(GLYPHS.length)renderCompose();
}
// 再読み込みでは、本人が打った文字があれば引き継ぎ、なければ今までどおり新しい例文を出す。
const reloaded=performance.getEntriesByType("navigation")[0]?.type==="reload"&&!read().typed;
let shown=false;
if(!reloaded)restore();
// 「戻る」では、ブラウザがあとから古い入力を書き戻す。表示が済んだところで当て直す。
window.addEventListener("pageshow",event=>{if(event.persisted||!reloaded)restore();shown=true;});
field.addEventListener("input",()=>{
 if(field.value)declined=false;
 save(true);
 const state=read();write({typed:!!(state.text||state.reverseText)});
});
for(const type of ["change","click"])document.addEventListener(type,()=>{if(shown)save();});
window.addEventListener("pagehide",()=>{if(shown)save();});
})();
