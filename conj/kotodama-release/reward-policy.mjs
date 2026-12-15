// Card reward policy (pure). The reward is saved in the same locked write as its answer
// (record-transfer.js; tests/unit/conj-record-transfer.test.ts and tests/unit/conj-kotodama.test.ts).
const POLICY=Object.freeze({"version":"release-candidate-1","interval":5,"start":5,"step":0.15,"base":0.25,"guarantee":10,"repeatLimit":3,"discovery":0.2,"formBias":0.75,"early":30,"earlyInterval":3,"earlyStart":3,"rarePity":3});
function initialRewardState(legacySeen=[]){
 return {version:POLICY.version,graded:0,lastGrant:null,credits:{},repeat:null,seen:Object.fromEntries(legacySeen.map(id=>["e:"+id,true]))};
}

function draw(id,salt){
 let h=2166136261;for(const c of salt+":"+id)h=Math.imul(h^c.charCodeAt(0),16777619);
 h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return (h>>>0)/4294967296;
}

// The first answers after cards open run on a shorter clock, so a first session yields a few cards.
function probability(n,mode,early=false){
 const start=early?POLICY.earlyStart:POLICY.start;
 return n<start?0:n>=POLICY.guarantee?1:Math.min(.95,(POLICY.base+(n-start)*POLICY.step)*(mode==="table"?1.2:1));
}

function completionReady(completion,catalog,owned){
 if(!completion||!Array.isArray(completion.requires)||!completion.requires.length||new Set(completion.requires).size!==completion.requires.length)return false;
 const allForms=catalog.filter(c=>c.grammarId===completion.grammarId&&c.kind==="form");
 if(allForms.length!==completion.requires.length)return false;
 return allForms.every(c=>completion.requires.includes(c.cardId)&&c.eligible===true&&!c.previewOnly&&owned.has(c.cardId));
}

function rewardAnswer(state,event,catalog,ownedIds){
 if(state.version!==POLICY.version)throw Error("Unsupported reward state");
 const none=(reason)=>({state,granted:[],reason});
 if(!event||typeof event.id!=="string"||!event.id||event.saved!==true||event.revealOnly||!["free","teacher"].includes(event.scope)||!Array.isArray(event.allowedIds)||!event.allowedIds.includes(event.grammarId)||!["table","example"].includes(event.mode)||typeof event.correct!=="boolean"||typeof event.rewardEligible!=="boolean")return none("invalid-or-unsaved");
 if(Object.hasOwn(state.seen,"e:"+event.id))return none("already-processed");
 if(event.mode==="example"&&(typeof event.questionKey!=="string"||!event.questionKey))return none("missing-stable-question");
 const ids=new Set(),kinds=new Set(["basic","form","tip","example","variant","complete"]);
 for(const c of catalog){if(!c||typeof c.cardId!=="string"||!c.cardId||typeof c.grammarId!=="string"||!c.grammarId||!kinds.has(c.kind)||ids.has(c.cardId))throw Error("Invalid/duplicate catalog card");ids.add(c.cardId)}
 const available=catalog.filter(c=>c.eligible===true&&!c.previewOnly);
 if(!available.some(c=>c.grammarId===event.grammarId))return none("unknown-grammar");
 const owned=new Set(ownedIds),next=JSON.parse(JSON.stringify(state));
 const result=(reason,granted=[])=>({state:next,granted,reason});
 next.seen["e:"+event.id]=true;next.graded++;
 if(!event.correct||!event.rewardEligible)return result("no-effective-correct");
 const key=event.grammarId;
 if(event.mode==="example"){
  // Canonical fingerprint must not contain question instance IDs or shuffled choice order.
  const sig=key+":"+event.questionKey;
  const count=next.repeat?.sig===sig?next.repeat.count+1:1;
  next.repeat={sig,count:Math.min(count,POLICY.repeatLimit+1)};
  if(count>POLICY.repeatLimit)return result("repeat-limit");
 }else next.repeat=null;
 next.credits[key]=Math.min(POLICY.guarantee,(next.credits[key]||0)+1);
 const early=next.graded<=POLICY.early;
 if(next.lastGrant!==null&&next.graded-next.lastGrant<(early?POLICY.earlyInterval:POLICY.interval))return result("spacing");
 const own=available.filter(c=>c.grammarId===key),unowned=own.filter(c=>!owned.has(c.cardId));
 const pick=(pool,salt)=>pool.length?pool[Math.floor(draw(event.id,salt)*pool.length)]:null;
 const grant=(c,reason)=>{
  next.credits[key]=0;next.lastGrant=next.graded;
  // Count own-grammar grants without an R card; an R grant resets the count.
  if(c.grammarId===key&&c.kind!=="basic"){next.sinceRare??={};next.sinceRare[key]=c.rank==="R"?0:(next.sinceRare[key]||0)+1}
  return result(reason,[{cardId:c.cardId,grammarId:c.grammarId}]);
 };
 const basic=unowned.find(c=>c.kind==="basic");
 if(basic)return grant(basic,"first-basic");
 const n=next.credits[key];
 if(n<(early?POLICY.earlyStart:POLICY.start))return result("accumulating");
 if(draw(event.id,"award")>=probability(n,event.mode,early))return result("miss");
 const forms=own.filter(c=>c.kind==="form"),pending=forms.filter(c=>!owned.has(c.cardId));
 const completion=unowned.find(c=>c.kind==="complete");
 // Completion is earned only for the practiced grammar, at a separate later event.
 if(completionReady(completion,catalog,owned))return grant(completion,"completion");
 const extra=unowned.filter(c=>["tip","example","variant"].includes(c.kind));
 // Discovery never grants forms/completion: collection remains tied to practicing that grammar.
 const permitted=available.filter(c=>c.grammarId!==key&&!owned.has(c.cardId)&&(event.scope==="free"||event.allowedIds.includes(c.grammarId)));
 const other=permitted.filter(c=>c.kind==="basic");
 const discovery=other.length?other:permitted.filter(c=>["tip","example","variant"].includes(c.kind));
 const rares=extra.filter(c=>c.rank==="R");
 // Rare pity: after rarePity own grants without an R card, the next own card is an R card.
 const rareDue=rares.length&&(state.sinceRare?.[key]||0)>=POLICY.rarePity;
 const chooseOwn=()=>rareDue?pick(rares,"own-rare"):pick(pending.length&&(!extra.length||draw(event.id,"kind")<POLICY.formBias)?pending:extra,"own-card");
 const explore=draw(event.id,"scope")<POLICY.discovery;
 const card=explore?(pick(discovery,"other-card")||chooseOwn()):(chooseOwn()||pick(discovery,"fallback"));
 // Do not consume credit if no eligible new card remains. No forced duplicates.
 if(!card)return result("collection-exhausted");
 return grant(card,card.grammarId===key?"normal":"discovery");
}

