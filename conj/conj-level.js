// 学習のレベルの決まり。画面には触らず、記録の形式も変えない。
// レベルは「モード × 用言・助動詞」ごとに持ち、一度上がったら下がらない（到達レベル）。
(function(global){
  "use strict";

  const STORAGE_KEY="conjLevels";
  const VERSION=2;
  // どのモードも6段階。
  const MAX={table:6,form:6,type:6,lemma:6};
  const MODE_NAMES={table:"活用表",form:"活用形",type:"活用の種類",lemma:"終止形"};
  const GROUP_NAMES={yogen:"用言",aux:"助動詞"};
  // レベルが上がると変わることの一言。
  const DESCRIPTIONS={
    table:{
      yogen:"レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類が表示されません。",
      aux:"レベルが上がるほど、空欄が増えます。レベル5からは、活用の種類と接続が表示されません。"
    },
    form:"レベルが上がるほど、出る用例の種類が増え、見分けるために確かめることも増えます。",
    type:{
      yogen:"レベルが上がるほど、出る活用の種類と選択肢が増えます。レベル4からは、動詞の行も答えます。",
      aux:"レベルが上がるほど、出る助動詞の種類と選択肢が増えます。レベル6では、「なり」や「ぬ」のように見分けにくい語も出ます。"
    },
    lemma:{
      yogen:"レベルが上がるほど、出る活用の種類が増え、ヒントの文が短くなります。レベル5からは、ヒントの文が出ません。",
      aux:"レベルが上がるほど、出る助動詞の種類が増え、ヒントの文が短くなります。レベル5からは、ヒントの文が出ません。"
    }
  };
  // 活用形の問いで、そのレベルから出る用例。
  const FORM_NEWS={
    2:"次からは、活用表の形で決まる用例も出ます。六つの活用形から選びます。",
    3:"次からは、体言や「て」に続く用例や、係り結びの用例も出ます。",
    4:"次からは、助動詞の接続から決まる用例も出ます。",
    5:"次からは、「ば」に続く用例や、助詞の上の連体形も出ます。",
    6:"次からは、離れた語にかかる用例や、文の切れ目が見分けにくい用例も出ます。"
  };
  // 判別の判定は直近40問まで見る。これだけ続けて正解しても上がらなければ、目安を出さない。
  const LOOKAHEAD=40;

  function describe(mode,group){
    const text=DESCRIPTIONS[mode];
    return typeof text==="string" ? text : text[group];
  }
  // レベルアップの案内。活用表と活用形は、上がった先で変わることだけを書く（活用表で種類が消えるのは5から）。
  function describeUp({mode,group,from,to}){
    if(mode==="form") return FORM_NEWS[to];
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
