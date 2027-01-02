// Thin bridge to the classic index.html state, renderer and record storage.
let quizEngine=null, quizAdapter=null, quizState=null, quizRecords=[], quizMaster=[], quizChoices=[];
let quizLoadFailed=false, quizRowChoices=[];
let quizMasterPractice={form:[],type:[],lemma:[]}, quizAutoScrolled=false, quizResolveItemId=null;
const quizSettings={choiceScope:'auto',supportLevel:0,rowMode:'auto',levels:{form:null,type:null,lemma:null}};
function isIdentificationMode(){return document.getElementById('quizMode').value!=='table';}

// 判別の用例。問題バンクと、活用表用に集めた用例のうち判別でも答えが1つに決まるもの。片方が読めなくても、もう片方は出す。
async function collectQuizRecords(){
  const [bank,drill]=await Promise.allSettled([
    quizAdapter.loadQuizRecords(items),
    fetch('./data/drill-quiz-eligibility.json').then(response=>{if(!response.ok)throw new Error('drill eligibility unavailable');return response.json();})
      .then(list=>quizAdapter.resolveDrillRecords(list,[...auxExampleData.records,...wordExampleData.records],items))
  ]);
  return [bank,drill].flatMap(result=>result.status==='fulfilled'?result.value:[]);
}