function runChecks(){
 let n=0;const check=(condition,label)=>{if(!condition)throw Error(label);n++};
 const c=(cardId,grammarId,kind,more={})=>({cardId,grammarId,kind,eligible:true,...more});
 const cat=[c("a-basic","a","basic"),c("a-form","a","form"),c("a-tip","a","tip"),c("a-complete","a","complete",{requires:["a-form"]}),c("b-basic","b","basic"),c("b-form","b","form"),c("b-complete","b","complete",{requires:["b-form"]}),c("c-empty","c","tip",{previewOnly:true})];
 const event=(id,more={})=>({id,saved:true,grammarId:"a",scope:"free",allowedIds:["a"],mode:"example",questionKey:"question-"+id,correct:true,rewardEligible:true,...more});
 const doIt=(s,e,owned=["a-basic"],catalog=cat)=>rewardAnswer(s,e,catalog,owned);
 // Most checks run on the normal clock, past the early answers.
 const late=POLICY.early;
 const seed=(credit,more={})=>({...initialRewardState(),graded:late,credits:{a:credit},...more});
 check(probability(4,"example")===0&&probability(5,"example")===.25&&probability(10,"example")===1,"probability");
 check(probability(2,"example",true)===0&&probability(3,"example",true)===.25&&probability(10,"example",true)===1,"early probability");
 check(probability(5,"table")>probability(5,"example"),"table modifier");
 let s={...initialRewardState(),graded:late};let r=doIt(s,event("first"),[]);
 check(r.granted[0]?.cardId==="a-basic"&&s.graded===late,"first basic and immutable");
 check(doIt(r.state,event("first"),["a-basic"]).reason==="already-processed","idempotency");
 check(doIt(initialRewardState(["first"]),event("first")).reason==="already-processed","legacy dedupe");
 check(doIt(s,event("unsaved",{saved:false})).state===s,"durable only");
 check(doIt(s,event("reveal",{revealOnly:true})).state===s,"no reveal");
 check(doIt(s,event("wrong",{correct:false})).state.graded===late+1,"wrong spacing");
 check(doIt(s,event("weak",{rewardEligible:false})).state.credits.a===undefined,"weak answer not credited");
 check(doIt(s,event("no-key",{questionKey:""})).state===s,"missing key blocked");
 check(doIt(s,event("unknown-scope",{scope:null})).state===s,"scope validation");
 let rep=s;for(let i=0;i<3;i++)rep=doIt(rep,event("rep"+i,{questionKey:"same"})).state;
 const blocked=doIt(rep,event("rep3",{questionKey:"same"}));
 check(blocked.reason==="repeat-limit"&&blocked.state.credits.a===3,"repeat cap");
 const wrong=doIt(blocked.state,event("wrong-repeat",{correct:false,questionKey:"same"}));
 check(doIt(wrong.state,event("rep4",{questionKey:"same"})).reason==="repeat-limit","wrong cannot reset cap");
 check(doIt(blocked.state,event("different")).state.credits.a===4,"different valid exercise");
 check(doIt(blocked.state,event("table",{mode:"table"})).state.repeat===null,"table resets cap");
 check(doIt(seed(9,{graded:38,lastGrant:37}),event("spacing")).reason==="spacing","global spacing");
 check(doIt(seed(9,{graded:8,lastGrant:5}),event("early-spacing")).reason!=="spacing","early spacing is shorter");
 check(doIt(seed(9,{graded:40,lastGrant:37}),event("late-spacing")).reason==="spacing","later spacing is normal");
 const find=(pred)=>{for(let i=0;i<10000;i++)if(pred("search"+i))return "search"+i;throw Error("no test ID")};
 const miss=find(id=>draw(id,"award")>=.25);
 check(doIt(seed(4),event(miss)).reason==="miss","random miss retained");
 const d=find(id=>draw(id,"scope")<.2);
 r=doIt(seed(9),event(d));
 check(r.granted[0]?.cardId==="b-basic"&&r.reason==="discovery","outside discovery");
 check(JSON.stringify(r)===JSON.stringify(doIt(seed(9),event(d))),"stable retry");
 r=doIt(seed(9),event(d,{scope:"teacher"}));
 check(r.granted[0]?.grammarId==="a","teacher exclusion");
 check(doIt(seed(9),event(d,{scope:"teacher",allowedIds:["a","b"]})).granted[0]?.grammarId==="b","teacher allowed");
 r=doIt(seed(9),event(d),["a-basic","a-form"]);
 check(r.granted[0]?.cardId==="a-complete","completion before discovery");
 check(doIt(seed(9),event(d),["a-basic","a-form","a-complete","a-tip","b-basic"]).reason==="collection-exhausted","no cross forms or completion or empty");
 check(doIt(seed(9),event(d),["a-basic","a-form","a-complete","a-tip","b-basic"]).state.credits.a===10,"exhausted retains credit");
 const own=find(id=>draw(id,"scope")>=.2&&draw(id,"kind")<.75);
 check(doIt(seed(9),event(own)).granted[0]?.cardId==="a-form","forms not diluted");
 check(doIt(seed(9),event(d),["a-basic"],cat.filter(c=>c.grammarId!=="b")).granted[0]?.grammarId==="a","fallback when no discovery");
 check(doIt(seed(9),event(d),["a-basic","a-form","a-complete","a-tip"]).granted.length===1,"one reward per answer");
 const rcat=[...cat,c("a-rare","a","variant",{rank:"R"})];
 const notRare=find(id=>draw(id,"scope")>=.2&&draw(id,"kind")<.75);
 check(doIt(seed(9,{sinceRare:{a:3}}),event(notRare),["a-basic"],rcat).granted[0]?.cardId==="a-rare","rare pity");
 check(doIt(seed(9,{sinceRare:{a:3}}),event(notRare),["a-basic"],rcat).state.sinceRare.a===0,"rare pity resets");
 check(doIt(seed(9,{sinceRare:{a:1}}),event(notRare),["a-basic"],rcat).state.sinceRare.a===2,"non-rare counts");
 const serial=JSON.parse(JSON.stringify(blocked.state));
 check(doIt(serial,event("again",{questionKey:"same"})).reason==="repeat-limit","reload cap");
 let hits=0;for(let i=0;i<10000;i++)if(draw("distribution-"+i,"scope")<.2)hits++;
 check(hits>1850&&hits<2150,"20% distribution sanity");
 return {passed:n,discoverySample:{trials:10000,hits}};
}
export { POLICY, initialRewardState, probability, rewardAnswer, runChecks };
