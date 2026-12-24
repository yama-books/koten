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
function previousTableLevels(){
  const level=ConjRange.autoTableLevel(stats.slots,selectableSlotKeys());
  return {table:Object.fromEntries(pool().map(item=>[ConjLevel.groupOf(item),level]))};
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
  if(mode==="table") return tablePrefs.mode==="manual";
  return mode==="type" && (quizSettings.choiceScope!=="auto" || quizSettings.rowMode!=="auto");
}
function levelFor(mode,group){
  if(mode==="table" && isManualLevel(mode)) return tablePrefs.manualLevel;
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
  badge.textContent=!manual ? `${ConjLevel.GROUP_NAMES[group]} レベル${level}`
    : mode==="table" ? `レベル${level}（固定）` : "自分で設定";
}

function openLevelDialog(){
  const subject=levelSubject();
  if(!subject) return;
  const {mode,group}=subject, level=levelFor(mode,group), manual=isManualLevel(mode), top=level>=ConjLevel.MAX[mode];
  // 「活用の種類」を自分で設定しているときは、段と設定が一致しないので「いまここ」を付けない。
  const here=manual && mode!=="table" ? null : level;
  document.getElementById("levelTitle").textContent=`${ConjLevel.MODE_NAMES[mode]}（${ConjLevel.GROUP_NAMES[group]}）のレベル`;
  document.getElementById("levelSteps").replaceChildren(...ConjLevel.steps(mode,group).map((step,index)=>{
    const row=document.createElement("li"), name=document.createElement("span"), text=document.createElement("span");
    name.className="stage-badge";
    name.dataset.level=levelColor(mode,index+1);
    name.textContent=`レベル${index+1}`;
    text.className="level-step";
    text.textContent=step;
    row.append(name,text);
    if(index+1===here){
      const mark=document.createElement("strong");
      mark.className="level-here";
      mark.textContent="いまここ";
      row.setAttribute("aria-current","step");
      row.append(mark);
    }
    return row;
  }));
  const tableAlwaysShown=mode!=="table" && Number(quizSettings.supportLevel)===2;
  const progress=mode==="table" && !manual ? ConjLevel.tableProgress(tableMasteryFor(group),level) : null;
  document.getElementById("levelProgressRow").hidden=progress===null;
  if(progress!==null){
    document.getElementById("levelProgress").value=progress;
    document.getElementById("levelProgressText").textContent=`${Math.floor(progress*100)}%`;
  }
  let note="";
  if(manual) note="いまは、自分で決めたレベルで出題しています。「設定」の「難しさ」でおまかせに戻すと、成績に合わせて上がります。";
  else if(top) note="いちばん上のレベルです。";
  else if(tableAlwaysShown) note="活用表を出しているあいだは、レベルは上がりません。";
  else if(mode==="table") note="いろいろな語のマスに正解すると上がります。";
  else{
    const count=ConjLevel.remaining(mode,group,stats.quiz,level,quizEngine.quizMasteryStage);
    if(count) note=`ヒントなしの正解が、あと最短${count}問続くと上がります。`;
  }
  document.getElementById("levelNote").textContent=`${note}${manual ? "" : "一度上がったレベルは下がりません。"}`;
  document.getElementById("levelDialog").showModal();
}
function initLevelUI(){
  const dialog=document.getElementById("levelDialog");
  document.getElementById("levelBadge").addEventListener("click",openLevelDialog);
  document.getElementById("closeLevelDialog").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
}
