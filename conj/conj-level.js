// 学習のレベルの決まり。画面には触らず、記録の形式も変えない。
// レベルは「モード × 用言・助動詞」ごとに持ち、一度上がったら下がらない（到達レベル）。
(function(global){
  "use strict";

  const STORAGE_KEY="conjLevels";
  const VERSION=1;
  const MAX={table:7,form:3,type:4,lemma:3};
  const MODE_NAMES={table:"活用表",form:"活用形",type:"活用の種類",lemma:"終止形"};
  const GROUP_NAMES={yogen:"用言",aux:"助動詞"};
  // レベルが上がると変わることの一言。
  const DESCRIPTIONS={
    table:{
      yogen:"レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類が表示されません。",
      aux:"レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類と接続が表示されません。"
    },
    form:"レベルが上がるほど、ヒントで見える行が減り、見分けにくい用例も出ます。",
    type:{
      yogen:"レベルが上がるほど、選択肢が増えます。レベル3からは、動詞の行も答えます。",
      aux:"レベルが上がるほど、選択肢が増えます。"
    },
    lemma:"レベルが上がるほど、ヒントの文が短くなります。レベル3では出ません。"
  };
  // 判別の判定は直近20問まで見る。これだけ続けて正解しても上がらなければ、目安を出さない。
  const LOOKAHEAD=20;

  function describe(mode,group){
    const text=DESCRIPTIONS[mode];
    return typeof text==="string" ? text : text[group];
  }
  // レベルアップの案内。活用表は、上がった先で変わることだけを書く（種類が消えるのは5から）。
  function describeUp({mode,group,from,to}){
    if(mode!=="table") return describe(mode,group);
    if(from<5 && to>=5) return `次からは、活用の種類${group==="aux" ? "と接続" : ""}も表示されなくなります。`;
    return "レベルが上がるほど、空欄が増えます。";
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

  global.ConjLevel={STORAGE_KEY,MAX,MODE_NAMES,GROUP_NAMES,describe,describeUp,groupOf,load,save,raise,quizLevel,remaining,tableProgress};
})(globalThis);