async function initQuizUI(){
  try{
    [quizEngine,quizAdapter]=await Promise.all([import('./conj-quiz-engine.mjs?v=20261226-six'),import('./conj-quiz-adapter.mjs?v=20261226-six')]);
    stats.quiz=quizAdapter.normalizeHistory(stats.quiz);
    quizMaster=quizAdapter.masterFromItems(items);
    const optionalRecords=async url=>{try{const response=await fetch(url);return response.ok?(await response.json()).records||[]:[];}catch(_error){return[];}};
    const [publicAdjvRecords,records]=await Promise.all([
      optionalRecords('./data/adjectival-noun-public-examples.json'),collectQuizRecords()
    ]);
    renderSourceCredits([...sourceCreditArgs.publicRecords,...publicAdjvRecords],sourceCreditArgs.chj);
    quizMasterPractice=quizAdapter.buildMasterPractice(items,{publicAdjvRecords,auxExampleRecords:auxExampleData.records});
    quizRecords=records;
    // 「難」の解説は、同じ用例を載せるカードでも使う。
    const hardNotes=new Map(records.filter(r=>r.hardNote).map(r=>[r.exampleId,r.hardNote]));
    for(const item of items)for(const example of item.auxExamples||[]){
      const note=hardNotes.get('drill:'+example.id);
      if(note)example.hardNote=note;
    }
    if(quizRecords.length) refreshSourceCredits();
    // Name each example's drill item, then move old answers into the running totals once.
    const itemIds=new Map([...quizMasterPractice.form,...quizMasterPractice.type,...quizMasterPractice.lemma,...quizRecords].map(e=>[e.exampleId,e.itemId]));
    quizResolveItemId=exampleId=>itemIds.get(exampleId)??null;
    const pending=!stats.quiz?.totals;
    stats.quiz=quizAdapter.normalizeHistory(stats.quiz,{resolveItemId:quizResolveItemId});
    // Unmigrated quiz totals are normalized in memory. The first answer records
    // only its increment, so old aggregates are never counted a second time.
    if(pending) updateScore();
    updateScore();
    try{
      const saved=JSON.parse(localStorage.getItem('conjQuizPreferences')||'{}');
      if(['auto','near','part_of_speech','cross_pos','all'].includes(saved.choiceScope)) quizSettings.choiceScope=saved.choiceScope;
      if([0,1,2].includes(saved.supportLevel)) quizSettings.supportLevel=saved.supportLevel===2?2:0;
      // 行の「入力」は廃止した。以前に保存した「入力」は「選んで答える」として扱う。
      for(const mode of Object.keys(quizSettings.levels)){
        const level=saved.levels?.[mode];
        if(Number.isInteger(level)&&level>=1&&level<=ConjLevel.MAX[mode]) quizSettings.levels[mode]=level;
      }
      if(['auto','omitted','select','input'].includes(saved.rowMode)) quizSettings.rowMode=saved.rowMode==='input'?'select':saved.rowMode;
    }catch(_error){}
  }catch(_error){quizLoadFailed=true;}
  for(const id of ['choiceScope','rowMode']) document.getElementById(id).value=quizSettings[id];
  document.getElementById('supportLevel').checked=quizSettings.supportLevel===2;
  document.getElementById('quizMode').disabled=false;
  initQuizLemmaInput();
  document.getElementById('closeQuizTable').addEventListener('click',()=>document.getElementById('quizTableDialog').close());
  const shortcut=document.getElementById('openQuizModes');shortcut.hidden=false;
  shortcut.addEventListener('click',()=>openStudySettings());
  document.querySelectorAll('[data-quiz-mode]').forEach(button=>{
    button.disabled=false;
    button.addEventListener('click',()=>{
      const mode=button.dataset.quizMode;
      if(document.getElementById('quizMode').value===mode)return;
      whenRecordSaved(()=>{applyQuizMode(mode);restartQuestions();});
    });
  });
  for(const id of ['choiceScope','rowMode']) document.getElementById(id).addEventListener('change',event=>{
    quizSettings[id]=event.target.value;
    saveQuizSettings();
    studyEdited();
  });
  document.getElementById('supportLevel').addEventListener('change',event=>{
    quizSettings.supportLevel=event.target.checked?2:0;
    saveQuizSettings();
    applySupportLevel();
  });
  syncStudyDialog();
}
function saveQuizSettings(){
  try{localStorage.setItem('conjQuizPreferences',JSON.stringify(quizSettings));}catch(_error){}
}
// モードの表示だけを変える。問題は出し直さない。
function applyQuizMode(mode){
  document.getElementById('quizMode').value=mode;
  document.getElementById('openQuizModes').textContent={table:'活用表 ▾',form:'活用形 ▾',type:'活用の種類 ▾',lemma:'終止形 ▾'}[mode];
  document.querySelectorAll('[data-quiz-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.quizMode===mode)));
  closeEditor(false);
}
// 「活用表をいつも出す」は、解いている問題にもすぐ効く。一度見た表は、ヒントを使ったものとして残す。
function applySupportLevel(){
  if(!quizState || quizState.answered) return;
  const level=quizSettings.supportLevel;
  quizState={...quizState,initialSupportLevel:level,hintLevel:level,maxHintLevel:Math.max(quizState.maxHintLevel,level)};
  renderQuizUI();
}

function quizEntryMatchesRange(entry){
  const item=items.find(candidate=>candidate.id===entry?.itemId) || entry?.tableItem || null;
  return sessionAllowsItem(item);
}

function nextQuizQuestion(){
  const mode=document.getElementById('quizMode').value;
  const inRange=quizRecords.filter(e=>quizEngine?.isPublicQuizEligible(e,mode) && quizEntryMatchesRange(e));
  const levels={yogen:levelFor(mode,'yogen'),aux:levelFor(mode,'aux')}, levelOf=e=>levels[ConjLevel.groupOf(e)];
  const eligible=quizEngine?quizEngine.stageExamples(inRange,{quizMode:mode,levelOf}):[];
  const previous=quizState?.example;
  const entry=ConjSession.nextEntry(session);
  const ex=entry?entry.example:eligible.length
    ? quizEngine.pickQuestion(eligible,{quizMode:mode,attentionWeight:.65,weightOf:quizEngine.levelWeight(eligible,{quizMode:mode,levelOf}),lastExampleId:previous?.exampleId})
    : quizAdapter?.pickMasterPractice(quizMasterPractice[mode].filter(quizEntryMatchesRange),previous?.origin==='master'?previous.itemId:null);
  if(!ex){
    current=null;quizState=null;answered=false;answers={};blankSlots=new Set();
    renderQuizUI();return;
  }
  current={...ex.tableItem};answers={};selected=null;answered=false;blankSlots=new Set();
  questionLevel=null;
  const masteryStage=levelFor(mode,ConjLevel.groupOf(ex))-1;
  const autoChoices=quizSettings.choiceScope==='auto';
  const resolvedScope=autoChoices?quizEngine.scopeForMasteryStage(masteryStage):quizSettings.choiceScope;
  const resolvedRowMode=quizEngine.rowModeForMasteryStage(masteryStage,quizSettings.rowMode);
  quizState=quizEngine.createQuizState({example:ex,quizMode:mode,...quizSettings,choiceScope:resolvedScope,rowMode:resolvedRowMode});
  quizState.rowSetting=quizSettings.rowMode;
  quizState.shortLabels=mode==='type' && masteryStage>=3;
  quizState.masteryStage=masteryStage;
  quizRowChoices=[];
  const tableDialog=document.getElementById('quizTableDialog');if(tableDialog.open)tableDialog.close();
  document.getElementById('quizChoices').scrollTop=0;
  if(quizAutoScrolled){quizAutoScrolled=false;window.scrollTo({top:0});}
  quizChoices=mode==='lemma'?[]:mode==='form'?quizEngine.buildFormChoices({level:masteryStage+1,example:ex}):quizEngine.buildTypeChoices({example:ex,masterEntries:quizMaster,scope:quizState.choiceScope,level:autoChoices?masteryStage+1:null});
  quizRowChoices=mode==='type'?quizEngine.buildRowChoicesForTypes(quizMaster,quizChoices):[];
  render();
}

function applyQuizTableMask(){
  const panel=document.getElementById('tablePanel');
  if(!quizState || !isIdentificationMode()){
    delete panel.dataset.support;
    panel.querySelectorAll('.quiz-masked,.quiz-answer,.quiz-lemma-terminal-answer,.quiz-lemma-example-form,.quiz-form-reason-row').forEach(e=>e.classList.remove('quiz-masked','quiz-answer','quiz-lemma-terminal-answer','quiz-lemma-example-form','quiz-form-reason-row'));
    panel.querySelectorAll('.quiz-example-form-bubble').forEach(e=>e.remove());
    panel.querySelectorAll('[aria-hidden]').forEach(e=>{if(e.matches('td>*'))e.removeAttribute('aria-hidden');});
    return;
  }
  const level=quizState.answered?2:quizState.hintLevel;
  panel.dataset.support=quizState.answered?'answered':['hidden','partial','full'][level];
  const mask=quizEngine.buildHintMask({quizMode:quizState.quizMode,hintLevel:level,example:quizState.example,tableRows:current.forms.map(display),answerRevealed:quizState.answered,masteryStage:quizState.masteryStage});
  document.querySelectorAll('#formBody > tr').forEach((tr,i)=>{
    const hidden=!mask.visibleIndexes.includes(i);
    tr.classList.toggle('quiz-masked',hidden);
    tr.classList.toggle('quiz-answer',quizState.quizMode!=='lemma' && quizState.answered && names[i]===quizState.example.form);
    tr.classList.toggle('quiz-lemma-terminal-answer',quizState.quizMode==='lemma' && quizState.answered && names[i]==='終止形');
    // The terminal row alone stays yellow. The sentence's actual inflection is identified
    // independently by a small, out-of-flow label attached to its row heading.
    const open=!!quizState.example.formCandidates?.includes(names[i]);
    const exampleForm=quizState.quizMode==='lemma' && quizState.answered && (open || names[i]===quizState.example.form);
    tr.classList.toggle('quiz-lemma-example-form',exampleForm);
    // 活用形の問いでは、正解の行の横に、その活用形になる理由を短く出す（文は採点結果の下に出す）。
    const reasonTag=quizState.quizMode==='form' && quizState.answered && names[i]===quizState.example.form ? quizState.example.formReasonTag : '';
    tr.classList.toggle('quiz-form-reason-row',!!reasonTag);
    const heading=tr.querySelector('th.label');
    const existing=heading?.querySelector('.quiz-example-form-bubble');
    if((exampleForm || reasonTag) && heading && !existing){
      const bubble=document.createElement('span');
      bubble.className='quiz-example-form-bubble';
      if(reasonTag)bubble.setAttribute('aria-hidden','true');else bubble.setAttribute('role','note');
      const body=document.createElement('span');
      body.className='quiz-example-form-bubble-body';
      const {hardNote}=quizState.example;
      // 縦の列を右から左へ並べる（CSS の row-reverse）。二説あるときは活用形ごとの短い説明を入れる。
      const labels=reasonTag?reasonTag.split(' '):hardNote?.labels?.[names[i]];
      bubble.classList.toggle('is-labelled',!!labels);
      bubble.classList.toggle('is-reason',!!reasonTag);
      for(const line of labels||[open?'どちらか':'例文はこれ']){
        const text=document.createElement('span');
        text.className='quiz-example-form-bubble-text';
        text.textContent=line;
        body.append(text);
      }
      bubble.append(body);
      if(hardNote)bubble.append(hardBadge());
      heading.append(bubble);
    }else if(!exampleForm && !reasonTag){
      existing?.remove();
    }
    tr.querySelectorAll('td>*').forEach(e=>hidden?e.setAttribute('aria-hidden','true'):e.removeAttribute('aria-hidden'));
  });
  // Table title/column headings are never the answer type, and the correct row is
  // only highlighted after grading. Preserve this DOM across hint transitions.
  document.getElementById('trackHeads').setAttribute('aria-hidden','true');
}

function hardBadge(){
  const badge=document.createElement('span');
  badge.className='hard-badge';
  badge.textContent='難';
  return badge;
}
// 活用形の説明が分かれる用例や紛れやすい用例は、答え合わせのあとに「難」の印と解説を出す。
function renderHardNote(){
  const box=document.getElementById('quizHardNote');
  const {hardNote,formCandidates,form,originalTarget}=(isIdentificationMode()&&quizState?.answered&&quizState.example)||{};
  box.hidden=!hardNote;
  box.replaceChildren();
  if(!hardNote)return;
  const head=document.createElement('strong');
  head.textContent=formCandidates?formCandidates.join('か')+'か、この例文では活用形を特定できない「'+originalTarget+'」です'
    :'この例文の「'+originalTarget+'」は'+form+'です';
  const text=document.createElement('p');
  text.textContent=hardNote.text;
  box.append(hardBadge(),head,text);
  placeHardNote();
}
// 広い画面では活用表の右の空きに解説を置き、下に固定されるボタンの行に隠れないようにする。空きがなければ採点結果の下に出す。
function placeHardNote(){
  const box=document.getElementById('quizHardNote'),panel=document.getElementById('tablePanel');
  if(box.hidden)return;
  const room=document.querySelector('main.card').getBoundingClientRect().right-panel.getBoundingClientRect().right;
  const beside=window.innerWidth>700&&room>=270;
  box.classList.toggle('is-beside',beside);
  if(beside)panel.append(box);else document.getElementById('feedback').after(box);
}
// 表は、空きを測ったあとで拡大される。拡大後に解説がカードからはみ出すときは、下へ移して大きさを合わせ直す。
function settleHardNote(){
  const box=document.getElementById('quizHardNote');
  if(box.hidden||!box.classList.contains('is-beside'))return;
  if(box.getBoundingClientRect().right<=document.querySelector('main.card').getBoundingClientRect().right-3)return;
  box.classList.remove('is-beside');
  document.getElementById('feedback').after(box);
  syncStudyHeights();
}
window.addEventListener('resize',placeHardNote);
// Full-lemma headings with no written inflection cannot be graded from kanji alone.
 // e.g. 来（く）/寝（ぬ）: the single kanji says nothing about the terminal form.
function lemmaKanjiOnly(item){
  const written=lemmaTerminalWritten(item).replace(/[（(][^）)]*[）)]/gu,'').trim();
  return /^[一-龯々]+$/u.test(written) && /^[ぁ-ゖ]+$/u.test(lemmaHeadingText(item));
}
function renderQuizUI(){
  const active=isIdentificationMode();
  const card=document.querySelector('main.card');
  card.classList.toggle('is-quiz',active);
  // Every identification question (table practice or a quoted example) shows its sentence in the
  // centred, wrapped panel while the table is hidden; the drill's narrow column cannot hold prose.
  card.classList.toggle('quiz-example-layout',active && !!quizState);
  card.classList.toggle('quiz-lemma-layout',active && quizState?.quizMode==='lemma');
  card.classList.toggle('quiz-lemma-graded',active && quizState?.quizMode==='lemma' && !!quizState.answered);
  card.classList.toggle('quiz-form-graded',active && quizState?.quizMode==='form' && !!quizState.answered);
  updateLevelBadge();
  document.getElementById('quizPrompt').hidden=!active || !quizState;
  document.getElementById('quizAnswerPanel').hidden=!active || !quizState;
  document.getElementById('quizEmpty').hidden=!active || !!quizState;
  card.querySelector('.study-layout').style.display=active&&!quizState?'none':'';
  for(const id of ['lemma','lemmaAid','kind','posTag']) document.getElementById(id).style.display=active&&!quizState?'none':'';
  placeQuizTable();
  const lemmaMode=active&&quizState?.quizMode==='lemma';
  // The input's status is the single grading message in terminal-answer mode.
  document.getElementById('feedback').hidden=lemmaMode;
  document.getElementById('quizChoices').hidden=!!lemmaMode;
  document.getElementById('quizLemmaAnswer').hidden=!lemmaMode;
  if(!active){
    document.getElementById('reveal').textContent='答えを見る';
    document.getElementById('check').textContent='採点';document.getElementById('check').disabled=false;
    applyQuizTableMask();fitReasonBubble();return;
  }
  if(!quizState){
    document.getElementById('quizEmpty').textContent=quizLoadFailed?'問題を読み込めませんでした。活用表ドリルをご利用ください。':'この範囲の判別問題は準備中です。活用表ドリルで練習できます。';
    document.getElementById('feedback').textContent='';
    document.getElementById('perfectResult').classList.remove('show','is-placed');
    for(const id of ['check','reveal','next']) document.getElementById(id).style.display='none';
    return;
  }
  document.getElementById('quizPromptAnswer').textContent=lemmaMode?'終止形'
    :quizState.quizMode==='form'?'活用形':'活用の種類';
  if(!quizState.answered){
    // Remove the hidden answer text from accessibility APIs as well as sight.
    document.getElementById('kind').textContent='';
  }
  applyQuizTableMask();
  if(lemmaMode){
    const input=document.getElementById('quizLemmaInput');
    const hint=document.getElementById('quizLemmaHint');
    const kanaOnly=lemmaKanjiOnly(current);
    document.getElementById('quizLemmaKanjiBan').hidden=!kanaOnly;
    document.getElementById('quizLemmaNote').textContent=kanaOnly
      ?'歴史的仮名遣いの平仮名で入力'
      :'歴史的仮名遣いの平仮名でもOK';
    const stage=quizState.masteryStage;
    hint.textContent=quizState.answered?''
      :stage<2?'ヒント：'+current.label+'・'+current.kind
      :stage<4?'ヒント：'+current.label:'';
    input.value=quizState.selectedAnswer||'';
    input.disabled=quizState.answered;
    input.classList.toggle('is-graded',quizState.answered);
    const resultIcon=document.getElementById('quizLemmaResultIcon');
    const resultText=document.getElementById('quizLemmaResultText');
    const wasGraded=!!quizState.answered;
    const correct=!!quizState.evaluation?.correct;
    document.getElementById('quizLemmaAnswer').dataset.graded=wasGraded?(correct?'correct':'wrong'):'';
    resultIcon.hidden=!wasGraded;
    resultText.hidden=!wasGraded;
    if(wasGraded){
      resultIcon.src=correct?'./img/result-ok.png':'./img/result-ng.png';
      resultIcon.alt=correct?'正解':'不正解';
      resultText.dataset.correct=String(correct);
      resultText.textContent=correct?'正解':'不正解。正答：'+lemmaHeadingText(current);
    }else{
      resultText.textContent='';
      delete resultText.dataset.correct;
    }
    document.getElementById('quizRowAnswer').hidden=true;
  }else{
    renderQuizChoices();renderQuizRowAnswer();
  }
  if(lemmaMode){
    document.getElementById('reveal').textContent=quizState.hintLevel===0?'ヒントを見る':'別のヒントを見る';
    document.getElementById('reveal').style.display=quizState.answered||quizState.hintLevel>=2?'none':'inline-block';
  }else if(quizTableInDialog()){
    // 表はダイアログで見せるので、ヒントを使い切ったあとや回答後も「表を見る」で開き直せる。
    document.getElementById('reveal').textContent=quizState.hintLevel===0&&!quizState.answered?'ヒントを見る':'表を見る';
    document.getElementById('reveal').style.display='inline-block';
  }else{
    document.getElementById('reveal').textContent=quizState.hintLevel===0?'ヒントを見る':'表全体を見る';
    document.getElementById('reveal').style.display=quizState.answered||quizState.hintLevel===2?'none':'inline-block';
  }
  document.getElementById('check').style.display=lemmaMode&&!quizState.answered?'inline-block':'none';
  document.getElementById('check').disabled=lemmaMode?!String(quizState.selectedAnswer||'').trim():false;
  document.getElementById('next').style.display=quizState.answered?'inline-block':'none';
  renderHardNote();fitReasonBubble();
  requestAnimationFrame(()=>{syncQuizFormChoiceHeight();syncStudyHeights();settleHardNote();requestAnimationFrame(()=>{syncStudyHeightsAtCurrentZoom();fitReasonBubble();});});
}
// 表が広い用例では、右に出す理由の吹き出しが狭い画面の端に掛かる。はみ出す分だけ、問題の並び全体を左へ寄せる。
function fitReasonBubble(){
  const layout=document.querySelector('main.card .study-layout'),bubble=document.querySelector('#formBody .is-reason');
  layout.style.translate='';
  if(!bubble)return;
  // 出てくる動き（拡大）の途中でも変わらないよう、見えている幅でなくレイアウト上の幅で測る。
  const right=bubble.parentElement.getBoundingClientRect().left+bubble.offsetLeft+bubble.offsetWidth;
  const over=Math.ceil(right+6-document.documentElement.clientWidth);
  if(over>0)layout.style.translate=`${-over}px 0`;
}
window.addEventListener('resize',fitReasonBubble);
// スマホで表を隠している間に、活用形の6段のせいでカードが画面の下へはみ出すときは、
// 表の行と同じ変数（--mobile-form-row-h）を詰めて、操作ボタンを画面内に残す。押しやすさのため 48px より低くしない。
function fitQuizFormChoices(){
  const card=document.querySelector('main.card');
  if(window.innerWidth>700||!quizState||quizState.quizMode!=='form'||document.getElementById('tablePanel').dataset.support!=='hidden')return;
  const button=document.querySelector('#quizChoices .quiz-choice');
  if(!button)return;
  const over=card.getBoundingClientRect().bottom+window.scrollY-(window.innerHeight-4);
  if(over<=0.5)return;
  const row=button.getBoundingClientRect().height+4;
  card.style.setProperty('--mobile-form-row-h',Math.max(48,Math.floor((row-over/6)*4)/4)+'px');
  syncStudyHeightsAtCurrentZoom();
}
// 活用形の選択肢は表の1行と同じ高さにする。スマホは表の行の高さ（--mobile-form-row-h）をそのまま使い、
// 広い画面では表の行を実測する。表を隠している間は直前に測った高さを保つ。
function syncQuizFormChoiceHeight(){
  const card=document.querySelector('main.card');
  if(window.innerWidth<=700){card.style.removeProperty('--quiz-form-h');return;}
  const row=document.querySelector('#formBody > tr');
  const h=row?row.offsetHeight:0;
  if(h>0)card.style.setProperty('--quiz-form-h',h+'px');
}

