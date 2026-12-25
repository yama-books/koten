// 学習のレベルを画面につなぐ。決まりは conj-level.js、記録と描画は index.html と conj-quiz-ui.js が持つ。
let activeLevels=null;     // いま出題に使っているレベル
let reachedLevels=null;    // これまでに達したレベル。保存できない端末でも、開いているあいだは保つ
let questionLevel=null;    // 出ている活用表の問題を作ったレベル。解いている途中では変えない
let seenLevels=null;       // この10問のあいだに計算したレベル。まだ出題には使わない
let earnedLevels=new Set();// この10問で、自分の解答によって上がったもの（"type:yogen"）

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
// 到達レベルを、記録から計算した高さまで上げて、出題に使う。上がったものを返す。
function raiseLevels(){
  const stored=ConjLevel.load(localStorage);
  let reached=stored && reachedLevels ? ConjLevel.raise(stored,reachedLevels).reached : stored || reachedLevels;
  const first=!reached;
  if(first) reached=ConjLevel.raise(null,previousTableLevels()).reached;
  const next=ConjLevel.raise(reached,ConjLevel.raise(seenLevels,computeLevels()).reached);
  activeLevels=next.reached;
  seenLevels=null;
  // 記録と判別の部品がそろうまでは、計算した値を使うだけで、到達したことにはしない。
  if(window.ConjRecordReady!==true || !quizEngine) return [];
  reachedLevels=next.reached;
  ConjLevel.save(localStorage,reachedLevels);
  return first ? [] : next.ups;
}
// 10問の途中では、上がる条件を満たしても出題のレベルを変えない。自分の解答で上がった分だけを覚えておく。
function noteLevels(own){
  const next=ConjLevel.raise(seenLevels || activeLevels,computeLevels());
  if(own) for(const {mode,group} of next.ups) earnedLevels.add(`${mode}:${group}`);
  seenLevels=next.reached;
}
// 上げたうえで、知らせるものを返す。自分で決めているモードは知らせない。
// 比べる相手は、この画面で使っていたレベル（保存した値は、別のタブが先に上げていることがある）。
function raiseEarnedLevels(){
  const earned=earnedLevels, before=activeLevels;
  earnedLevels=new Set();
  raiseLevels();
  return ConjLevel.raise(before,activeLevels).ups.filter(up=>earned.has(`${up.mode}:${up.group}`) && !isManualLevel(up.mode));
}
function forgetLevels(){
  reachedLevels=seenLevels=null;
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

// いちばん下といちばん上が端の色になるように、7色へ割り当てる。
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

// 階段の図。達した段に色を付け、いまの段に猫と「いまここ」、次の段には進み具合（0〜1）の分だけ色を付ける。
function renderLevelSteps(list,mode,level,progress=null){
  list.replaceChildren(...Array.from({length:ConjLevel.MAX[mode]},(_,index)=>{
    const step=index+1, row=document.createElement("li"), bar=document.createElement("span"), name=document.createElement("span");
    row.dataset.level=levelColor(mode,step);
    row.dataset.reached=String(step<=level);
    row.style.setProperty("--rise",String(index/(ConjLevel.MAX[mode]-1)));
    if(step===level){
      const mark=document.createElement("strong"), cat=document.createElement("img");
      mark.className="level-here";
      mark.textContent="いまここ";
      cat.className="level-cat";
      cat.src="./img/record-cat.webp";
      cat.alt="";
      row.setAttribute("aria-current","step");
      row.append(mark,cat);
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
  const earned=manual ? level : ConjLevel.raise(seenLevels || activeLevels,computeLevels()).reached[mode][group];
  const progress=mode==="table" && !manual ? ConjLevel.tableProgress(tableMasteryFor(group),level) : null;
  document.getElementById("levelTitle").textContent=`${ConjLevel.MODE_NAMES[mode]}（${ConjLevel.GROUP_NAMES[group]}） レベル${level}`;
  renderLevelSteps(document.getElementById("levelSteps"),mode,level,progress);
  const custom=mode==="type" && (quizSettings.choiceScope!=="auto" || quizSettings.rowMode!=="auto");
  document.getElementById("levelDescription").textContent=custom ? "選択肢と動詞の行は、自分で決めた内容で出題しています。" : ConjLevel.describe(mode,group);
  let next="";
  if(manual) next="自分で決めたレベルで出題しています。";
  else if(level>=ConjLevel.MAX[mode]) next="いちばん上のレベルです。";
  else if(earned>level) next=`次の10問から、レベル${earned}になります。`;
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

// ===== 10問の区切り =====
const MISSED_SHOWN=5;      // 結果に、初めから出すまちがいの数
let session=null;
let sessionNoticeTimer=0;

function startSession(options={}){
  if(window.ConjRecordSaving) return;
  const ups=raiseEarnedLevels();
  hideResult();
  session=ConjSession.create({mode:document.getElementById("quizMode").value,...options});
  updateRangeChip();
  drawQuestion();
  announceLevels(ups);
}
function resultOpen(){
  return !document.getElementById("sessionResult").hidden;
}
// 出してよい語。しぼって練習しているときはその語だけ、ふだんは選んだ範囲。先生の範囲は、どちらでも守る。
function sessionAllowsItem(item){
  if(!session?.itemIds) return rangeAllowsItem(item);
  return session.itemIds.includes(item?.id) && (!teacherRangeCode || rangeAllowsItem(item));
}
// 採点と記録の保存のあとに、1問につき1回呼ぶ。
function noteResult(result){
  session=ConjSession.record(session,result);
  noteLevels(true);
  updateSessionProgress();
}
// 記録の取り込み・同期・消去のあと。10問の途中なら、レベルは次の10問から変える。
function absorbRecords(){
  const erased=!reachedLevels;
  if(erased || !session?.results.length || resultOpen()) raiseLevels();
  else noteLevels(false);
  if(erased && session && !resultOpen()){
    earnedLevels.clear();
    session={...session,results:[],cards:[]};
    updateSessionProgress();
  }
}
function updateSessionProgress(){
  const box=document.getElementById("sessionProgress"), count=document.getElementById("sessionCount"), done=session.results.length;
  const position=ConjSession.position(session,answered);
  box.hidden=count.hidden=!current;
  box.style.setProperty("--done",String(done/session.size));
  count.textContent=`${position} / ${session.size}`;
  count.setAttribute("aria-label",`${session.size}問中${position}問目`);
  document.getElementById("next").textContent=ConjSession.isDone(session) ? "結果を見る" : "次の問題";
}

function hideSessionNotice(){
  clearTimeout(sessionNoticeTimer);
  document.getElementById("sessionNotice").hidden=true;
}
// 「。」と「：」の後でだけ折り返す。
function phrases(text){
  return text.match(/[^。：]+[。：]?/g).map(part=>{
    const phrase=document.createElement("span");
    phrase.className="session-phrase";
    phrase.textContent=part;
    return phrase;
  });
}
function showSessionNotice(text,{error=false}={}){
  const notice=document.getElementById("sessionNotice");
  clearTimeout(sessionNoticeTimer);
  notice.dataset.error=String(error);
  notice.hidden=false;
  notice.replaceChildren(...phrases(text));
  if(!error) sessionNoticeTimer=setTimeout(hideSessionNotice,4000);
}
function levelUpText(up){
  return `${ConjLevel.GROUP_NAMES[up.group]}がレベル${up.to}に上がりました`;
}
function announceLevels(ups){
  if(ups.length) showSessionNotice(ups.map(up=>`${ConjLevel.MODE_NAMES[up.mode]}：${levelUpText(up)}`).join("、"));
}

// 「次の問題」や「結果を見る」を押すと、同じ場所に別のボタンが出る。二度押しの2回目でそれを押さないよう、
// 入れ替わった直後に同じ場所を押したものは受け取らない。別の場所を押すか、入力すれば、すぐに解ける。
const SAME_PRESS_MS=500, SAME_PRESS_PX=24;
let lastPress=null, swapPress=null;
function noteScreenSwap(){
  swapPress=lastPress;
}
function initSamePressGuard(){
  document.addEventListener("click",event=>{
    if(!event.detail) return;      // キーボードから
    const press={x:event.clientX,y:event.clientY,at:event.timeStamp};
    if(swapPress && press.at-swapPress.at<SAME_PRESS_MS && Math.hypot(press.x-swapPress.x,press.y-swapPress.y)<SAME_PRESS_PX){
      swapPress.at=press.at;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    swapPress=null;
    lastPress=press;
  },true);
  for(const type of ["keydown","input"]) document.addEventListener(type,()=>{swapPress=null;},true);
}

function hideResult(){
  document.getElementById("sessionResult").hidden=true;
  document.querySelector("main.card").hidden=false;
}
function showResult(){
  noteScreenSwap();
  const summary=ConjSession.summary(session), ups=raiseEarnedLevels();
  const section=document.getElementById("sessionResult");
  hideSessionNotice();
  updateLevelUI();
  renderResultScore(summary);
  renderResultGrid(summary);
  renderResultLevels(ups);
  renderResultMissed(summary.missed);
  renderResultGain();
  renderLowerLevel(summary,ups);
  document.getElementById("nextSession").textContent=session.itemIds ? "もう10問" : "次の10問へ";
  document.getElementById("normalSession").hidden=!session.itemIds;
  document.querySelector("main.card").hidden=true;
  section.hidden=false;
  window.scrollTo({top:0});
  document.getElementById("sessionResultTitle").focus({preventScroll:true});
  window.ConjMotion.enter(section,"forward");
}
function renderResultScore({graded,correct,cells,revealed,perfect}){
  const table=session.mode==="table", score=document.getElementById("resultScore"), number=document.createElement("strong");
  document.getElementById("sessionResultTitle").textContent=`${session.size}問の結果`;
  document.getElementById("resultPerfect").hidden=!perfect;
  number.textContent=graded ? String(table ? cells.correct : correct) : "—";
  score.replaceChildren(number,...(graded ? [table ? ` / ${cells.total}マス 正解` : ` / ${graded}問 正解`] : []));
  const notes=[];
  if(table && graded) notes.push(`全部できた表 ${correct} / ${graded}`);
  if(revealed) notes.push(`答えを見た ${revealed}問`);
  document.getElementById("resultNotes").textContent=notes.join("・");
}
// 活用表の1マスを1つの□にして並べる。縦の1列が1問。
function renderResultGrid({graded,cells}){
  const grid=document.getElementById("resultGrid");
  grid.hidden=session.mode!=="table" || !graded;
  grid.setAttribute("aria-label",`1問が縦1列。${cells.total}マス中${cells.correct}マス正解`);
  grid.replaceChildren(...session.results.map(({marks=[]})=>{
    const column=document.createElement("span");
    column.append(...marks.map(mark=>{
      const cell=document.createElement("i");
      cell.dataset.mark=mark;
      return cell;
    }));
    return column;
  }));
}
function renderResultLevels(ups){
  const box=document.getElementById("resultLevelUp");
  box.hidden=!ups.length;
  box.replaceChildren(...ups.flatMap(up=>{
    const title=document.createElement("strong"), note=document.createElement("span");
    title.textContent=levelUpText(up);
    note.append(...phrases(ConjLevel.describeUp(up)));
    return [title,note];
  }));
}
function renderResultMissed(missed){
  const more=document.getElementById("resultMore"), rest=missed.length-MISSED_SHOWN, retry=document.getElementById("retryMissed");
  document.getElementById("resultMissed").hidden=!missed.length;
  document.getElementById("resultMissedList").replaceChildren(...missed.map(({heading,misses},index)=>{
    const row=document.createElement("li"), word=document.createElement("strong"), answers=document.createElement("span");
    row.hidden=index>=MISSED_SHOWN;
    word.textContent=heading;
    answers.append(...misses.flatMap(({label,answer},at)=>{
      const right=document.createElement("b");
      right.textContent=answer;
      return [`${at ? "・" : ""}${label} `,right];
    }));
    row.append(word,answers);
    return row;
  }));
  more.hidden=rest<=0;
  more.textContent=`ほか${rest}件`;
  retry.hidden=!missed.length;
  retry.textContent=`まちがえた${missed.length}問をもう一度`;
}
function renderResultGain(){
  const {graded,points}=ConjSession.summary(session), parts=[];
  if(graded) parts.push(`今回のポイント ${points}`);
  if(session.cards.length) parts.push(`札 ${session.cards.length}枚`);
  document.getElementById("resultGain").hidden=!parts.length;
  document.getElementById("resultGainText").textContent=parts.join("・");
}
// 半分に届かなかったとき、1つ下のレベルを勧める。用言と助動詞でレベルが違うときは、低いほうより1つ下にする
// （自分で決めるレベルは両方に効くので、どちらも上がらないようにする）。
function renderLowerLevel({low},ups){
  const button=document.getElementById("lowerLevel");
  const level=Math.min(...session.results.filter(result=>!result.revealed).map(result=>result.level))-1;
  button.hidden=!low || !!ups.length || level<1;
  button.dataset.lowerTo=String(level);
  button.textContent=`レベル${level}に下げて次の10問`;
}
function initSessionUI(){
  initSamePressGuard();
  // カードは採点のあとで届く。10問目の分は、結果を開いたあとになることがある。
  window.addEventListener("koten:conj-card",event=>{
    session=ConjSession.addCard(session,event.detail.id);
    if(resultOpen()) renderResultGain();
  });
  const on=(id,run)=>document.getElementById(id).addEventListener("click",run);
  on("nextSession",()=>startSession(session.itemIds ? {kind:"weak",...practiceScope()} : {}));
  on("normalSession",()=>whenRecordSaved(()=>{
    if(session.returnTo) applyQuizMode(session.returnTo);
    startSession();
  }));
  on("retryMissed",()=>startSession({kind:"retry",queue:ConjSession.summary(session).missed,...practiceScope()}));
  on("resultRecord",enterRecord);
  on("resultMore",event=>{
    const hidden=document.querySelectorAll("#resultMissedList li[hidden]");
    hidden.forEach(row=>{row.hidden=false;});
    event.target.hidden=true;
    hidden[0].tabIndex=-1;
    hidden[0].focus();
  });
  on("lowerLevel",event=>{
    setManualLevel(session.mode,Number(event.target.dataset.lowerTo));
    startSession(practiceScope());
  });
}

// ===== 記録から練習へ =====
const PRACTICE_MIN=5;      // 判別で練習するのに要る、ちがう例文の数

// いまの練習で出す語と名前。やり直しや「もう10問」に引き継ぐ。
function practiceScope(){
  return {itemIds:session.itemIds,label:session.label,returnTo:session.returnTo};
}
function updateRangeChip(){
  const chip=document.getElementById("rangeChip");
  chip.querySelector("span").textContent=session?.itemIds ? session.label
    : "出題："+(teacherRangeCode ? "先生指定" : ConjRange.presetLabel(rangeSelection));
  chip.dataset.teacher=String(!!teacherRangeCode);
}
function ringName(ring){
  const {pos}=ring.exampleItems[0];
  if(pos==="aux") return ring.label+(ring.note ? `（${ring.note}）` : "");
  return pos==="verb" ? ring.label : `${ring.label}活用`;
}
// 先生の範囲を使っているあいだは、その中の語だけ。
// 判別の例文には、活用表の問題にない語（着る など）もあるので、同じ種類なら加える。
function practiceIds(ring){
  const {pos,kind}=ring.exampleItems[0], known=new Set(items.map(item=>item.id));
  const others=pos==="aux" ? [] : quizRecords.filter(entry=>!known.has(entry.itemId)).map(entry=>entry.tableItem)
    .filter(item=>item?.pos===pos && broadKind(item.kind)===broadKind(kind));
  return [...ring.exampleItems,...others].filter(item=>!teacherRangeCode || rangeAllowsItem(item)).map(item=>item.id);
}
// 4つの品詞のうち、正答率がいちばん低い種類。まちがいのない種類と、解いた数の少ない種類は、すすめない。
// 円の枠（習熟度）は語の多い種類ほど低く出るので、ここでは使わない。
function weakestRing(){
  const byItem=itemRecordTotals();
  const measured=["verb","adj","adjv","aux"].flatMap(pos=>kindRings(pos,byItem)).filter(ring=>ring.n>=MIN_WEAK_ATTEMPTS);
  if(measured.length<2) return null;
  return measured.filter(ring=>ring.c<ring.n && practiceIds(ring).length).sort((a,b)=>a.c/a.n-b.c/b.n || a.value-b.value)[0] ?? null;
}
// 1つの種類だけを出しても練習になるモードか。「活用の種類」は答えがいつも同じで、終止形も語が1つなら同じになる。
function modeFitsPractice(mode,itemIds){
  if(mode==="table") return true;
  if(mode==="type") return false;
  const itemId=entry=>(items.find(item=>item.id===entry.itemId) || entry.tableItem)?.id;
  const eligible=quizRecords.filter(entry=>quizEngine.isPublicQuizEligible(entry,mode) && itemIds.includes(itemId(entry)));
  const entries=eligible.length ? eligible : quizMasterPractice[mode].filter(entry=>itemIds.includes(itemId(entry)));
  return entries.length>=PRACTICE_MIN && (mode!=="lemma" || new Set(entries.map(itemId)).size>1);
}
function practiceKind(ring,prefix){
  const itemIds=practiceIds(ring);
  whenRecordSaved(()=>{
    const returnTo=session.returnTo ?? document.getElementById("quizMode").value, fits=modeFitsPractice(returnTo,itemIds);
    applyQuizMode(fits ? returnTo : "table");
    closeRecord();
    document.activeElement?.blur?.();
    startSession({kind:"weak",itemIds,label:`${prefix}：${ringName(ring)}`,returnTo});
    if(!fits && document.getElementById("sessionNotice").hidden) showSessionNotice("この練習は、活用表で出します。");
    window.scrollTo({top:0});
    window.ConjMotion.enter(document.querySelector(".wrap"),"forward");
  });
}
// 文の中では、助動詞に「」を付ける（「苦手なる」と読めてしまうため）。
function ringQuoted(ring){
  return ring.exampleItems[0].pos==="aux" ? `「${ringName(ring)}」` : ringName(ring);
}
function renderRecordPractice(){
  const button=document.getElementById("practiceWeak"), ring=weakestRing();
  button.hidden=!ring;
  if(ring) button.textContent=`苦手な${ringQuoted(ring)}を10問練習`;
  button.onclick=()=>practiceKind(ring,"苦手");
}
function offerPractice(ring){
  const button=document.getElementById("practiceKind");
  button.hidden=!practiceIds(ring).length;
  button.textContent=`${ringQuoted(ring)}を10問練習`;
  button.onclick=()=>practiceKind(ring,"練習");
}
function renderRecordLevels(){
  const modes=Object.keys(ConjLevel.MODE_NAMES);
  document.querySelector("#recordLevels tbody").replaceChildren(...modes.map(mode=>{
    const row=document.createElement("tr"), name=document.createElement("th");
    name.scope="row";
    name.textContent=ConjLevel.MODE_NAMES[mode];
    row.append(name,...["yogen","aux"].map(group=>{
      const cell=document.createElement("td");
      cell.textContent=String(activeLevels[mode][group]);
      return cell;
    }));
    return row;
  }));
  document.getElementById("recordLevelsNote").hidden=!modes.some(isManualLevel);
}
