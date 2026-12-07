window.KotodamaCore=(()=>{
// Private pure-function proof of concept. No DOM/storage mutation. Not public-ready.
const IDS=["ru_aux","raru_aux","su_aux","sasu_aux","shimu_aux","zu","mu_aux","muzu_aux","ji_aux","mashi_aux","mahoshi_aux","ki_aux","keri","tsu_aux","nu_aux","tari_comp_aux","ri_aux","kemu_aux","ramu_aux","beshi_aux","maji_aux","rashi_aux","meri_aux","nari_hearsay_aux","nari_assert_aux","tari_assert_aux","tashi_aux","gotoshi_aux"];
const POLICY={"version":"policy-v1","n":1,"r":5,"interval":10,"slots":["N","N","R"]};
function initialState(){return {version:1,policyVersion:POLICY.version,counts:{},total:0,seen:{},milestones:{},inventory:{},packs:{}}}

function clone(x){return JSON.parse(JSON.stringify(x))}

function validId(x){return typeof x==="string"&&/^[a-zA-Z0-9:_-]{1,160}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x)}

function checkState(s){if(!s||s.version!==1||s.policyVersion!==POLICY.version)throw Error("Unsupported reward state");for(const k of ["counts","seen","milestones","inventory","packs"])if(!s[k]||typeof s[k]!=="object"||Array.isArray(s[k]))throw Error("Invalid state");if(!Number.isSafeInteger(s.total)||s.total<0||Object.values(s.counts).some(x=>!Number.isSafeInteger(x)||x<0)||Object.values(s.counts).reduce((a,b)=>a+b,0)!==s.total)throw Error("Invalid counters")}

function checkCatalog(c){if(!Array.isArray(c)||!c.length)throw Error("Empty catalog");const keys=new Set();for(const v of c){if(!validId(v.id)||keys.has(v.id)||!IDS.includes(v.grammarId)||!["N","R"].includes(v.rank)||typeof v.fixed!=="boolean"||typeof v.pool!=="boolean")throw Error("Invalid catalog");keys.add(v.id)}for(const id of IDS)for(const rank of ["N","R"]){if(c.filter(v=>v.grammarId===id&&v.rank===rank&&v.fixed).length!==1)throw Error("Missing or ambiguous fixed card: "+id)}}

function addCard(s,id,source){const v=s.inventory[id]??{total:0,earned:0,pack:0};v.total++;v[source]++;s.inventory[id]=v}

function applyAnswer(state,event,catalog){checkState(state);checkCatalog(catalog);if(!validId(event.id))throw Error("Invalid event ID");if(!IDS.includes(event.grammarId)||event.correct!==true||event.saved!==true||event.revealOnly===true)return {state,granted:[]};if(!Array.isArray(event.allowedIds)||!event.allowedIds.includes(event.grammarId))return {state,granted:[]};if(Object.hasOwn(state.seen,event.id)){if(state.seen[event.id]!==event.grammarId)throw Error("Conflicting event ID");return {state,granted:[]}}const s=clone(state),granted=[];s.seen[event.id]=event.grammarId;const n=(s.counts[event.grammarId]??0)+1;s.counts[event.grammarId]=n;s.total++;
for(const [rank,threshold] of [["N",POLICY.n],["R",POLICY.r]]){const k=event.grammarId+":"+rank;if(n>=threshold&&!Object.hasOwn(s.milestones,k)){const v=catalog.find(v=>v.grammarId===event.grammarId&&v.rank===rank&&v.fixed);addCard(s,v.id,"earned");s.milestones[k]=v.id;granted.push({type:"card",id:v.id})}}
if(s.total%POLICY.interval===0){const id="pack:"+s.total;const eligible=IDS.filter(x=>event.allowedIds.includes(x));s.packs[id]={id,eligible,policyVersion:POLICY.version,status:"sealed",result:[]};granted.push({type:"pack",id})}return {state:s,granted}}

function openPack(state,id,catalog,random=Math.random,currentAllowedIds=null){checkState(state);checkCatalog(catalog);if(!validId(id)||!Object.hasOwn(state.packs,id))throw Error("Unknown pack");const p=state.packs[id];if(p.status==="opened")return {state,result:clone(p.result),replay:true};if(p.status!=="sealed"||p.policyVersion!==POLICY.version)throw Error("Unsupported pack");const s=clone(state),result=[];const allowed=p.eligible.filter(x=>currentAllowedIds===null||currentAllowedIds.includes(x));for(const rank of POLICY.slots){let candidates=catalog.filter(v=>v.pool&&v.rank===rank&&allowed.includes(v.grammarId));if(!candidates.length)return {state,result:[],blocked:true};const unpicked=candidates.filter(v=>!result.includes(v.id));if(unpicked.length)candidates=unpicked;const fresh=candidates.filter(v=>!s.inventory[v.id]);if(fresh.length)candidates=fresh;const u=random();if(!Number.isFinite(u)||u<0||u>=1)throw Error("Invalid random source");const v=candidates[Math.floor(u*candidates.length)];addCard(s,v.id,"pack");result.push(v.id)}s.packs[id].status="opened";s.packs[id].result=result;return {state:s,result, replay:false}}

function tablePlan(item){if(!item||!Array.isArray(item.forms)||item.forms.length!==6)throw Error("Missing canonical forms");return {layout:item.adjv?"adjv":item.twoTrack?"paired":"single",rows:item.forms.map((main,i)=>({main,sub:item.adjv?(i===1?item.forms2?.[i]??null:null):item.twoTrack?item.forms2?.[i]??null:null,labelIndex:i}))}}
const DIRECT = Object.freeze({
  version: "keri-direct-v2",
  interval: 5,
  correctPerCard: 5,
  basic: "keri:N:0",
  variants: ["keri:R:0", "keri:R:1"],
  forms: ["keri:v2:terminal", "keri:v2:attributive", "keri:v2:realis"],
  complete: "keri:v2:complete",
});

// The answer ID already contains randomness. Derive a stable draw so replay
// after a failed save gives the same result without another storage write.
function drawValue(id, salt) {
  let hash = salt;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

function applyDirectAnswer(state, event, interval = DIRECT.interval) {
  checkState(state);
  if (!validId(event.id) || ![5, 10].includes(interval)) throw Error("Invalid direct reward event");
  if (event.saved !== true || event.revealOnly || !IDS.includes(event.grammarId)
      || !event.allowedIds?.includes(event.grammarId) || Object.hasOwn(state.seen, event.id))
    return {state, granted: []};
  const next = clone(state);
  const progress = next.direct ??= {version: DIRECT.version, graded: 0, last: null, correct: 0};
  if (progress.version !== DIRECT.version) throw Error("Unsupported direct reward policy");
  // Keep the legacy counters and packs intact. The existing seen map prevents
  // a durable answer from being applied through both policies.
  next.seen[event.id] = event.grammarId;
  progress.graded++;
  const has = id => Object.hasOwn(next.inventory, id);
  if (event.grammarId === "keri" && event.correct)
    progress.correct = Math.min(DIRECT.correctPerCard, progress.correct + 1);
  const available = progress.last === null || progress.graded - progress.last >= interval;
  // Other auxiliary questions count toward spacing, but only the current
  // teacher range can issue a queued keri reward.
  if (!available || !event.allowedIds.includes("keri")) return {state: next, granted: []};
  let id;
  if (!has(DIRECT.basic) && progress.correct > 0) {
    id = DIRECT.basic;
  } else if (progress.correct >= DIRECT.correctPerCard) {
    const forms = DIRECT.forms.filter(id => !has(id));
    const variants = DIRECT.variants.filter(id => !has(id));
    if (!forms.length && !has(DIRECT.complete)) id = DIRECT.complete;
    else {
      const pool = forms.length && (!variants.length || drawValue(event.id, 2166136261) < .75) ? forms : variants;
      id = pool[Math.floor(drawValue(event.id, 3141592653) * pool.length)];
    }
  }
  if (!id) return {state: next, granted: []};
  addCard(next, id, "earned");
  progress.correct = 0;
  progress.last = progress.graded;
  return {state: next, granted: [{type: "card", id}]};
}

return {IDS,POLICY,initialState,applyAnswer,openPack,tablePlan,checkState,DIRECT,applyDirectAnswer};

})();