// 列数・段数。用言は正式名でも略称でも、右から正格活用・変格活用・形容詞と形容動詞の列に分ける（ない列は詰める）。
function quizChoicePlacement(choices,short,mode){
  if(mode==='form')return {columns:1,rows:choices.length,cells:null};
  const group=c=>c.partOfSpeech==='動詞'?(/変$/.test(c.family||'')?1:0):c.partOfSpeech==='助動詞'?-1:2;
  if(choices.every(c=>group(c)>=0)){
    // 列ごとの個数が違っても列の高さを揃える：段数を個数の最小公倍数にし、各ボタンに均等に割り付ける
    // （正格5つ・変格4つなら20段を、4段ずつと5段ずつに分ける）。
    const present=[...new Set(choices.map(group))].sort();
    const sizes=new Map();choices.forEach(c=>sizes.set(group(c),(sizes.get(group(c))||0)+1));
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const rows=[...sizes.values()].reduce((a,b)=>a*b/gcd(a,b),1);
    const seen=new Map();
    const cells=choices.map(c=>{const g=group(c);const i=seen.get(g)||0;seen.set(g,i+1);const span=rows/sizes.get(g);
      return {column:present.indexOf(g)+1,row:`${i*span+1} / span ${span}`};});
    return {columns:present.length,rows,cells,grouped:true};
  }
  const columns=choices.length<=4?2:3;
  return {columns,rows:Math.ceil(choices.length/columns),cells:null};
}
function initQuizLemmaInput(){
  const input=document.getElementById('quizLemmaInput');
  input.addEventListener('input',()=>{
    if(!quizState || quizState.quizMode!=='lemma'||quizState.answered)return;
    quizState.selectedAnswer=input.value;
    document.getElementById('check').disabled=!input.value.trim();
  });
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||isImeKey(event))return;
    event.preventDefault();
    // The document-wide Enter shortcut would otherwise see answered=true and
    // advance immediately, erasing the freshly rendered grading feedback.
    event.stopPropagation();
    if(!input.value.trim())return;
    quizState.selectedAnswer=input.value;
    gradeQuiz();
  });
}

