// 学習のレベルを画面につなぐ。決まりは conj-level.js、記録と描画は index.html と conj-quiz-ui.js が持つ。
let activeLevels=null;     // いま出題に使っているレベル
let reachedLevels=null;    // これまでに達したレベル。保存できない端末でも、開いているあいだは保つ
let questionLevel=null;    // 出ている活用表の問題を作ったレベル。解いている途中では変えない

function slotKeysFor(list){
  const saved=current, keys=[];
  try{
    for(const item of list){
      current=item;
      for(const slot of allAnswerSlots()) keys.push(`${item.id}:${slot.row}:${slot.i}`);
    }
  }finally{ current=saved; }
  return keys;
}
function selectableSlotKeys(){
  return slotKeysFor(pool());
}
function tableMasteryFor(group){
  return ConjRange.tableMastery(stats.slots,slotKeysFor(items.filter(item=>ConjLevel.groupOf(item)===group)));
}
// 判別の部品を読み終えるまでは、判別のレベルは1として扱う。
function computeLevels(){
  const byGroup=valueOf=>({yogen:valueOf("yogen"),aux:valueOf("aux")});
  const quiz=mode=>byGroup(group=>quizEngine ? ConjLevel.quizLevel(mode,group,stats.quiz,quizEngine.quizMasteryStage) : 1);
  return {
    table:byGroup(group=>ConjRange.autoTableLevel(stats.slots,slotKeysFor(items.filter(item=>ConjLevel.groupOf(item)===group)))),
    form:quiz("form"), type:quiz("type"), lemma:quiz("lemma")
  };
}
// 前の版は、選んだ範囲だけで活用表のレベルを数えていた。初めて到達レベルを作るとき、見えていたレベルより下げない。
// 先生の範囲で開いているときは、自分の範囲で見えていたレベルも数える。
function previousTableLevels(){
  const table={};
  for(const list of [pool(),ConjRange.filterItems(freeRangeSelection,items)]){
    const level=ConjRange.autoTableLevel(stats.slots,slotKeysFor(list));
    for(const group of new Set(list.map(item=>ConjLevel.groupOf(item)))) table[group]=Math.max(table[group]||1,level);
  }
  return {table};
}
function raiseLevels({silent=false}={}){
  const stored=ConjLevel.load(localStorage);
  let reached=stored && reachedLevels ? ConjLevel.raise(stored,reachedLevels).reached : stored || reachedLevels;
  const first=!reached;
  if(first) reached=ConjLevel.raise(null,previousTableLevels()).reached;
  const next=ConjLevel.raise(reached,computeLevels());
  activeLevels=next.reached;
  // 記録と判別の部品がそろうまでは、計算した値を使うだけで、到達したことにはしない。
  if(window.ConjRecordReady!==true || !quizEngine) return [];
  reachedLevels=next.reached;
  ConjLevel.save(localStorage,reachedLevels);
  return silent || first ? [] : next.ups;
}
function forgetLevels(){
  reachedLevels=null;
  try{localStorage.removeItem(ConjLevel.STORAGE_KEY);}catch(_error){}
}

function isManualLevel(mode){
  return mode==="table" ? tablePrefs.mode==="manual" : quizSettings.levels[mode]!==null;
}
function levelFor(mode,group){
  if(isManualLevel(mode)) return mode==="table" ? tablePrefs.manualLevel : quizSettings.levels[mode];
  if(!activeLevels) raiseLevels();
  return activeLevels[mode][group];
}
function levelForPos(pos=current?.pos){
  return levelFor("table",ConjLevel.groupOf(pos));
}

// 段の数が違うモードでも、いちばん下といちばん上が同じ色になるように、7段の色へ割り当てる。
function levelColor(mode,level){
  return String(1+Math.round((level-1)/(ConjLevel.MAX[mode]-1)*6));
}
function levelSubject(){
  const mode=document.getElementById("quizMode").value;
  const shown=mode==="table" ? current : quizState?.example;
  return shown ? {mode,group:ConjLevel.groupOf(shown)} : null;
}
function updateLevelBadge(){
  const badge=document.getElementById("levelBadge");
  const subject=levelSubject();
  badge.hidden=!subject;
  if(!subject) return;
  const {mode,group}=subject, level=levelFor(mode,group), manual=isManualLevel(mode);
  badge.dataset.manual=String(manual);
  badge.dataset.level=levelColor(mode,level);
  badge.textContent=manual ? `レベル${level}（固定）` : `${ConjLevel.GROUP_NAMES[group]} レベル${level}`;
}

// 階段の図。達した段に色を付け、いまの段に「いまここ」、次の段には進み具合（0〜1）の分だけ色を付ける。
function renderLevelSteps(list,mode,level,progress=null){
  list.replaceChildren(...Array.from({length:ConjLevel.MAX[mode]},(_,index)=>{
    const step=index+1, row=document.createElement("li"), bar=document.createElement("span"), name=document.createElement("span");
    row.dataset.level=levelColor(mode,step);
    row.dataset.reached=String(step<=level);
    row.style.setProperty("--rise",String(index/(ConjLevel.MAX[mode]-1)));
    if(step===level){
      const mark=document.createElement("strong");
      mark.className="level-here";
      mark.textContent="いまここ";
      row.setAttribute("aria-current","step");
      row.append(mark);
    }
    if(step===level+1 && progress!==null) row.style.setProperty("--fill",`${Math.floor(progress*100)}%`);
    bar.className="level-bar";
    name.className="level-number";
    name.textContent=String(step);
    row.append(bar,name);
    return row;
  }));
}
function openLevelDialog(){
  const subject=levelSubject();
  if(!subject) return;
  const {mode,group}=subject, level=levelFor(mode,group), manual=isManualLevel(mode);
  const earned=manual ? level : ConjLevel.raise(activeLevels,computeLevels()).reached[mode][group];
  const progress=mode==="table" && !manual ? ConjLevel.tableProgress(tableMasteryFor(group),level) : null;
  document.getElementById("levelTitle").textContent=`${ConjLevel.MODE_NAMES[mode]}（${ConjLevel.GROUP_NAMES[group]}） レベル${level}`;
  renderLevelSteps(document.getElementById("levelSteps"),mode,level,progress);
  const custom=mode==="type" && (quizSettings.choiceScope!=="auto" || quizSettings.rowMode!=="auto");
  document.getElementById("levelDescription").textContent=custom ? "選択肢と動詞の行は、自分で決めた内容で出題しています。" : ConjLevel.describe(mode,group);
  let next="";
  if(manual) next="自分で決めたレベルで出題しています。";
  else if(level>=ConjLevel.MAX[mode]) next="いちばん上のレベルです。";
  else if(earned>level) next=`次の問題から、レベル${earned}になります。`;
  else if(mode==="table") next=`次のレベルまで ${Math.floor(progress*100)}%`;
  else if(Number(quizSettings.supportLevel)===2) next="活用表を出しているあいだは、レベルは上がりません。";
  else{
    const count=ConjLevel.remaining(mode,group,stats.quiz,level,quizEngine.quizMasteryStage);
    if(count) next=`ヒントなしの正解が、あと最短${count}問続くと上がります。`;
  }
  document.getElementById("levelNext").textContent=next;
  document.getElementById("levelDialog").showModal();
}
function initLevelUI(){
  const dialog=document.getElementById("levelDialog");
  document.getElementById("levelBadge").addEventListener("click",openLevelDialog);
  document.getElementById("closeLevelDialog").addEventListener("click",()=>dialog.close());
  document.getElementById("openLevelSettings").addEventListener("click",()=>{dialog.close();openStudySettings("studyLevelTitle");});
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
}
