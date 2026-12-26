// 出題設定（#studyDialog）。範囲・難しさ・モードを1枚で決める。選んだ内容はその場で保存し、
// 変わっていたときだけ、閉じたあとに問題を出し直す。範囲の部品そのものは index.html が持つ。
const STUDY_SAMPLE={itemId:"naku",order:[1,4,0,3,5,2]};   // 空欄の見本に使う語と、空欄にしていく順
let studyMode="table";     // この画面で選んでいるモード。閉じるまで、後ろの問題のモードは変えない
let studyBaseline="";      // 開いたときの設定

// 記録の保存中は出し直せないので、終わるのを待つ。
function whenRecordSaved(run){
  if(window.ConjRecordSaving) setTimeout(()=>whenRecordSaved(run),50);
  else run();
}
function restartQuestions(){
  whenRecordSaved(()=>startSession());
}
function studyDialogOpen(){
  return document.getElementById("studyDialog").open;
}
// 設定が変わったときに呼ぶ。画面を開いているあいだは、出し直しを閉じるときにまとめる。
function studyEdited(){
  if(studyDialogOpen()) syncStudyDialog();
  else restartQuestions();
}
function studySignature(){
  const level=isManualLevel(studyMode) ? levelFor(studyMode,"yogen") : null;
  const detail=studyMode==="type" ? [quizSettings.choiceScope,quizSettings.rowMode] : [];
  return JSON.stringify([studyMode,rangeSelection,teacherRangeCode,level,detail]);
}
function studyGroups(){
  return [...new Set(pool().map(item=>ConjLevel.groupOf(item)))];
}
function setManualLevel(mode,value){
  if(mode==="table"){
    tablePrefs=ConjRange.saveTablePrefs(localStorage,value===null ? {...tablePrefs,mode:"auto"} : {mode:"manual",manualLevel:value});
  }else{
    quizSettings.levels[mode]=value;
    saveQuizSettings();
  }
}

function renderLevelSample(level){
  const box=document.getElementById("levelSample"), item=items.find(entry=>entry.id===STUDY_SAMPLE.itemId);
  const preset=generalLevelPresets[level], forms=item.forms.map(display);
  const blanks=new Set(STUDY_SAMPLE.order.slice(0,blankCount(forms.length,preset.ratio)));
  const kind=document.createElement("span"), cells=document.createElement("span");
  kind.className="level-sample-kind";
  kind.textContent=item.kind;
  kind.style.visibility=preset.hideKind ? "hidden" : "";
  cells.className="level-sample-cells";
  cells.append(...forms.map((form,index)=>{
    const cell=document.createElement("span");
    cell.dataset.blank=String(blanks.has(index));
    cell.textContent=blanks.has(index) ? "" : form;
    return cell;
  }));
  box.replaceChildren(kind,cells);
  box.setAttribute("aria-label",`見本：6マスのうち${blanks.size}マスが空欄${preset.hideKind ? "。活用の種類は表示されません" : ""}`);
}
function syncStudyDialog(){
  if(!studyDialogOpen()) return;
  const mode=studyMode, manual=isManualLevel(mode), groups=studyGroups(), group=groups.includes("yogen") ? "yogen" : "aux";
  const ready=!document.getElementById("quizMode").disabled;
  for(const radio of document.querySelectorAll('input[name="studyMode"]')){
    radio.checked=radio.value===mode;
    radio.disabled=!ready;
  }
  for(const radio of document.querySelectorAll('input[name="levelMode"]')) radio.checked=(radio.value==="manual")===manual;
  document.getElementById("levelManual").hidden=!manual;
  document.getElementById("studyLevelNow").hidden=manual;
  if(manual){
    const level=levelFor(mode,group), slider=document.getElementById("levelSlider");
    slider.max=String(ConjLevel.MAX[mode]);
    slider.value=String(level);
    document.getElementById("levelSliderLabel").textContent=`レベル${level}`;
    document.getElementById("studyLevelNote").textContent=ConjLevel.describe(mode,group);
    document.getElementById("levelSample").hidden=mode!=="table";
    if(mode==="table") renderLevelSample(level);
  }else{
    document.getElementById("studyLevelNow").textContent=`いまは ${groups.map(one=>`${ConjLevel.GROUP_NAMES[one]} レベル${levelFor(mode,one)}`).join("・")}`;
  }
  document.getElementById("typeDetails").hidden=mode!=="type";
  document.getElementById("showExampleRow").hidden=mode!=="table";
  document.getElementById("supportLevelRow").hidden=mode==="table";
}

function openStudySettings(focusId){
  const dialog=document.getElementById("studyDialog"), body=dialog.querySelector(".study-body");
  if(!dialog.open){
    if(selected) commitEditor(false);
    studyMode=document.getElementById("quizMode").value;
    setRangeMessage("");
    syncRangeUI();
    if(teacherRangeCode) document.getElementById("teacherRangeDetails").open=true;
    if(quizSettings.choiceScope!=="auto" || quizSettings.rowMode!=="auto") document.getElementById("typeDetails").open=true;
    dialog.showModal();
    syncStudyDialog();
    studyBaseline=studySignature();
    body.scrollTop=0;
  }
  const target=focusId && document.getElementById(focusId);
  if(!target) return;
  for(let details=target.closest("details");details;details=details.parentElement.closest("details")) details.open=true;
  target.scrollIntoView({block:"start"});
  target.focus({preventScroll:true});
}
function initStudyUI(){
  const dialog=document.getElementById("studyDialog");
  document.getElementById("rangeChip").addEventListener("click",()=>openStudySettings());
  document.getElementById("closeStudy").addEventListener("click",()=>dialog.close());
  document.getElementById("startStudy").addEventListener("click",()=>{
    // 結果を見ているときや、種類をしぼった練習の途中なら、何も変えていなくても、いつもの出題を始める。
    if(resultOpen() || session.itemIds) studyBaseline="";
    dialog.close();
  });
  // 外側を押したときだけ閉じる。欄の文字をなぞって外側で離したときも、click は dialog に届く。
  let pressedOutside=false;
  dialog.addEventListener("pointerdown",event=>{pressedOutside=event.target===dialog;});
  dialog.addEventListener("click",event=>{if(event.target===dialog && pressedOutside)dialog.close();});
  dialog.addEventListener("close",()=>{
    if(studySignature()===studyBaseline) return;
    const mode=studyMode;
    // 閉じるとボタンへ戻る。そのままだと最初の空欄が開かず、Enter で出題設定がまた開く。
    document.activeElement?.blur?.();
    whenRecordSaved(()=>{
      if(document.getElementById("quizMode").value!==mode) applyQuizMode(mode);
      restartQuestions();
    });
  });
  for(const radio of document.querySelectorAll('input[name="studyMode"]')) radio.addEventListener("change",()=>{
    studyMode=radio.value;
    syncStudyDialog();
  });
  for(const radio of document.querySelectorAll('input[name="levelMode"]')) radio.addEventListener("change",()=>{
    // 自分で決めるときは、いまのレベルから動かす。
    const group=studyGroups().includes("yogen") ? "yogen" : "aux";
    setManualLevel(studyMode,radio.value==="manual" ? levelFor(studyMode,group) : null);
    updateLevelUI();
  });
  document.getElementById("levelSlider").addEventListener("input",event=>{
    setManualLevel(studyMode,Number(event.target.value));
    updateLevelUI();
  });
}