function renderQuizChoices(){
  const box=document.getElementById('quizChoices');const scrollTop=box.scrollTop;box.replaceChildren();
  box.dataset.count=String(quizChoices.length);
  box.dataset.mode=quizState.quizMode;
  // 縦書きの文書と同じ順：右の列の上から下へ、次に左の列へ。4つまでは2列、それより多ければ3列。
  // 3×3を超えるときは略称にする。用言は正格活用・変格活用・形容詞と形容動詞の列に分ける。
  // 行も答えるときは種類を略称にする（行の欄と並べても横幅に収めるため）。
  const asksRow=quizState.quizMode==='type'&&quizState.rowMode!=='omitted'&&quizChoices.some(c=>c.rowRequired);
  // 背の低いスマホでは、正式名を縦に5つ並べると操作ボタンが画面の下へ出るので、略称にする。
  const lowScreen=window.innerWidth<=700&&window.innerHeight<=770&&quizChoices.length>4;
  const short=quizState.shortLabels||quizChoices.length>9||asksRow||lowScreen;
  const placement=quizChoicePlacement(quizChoices,short,quizState.quizMode);
  box.dataset.columns=String(placement.columns);
  box.toggleAttribute('data-grouped',!!placement.grouped);
  box.style.gridTemplateRows=placement.grouped?`repeat(${placement.rows},minmax(0,1fr))`:`repeat(${placement.rows},auto)`;
  box.style.gridAutoFlow='column';
  quizChoices.forEach((choice,index)=>{
    const button=document.createElement('button');button.type='button';button.className='quiz-choice';
    const cell=placement.cells?.[index];
    if(cell){button.style.gridColumn=String(cell.column);button.style.gridRow=cell.row;}
    button.dataset.canonical=choice.canonical;
    button.setAttribute('aria-pressed',String(quizState.selectedAnswer===choice.canonical));
    const visibleLabel=short?choice.label:(choice.formalLabel||choice.label);
    button.setAttribute('aria-label',visibleLabel);
    const label=document.createElement('span');label.className='quiz-choice-label';label.textContent=visibleLabel;
    button.append(label);
    if(choice.displayLabel!==choice.label){const pos=document.createElement('small');pos.className='quiz-choice-pos';pos.textContent=choice.partOfSpeech;button.append(pos);}
    if(quizState.answered){
      const correct=quizState.quizMode==='form'?choice.canonical===quizState.example.form:choice.canonicals.includes(quizState.example.conjugationType);
      button.classList.toggle('is-correct',correct);
      button.classList.toggle('is-wrong',!correct&&quizState.selectedAnswer===choice.canonical);
      const chosen=quizState.selectedAnswer===choice.canonical;
      if(correct || chosen){
        button.setAttribute('aria-label',visibleLabel+(correct?'・正答':'・あなたの答え'));
        const mark=document.createElement('img');mark.className=correct?'quiz-correct-mark':'quiz-wrong-mark';mark.src=correct?'./img/result-ok.png':'./img/result-ng.png';mark.alt='';mark.setAttribute('aria-hidden','true');button.append(mark);
      }
    }
    // レベル1で選べない活用形。答え合わせのあとは、ほかの選択肢と同じ見た目に戻す。
    const outside=!!choice.outside&&!quizState.answered;
    button.classList.toggle('is-outside',outside);
    button.disabled=quizState.answered||outside;
    // 行と活用の種類は、どちらを先に答えてもよい。両方そろった時点で採点する。
    button.addEventListener('click',()=>{
      if(quizState.answered)return;
      quizState.selectedAnswer=choice.canonical;
      if(quizState.quizMode==='type' && quizState.rowMode!=='omitted' && choice.rowRequired && !String(quizState.selectedRow||'').trim()){
        renderQuizUI();
        (document.getElementById('quizRowInput')||document.querySelector('#quizRowAnswer button'))?.focus({preventScroll:true});
      }else gradeQuiz();
    });
    box.append(button);
  });
  box.scrollTop=scrollTop;
}

