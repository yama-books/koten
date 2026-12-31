import {POLICY,STUDIES,exampleReady,initialRewardState,rewardAnswer} from "./reward-policy.mjs?v=20270101-use";

export {POLICY,exampleReady};

function releaseOf(state){
  if(state.release)return state.release;
  const release=initialRewardState();
  if(state.direct){
    release.graded=state.direct.graded;
    release.lastGrant=state.direct.last;
    if(state.direct.correct)release.credits.keri=state.direct.correct;
  }
  return release;
}

export function applyReleaseAnswer(state,event,catalog){
  if(Object.hasOwn(state.seen,event.id))return {state,granted:[]};
  const release=releaseOf(state);
  const result=rewardAnswer(release,event,catalog,Object.keys(state.inventory));
  if(result.state===release)return {state,granted:[]};
  const inventory={...state.inventory};
  for(const {cardId} of result.granted)inventory[cardId]={total:1,earned:1,pack:0,by:event.id};
  const granted=result.granted.map(({cardId})=>({type:"card",id:cardId}));
  return {state:{...state,inventory,release:result.state},granted};
}

// Cards granted before this carry no answer ID, so older answers count for study modes only.
const PROGRESS_FROM="2027-01-01";

/** What a synced answer says about an auxiliary: which study it was and whether it was right. */
function readAnswer(event){
  const quiz=event.quizEvents?.[0];
  if(quiz)return {grammarId:quiz.itemId,study:quiz.quizMode,correct:quiz.correct===true};
  const slot=Object.keys(event.delta?.slots||{})[0];
  return slot?{grammarId:slot.slice(0,slot.indexOf(":")),study:"table",correct:event.delta.correct===1}:null;
}

/** Take in the answers other devices sent: study modes from the whole record, and the build-up toward the
 * next card from answers this device has not counted. pending are the answers still waiting for their draw. */
export function absorbAnswers(state,events,catalog,pending=new Set()){
  const grammar=new Set(catalog.map(card=>card.grammarId)),cards=new Map(catalog.map(card=>[card.cardId,card]));
  const grantedBy=new Map(Object.entries(state.inventory).filter(([id,held])=>held.by&&cards.has(id)).map(([id,held])=>[held.by,cards.get(id)]));
  const next=JSON.parse(JSON.stringify(releaseOf(state)));
  let changed=false;
  for(const event of [...events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){
    const answer=readAnswer(event);
    if(!answer||!grammar.has(answer.grammarId)||!STUDIES.includes(answer.study)||pending.has(event.id))continue;
    const key=answer.grammarId;
    if(answer.correct&&!next.modes?.[key]?.includes(answer.study)){
      next.modes={...next.modes,[key]:[...(next.modes?.[key]||[]),answer.study]};
      changed=true;
    }
    if(event.at<PROGRESS_FROM||Object.hasOwn(next.seen,"e:"+event.id)||Object.hasOwn(state.seen,event.id))continue;
    changed=true;
    next.seen["e:"+event.id]=true;
    next.graded++;
    if(answer.correct)next.credits[key]=Math.min(POLICY.guarantee,(next.credits[key]||0)+1);
    const card=grantedBy.get(event.id);
    if(!card)continue;
    next.credits[key]=0;
    next.lastGrant=next.graded;
    if(card.grammarId===key&&!["basic","example"].includes(card.kind))
      next.sinceRare={...next.sinceRare,[key]:card.rank==="R"?0:(next.sinceRare?.[key]||0)+1};
  }
  return changed?{...state,release:next}:state;
}

export function rewardCandidate(grammarId,correct,{allowedIds,teacher,quiz,substantive}){
  if(!allowedIds.includes(grammarId))return null;
  const base={version:POLICY.version,grammarId,correct,allowedIds,scope:teacher?"teacher":"free"};
  if(quiz){
    const example=quiz.example;
    if(!example?.exampleId)return null;
    return {...base,mode:"example",study:quiz.quizMode,rewardEligible:true,
      questionKey:JSON.stringify([example.exampleId,quiz.quizMode,example.normalizedKey||example.target||example.form||""])};
  }
  if(typeof substantive!=="boolean")return null;
  return {...base,mode:"table",study:"table",rewardEligible:substantive};
}
