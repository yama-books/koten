// 10問のまとまり。始める、1問の結果を足す、終わりを判定する、結果をまとめる。画面には触らない。
// どの関数も、渡された状態を書き換えずに、新しい状態を返す。
(function(global){
  "use strict";
  const SIZE=10;

  // kind は normal（ふつう）・retry（まちがえた問題をもう一度）・weak（苦手な活用だけ）。
  // queue は、出す問題を先に決めておくときの材料。itemIds は、出す語をしぼるとき。
  // returnTo は、しぼった練習が終わったあとに戻るモード。
  function create(options){
    return {
      kind:"normal", label:"", itemIds:null, returnTo:null, queue:null, results:[], cards:[],
      ...options,
      size:options.queue ? options.queue.length : SIZE
    };
  }
  function isDone(session){
    return session.results.length>=session.size;
  }
  function record(session,result){
    return isDone(session) ? session : {...session,results:[...session.results,result]};
  }
  function position(session,answered){
    return Math.max(1,Math.min(session.size,session.results.length+(answered ? 0 : 1)));
  }
  function nextEntry(session){
    return session.queue?.[session.results.length] ?? null;
  }
  function addCard(session,id){
    return {...session,cards:[...session.cards,id]};
  }
  // 答えを見た問題は、成績に入れない。
  function summary(session){
    const graded=session.results.filter(result=>!result.revealed);
    const missed=graded.filter(result=>!result.correct);
    const correct=graded.length-missed.length;
    const cells=graded.reduce((sum,{cells})=>({correct:sum.correct+cells.correct,total:sum.total+cells.total}),{correct:0,total:0});
    const [got,all]=session.mode==="table" ? [cells.correct,cells.total] : [correct,graded.length];
    return {
      graded:graded.length, correct, revealed:session.results.length-graded.length, cells, missed,
      perfect:correct>0 && correct===session.results.length,
      low:got*2<all,
      points:session.results.reduce((sum,result)=>sum+result.points,0)
    };
  }

  global.ConjSession={SIZE,create,record,isDone,position,nextEntry,addCard,summary};
})(globalThis);