// 行の欄は、動詞の問題で行も答える設定のとき、活用の種類の右に先に置く（縦書きの読む順で行→種類）。
// 候補は並んでいる種類に実在する行で、7つずつの縦の列にする。
function renderQuizRowAnswer(){
  const box=document.getElementById('quizRowAnswer');box.replaceChildren();
  box.hidden=quizState.quizMode!=='type'||quizState.rowMode==='omitted'||!quizChoices.some(c=>c.rowRequired);
  if(box.hidden)return;
  const head=document.createElement('label');head.className='quiz-row-head';head.textContent='行';box.append(head);
  const tryGrade=()=>{if(quizState.selectedAnswer)gradeQuiz();};
  if(quizState.rowMode==='input'){
    const input=document.createElement('input');input.className='quiz-row-input';input.id='quizRowInput';input.maxLength=3;
    input.setAttribute('aria-label','動詞の行');input.placeholder='カ';input.value=quizState.selectedRow||'';input.disabled=quizState.answered;
    head.htmlFor=input.id;
    input.addEventListener('input',()=>{quizState.selectedRow=input.value;});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!isImeKey(event)){event.preventDefault();tryGrade();}});
    input.addEventListener('change',tryGrade);
    box.append(input);return;
  }
  const grid=document.createElement('div');grid.className='quiz-row-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','動詞の行');
  grid.style.gridTemplateRows=`repeat(${Math.min(7,Math.max(1,quizRowChoices.length))},auto)`;
  const answerRow=quizState.answered?quizEngine.rowForType(quizState.example.conjugationType):null;
  quizRowChoices.forEach(row=>{
    const button=document.createElement('button');button.type='button';button.className='quiz-row-choice';button.textContent=row.label;button.dataset.row=row.canonical;
    button.setAttribute('aria-label',row.label+'行');
    button.setAttribute('aria-pressed',String(quizState.selectedRow===row.canonical));button.disabled=quizState.answered;
    if(quizState.answered && answerRow){
      button.classList.toggle('is-correct',row.canonical===answerRow);
      button.classList.toggle('is-wrong',row.canonical!==answerRow&&quizState.selectedRow===row.canonical);
    }
    button.addEventListener('click',()=>{
      if(quizState.answered)return;
      quizState.selectedRow=row.canonical;
      if(quizState.selectedAnswer)gradeQuiz();else renderQuizUI();
    });
    grid.append(button);
  });
  box.append(grid);
}

