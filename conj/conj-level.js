// 学習のレベルの決まり。画面には触らず、記録の形式も変えない。
// レベルは「モード × 用言・助動詞」ごとに持ち、一度上がったら下がらない（到達レベル）。
(function(global){
  "use strict";

  const STORAGE_KEY="conjLevels";
  const VERSION=1;
  const MAX={table:7,form:3,type:4,lemma:3};
  const MODE_NAMES={table:"活用表",form:"活用形",type:"活用の種類",lemma:"終止形"};
  const GROUP_NAMES={yogen:"用言",aux:"助動詞"};
  const TABLE_STEPS={
    yogen:["空欄は2割ほど","空欄は3割ほど","空欄は半分ほど","空欄は7割ほど","空欄は7割ほど・活用の型を隠す","空欄は8割ほど・活用の型を隠す","全部空欄・活用の型を隠す"],
    aux:["空欄は2割ほど","空欄は3割ほど","空欄は半分ほど","空欄は7割ほど・〇のマスも出る","空欄は7割ほど・活用の型と接続を隠す","空欄は8割ほど・活用の型と接続を隠す","全部空欄・活用の型と接続を隠す"]
  };
  const QUIZ_STEPS={
    form:["ヒントで4行見える","ヒントで3行見える","ヒントで2行見える"],
    lemma:["ヒントに品詞と活用の種類が出る","ヒントに品詞だけが出る","ヒントの文が出ない"]
  };
  const TYPE_STEPS={
    yogen:["近い型から選ぶ","同じ品詞から選ぶ","品詞をまたいで選び、動詞は行も答える","全候補から選び、動詞は行も答える"],
    aux:["似た型4つから選ぶ","型6つから選ぶ","型8つから選ぶ","すべての型から選ぶ"]
  };
  // 判別の判定は直近20問まで見る。これだけ続けて正解しても上がらなければ、目安を出さない。
  const LOOKAHEAD=20;

  function steps(mode,group){
    if(mode==="table") return TABLE_STEPS[group];
    return mode==="type" ? TYPE_STEPS[group] : QUIZ_STEPS[mode];
  }
  function groupOf(value){
    const pos=typeof value==="string" ? value : value?.pos ?? value?.partOfSpeech;
    return pos==="aux" || pos==="助動詞" ? "aux" : "yogen";
  }
  function clamp(mode,value){
    return Math.max(1,Math.min(MAX[mode],Math.round(Number(value))||1));
  }
  function build(valueOf){
    return Object.fromEntries(Object.keys(MAX).map(mode=>[
      mode,
      Object.fromEntries(Object.keys(GROUP_NAMES).map(group=>[group,clamp(mode,valueOf(mode,group))]))
    ]));
  }

  function load(storage){
    try{
      const saved=JSON.parse(storage.getItem(STORAGE_KEY));
      if(saved?.version!==VERSION || !saved.reached || typeof saved.reached!=="object") return null;
      return build((mode,group)=>saved.reached[mode]?.[group]);
    }catch(_error){
      return null;
    }
  }
  function save(storage,levels){
    try{
      storage.setItem(STORAGE_KEY,JSON.stringify({version:VERSION,reached:levels}));
      return true;
    }catch(_error){
      return false;
    }
  }
  // 到達レベルと計算値の高いほうを取る。まだ到達レベルがない（null）ときは、上がったものとして扱わない。
  function raise(reached,computed){
    const before=build((mode,group)=>reached?.[mode]?.[group]);
    const after=build((mode,group)=>Math.max(before[mode][group],clamp(mode,computed?.[mode]?.[group])));
    const ups=[];
    if(reached){
      for(const mode of Object.keys(MAX)) for(const group of Object.keys(GROUP_NAMES)){
        const from=before[mode][group],to=after[mode][group];
        if(to>from) ups.push({mode,group,from,to});
      }
    }
    return {reached:after,ups};
  }

  function quizLevel(mode,group,history,stageOf){
    return clamp(mode,stageOf(history,group==="aux" ? "助動詞" : "動詞",mode)+1);
  }
  function remaining(mode,group,history,level,stageOf){
    if(level>=MAX[mode]) return null;
    const correct={quizMode:mode,partOfSpeech:group==="aux" ? "助動詞" : "動詞",correct:true,maxHintLevel:0};
    const events=[...(history?.events||[])];
    for(let count=1;count<=LOOKAHEAD;count++){
      events.push(correct);
      if(quizLevel(mode,group,{events},stageOf)>level) return count;
    }
    return null;
  }
  function tableProgress(mastery,level){
    const thresholds=global.ConjRange.LEVEL_THRESHOLDS;
    if(level>=MAX.table) return null;
    const from=level>1 ? thresholds[level-2] : 0;
    return Math.max(0,Math.min(1,(mastery-from)/(thresholds[level-1]-from)));
  }

  global.ConjLevel={STORAGE_KEY,MAX,MODE_NAMES,GROUP_NAMES,steps,groupOf,load,save,raise,quizLevel,remaining,tableProgress};
})(globalThis);
