import {POLICY,initialRewardState,rewardAnswer} from "./reward-policy.mjs";

export {POLICY};

export function applyReleaseAnswer(state,event,catalog){
  if(Object.hasOwn(state.seen,event.id))return {state,granted:[]};
  const release=state.release??initialRewardState();
  if(!state.release&&state.direct){
    release.graded=state.direct.graded;
    release.lastGrant=state.direct.last;
    if(state.direct.correct)release.credits.keri=state.direct.correct;
  }
  const result=rewardAnswer(release,event,catalog,Object.keys(state.inventory));
  if(result.state===release)return {state,granted:[]};
  const inventory={...state.inventory};
  for(const {cardId} of result.granted)inventory[cardId]={total:1,earned:1,pack:0};
  const granted=result.granted.map(({cardId})=>({type:"card",id:cardId}));
  return {state:{...state,inventory,release:result.state},granted};
}

export function rewardCandidate(grammarId,correct,{allowedIds,teacher,quiz,substantive}){
  if(!allowedIds.includes(grammarId))return null;
  const base={version:POLICY.version,grammarId,correct,allowedIds,scope:teacher?"teacher":"free"};
  if(quiz){
    const example=quiz.example;
    if(!example?.exampleId)return null;
    return {...base,mode:"example",rewardEligible:true,
      questionKey:JSON.stringify([example.exampleId,quiz.quizMode,example.normalizedKey||example.target||example.form||""])};
  }
  if(typeof substantive!=="boolean")return null;
  return {...base,mode:"table",rewardEligible:substantive};
}