async function gradeQuiz(){
  if(!window.ConjRecordReady)return;
  if(!quizState || quizState.answered)return;
  const recordBefore=structuredClone(stats);
  const isLemma=quizState.quizMode==='lemma';
  const choice=isLemma?null:quizChoices.find(c=>c.canonical===quizState.selectedAnswer);
  if((isLemma?!String(quizState.selectedAnswer||'').trim():!choice)
    || (quizState.quizMode==='type' && quizState.rowMode!=='omitted' && choice.rowRequired && !String(quizState.selectedRow||'').trim()))return;
  const kanjiAllowed=!lemmaKanjiOnly(current);
  const evaluation=quizEngine.evaluateAnswer({
    quizMode:quizState.quizMode,example:quizState.example,selectedForm:quizState.selectedAnswer,
    selectedType:quizState.selectedAnswer,selectedLemma:quizState.selectedAnswer,
    expectedLemma:lemmaTerminalWritten(current),historicalKana:lemmaHeadingText(current),kanjiAllowed,
    selectedRow:quizState.selectedRow,rowMode:quizState.rowMode
  });
  const event=quizEngine.buildLearningEvent({...quizState,evaluation,responseTimeMs:Math.round(performance.now()-quizState.startedAt)});
  // Answer feedback shows the full table without raising maxHintLevel or hintCount.
  quizState.evaluation=evaluation;quizState.answered=true;answered=true;
  window.ConjVisits?.answered();
  const itemId=quizState.example.itemId??quizResolveItemId?.(quizState.example.exampleId)??null;
  // Identification answers count toward points and the recent accuracy like one table cell.
  const before=stats.quiz?.totals?.byItem?.[itemId]||{c:0,n:0};
  stats.points+=pointsForCell(evaluation.correct,3,{c:before.c,w:before.n-before.c});
  stats.recent=(stats.recent+(evaluation.correct?'1':'0')).slice(-RECENT_WINDOW);
  stats.quiz=quizAdapter.recordLearningEvent(stats.quiz,{...event,itemId},{resolveItemId:quizResolveItemId});
  let points=stats.points-recordBefore.points, failed=false;
  try{stats=normalizeStats(await ConjRecordTransfer.recordAnswer(localStorage,recordBefore,stats,window.Kotodama?.candidate(items.find(x=>x.id===itemId),evaluation.correct)));}catch(_error){stats=recordBefore;points=0;failed=true;setSettingsRecordStatus('記録を保存できませんでした。既存記録は保持しています。');}
  updateScore();
  document.querySelector('main.card').classList.add('is-answered');
  renderKindText(document.getElementById('kind'),current);
  document.getElementById('kind').classList.add('kind-answer-badge');
  applyLemmaReading(document.getElementById('lemma'),current,true);
  renderQuizUI();
  const answerType=quizState.example.partOfSpeech==='助動詞'?quizEngine.auxTypeFamily(quizState.example.conjugationType):quizState.example.conjugationType;
  const detail=isLemma?'正答：'+lemmaHeadingText(current):quizState.quizMode==='type'?'正答：'+answerType:'正答：'+quizState.example.form;
  document.getElementById('feedback').textContent=(evaluation.correct?'正解。':evaluation.typeCorrect?'型は正解。行の正答を確認しましょう。':'不正解。')+' '+detail;
  // 活用形の問いには理由を添える。「難」の解説があるときは、そちらに任せる。
  if(quizState.quizMode==='form' && quizState.example.formReason && !quizState.example.hardNote){
    const reason=document.createElement('span');
    reason.className='quiz-form-reason';
    reason.textContent=quizState.example.formReason;
    document.getElementById('feedback').append(reason);
  }
  const missed=isLemma?{label:'終止形',answer:lemmaHeadingText(current)}
    :quizState.quizMode==='type'?{label:'活用の種類',answer:answerType}:{label:'活用形',answer:quizState.example.form};
  noteResult({
    itemId,heading:quizState.example.target||lemmaHeadingText(current),example:quizState.example,level:quizState.masteryStage+1,
    revealed:false,correct:evaluation.correct,cells:{correct:0,total:0},misses:evaluation.correct?[]:[missed],points
  });
  if(failed) showSessionNotice('記録を保存できませんでした。既存の記録は保持しています。',{error:true});
  // 採点で無効になった入力欄や消えたボタンにフォーカスが残ると、Enter が届かない。外してから次へ移す。
  document.activeElement?.blur?.();
  document.getElementById('next').focus({preventScroll:true});
  revealQuizActions();
}
function hintQuiz(){
  if(!quizState)return;
  if(quizTableInDialog()){
    if(!quizState.answered&&quizState.hintLevel<2){quizState=quizEngine.requestNextHint(quizState);renderQuizUI();}
    const dialog=document.getElementById('quizTableDialog');
    if(!dialog.open)dialog.showModal();
    return;
  }
  quizState=quizEngine.requestNextHint(quizState);renderQuizUI();revealQuizActions();
}
// 行も答える問題では、スマホ幅だと 例文｜行｜種類｜表 が入りきらず例文が読めない大きさまで縮む。
// そのときだけ活用表をダイアログへ移して見せる（6段表の DOM はそのまま移し、作り直さない）。
function quizTableInDialog(){
  return isIdentificationMode()&&!!quizState&&window.innerWidth<=700&&quizState.quizMode==='type'
    &&quizState.rowMode!=='omitted'&&quizChoices.some(c=>c.rowRequired);
}
function placeQuizTable(){
  const panel=document.getElementById('tablePanel');
  const body=document.getElementById('quizTableDialogBody');
  const inDialog=quizTableInDialog();
  document.querySelector('main.card').classList.toggle('quiz-table-dialog-mode',inDialog);
  if(inDialog&&panel.parentElement!==body)body.append(panel);
  if(!inDialog&&panel.parentElement===body){
    const dialog=document.getElementById('quizTableDialog');if(dialog.open)dialog.close();
    document.getElementById('quizAnswerPanel').before(panel);
  }
}
// Hints and grading add the table and the answer, which can push the buttons
// below a short screen. Scroll just enough to keep them reachable, and return
// to the top when the next question starts.
function revealQuizActions(){
  // In terminal-form mode the result appears beside the typed answer.
  // Keep the viewport anchored there instead of jumping below the newly shown table.
  if(quizState?.quizMode==='lemma')return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const actions=document.querySelector('main.card .actions');
    if(!actions)return;
    // 広い画面ではボタンの行が画面の下に固定されるので、行の位置だけでは足りない。その上の中身の終わりが、行より上に出るまで送る。
    const bar=actions.getBoundingClientRect();
    const contentBottom=Math.max(...['feedback','quizAnswerPanel','tablePanel','quizHardNote'].map(id=>document.getElementById(id).getBoundingClientRect().bottom));
    const over=Math.max(bar.bottom+12-window.innerHeight,contentBottom+6-bar.top);
    if(over<=0)return;
    quizAutoScrolled=true;
    window.scrollBy({top:over,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }));
}
