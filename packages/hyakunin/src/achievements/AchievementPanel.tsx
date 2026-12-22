import {useCallback} from 'preact/hooks';
import type {ApplicationPort} from '../ui/adapters/indexeddb-port.ts';
import type {PublishedQuestion} from '../data/question-schema.ts';
import {useRecordSource} from '../ui/record-view/useRecordSource.ts';
import {CATEGORIES,earnedAchievements,parseMaster,type Tier} from './model.ts';
import {loadAchievementSnapshot} from './load.ts';
import masterJson from './master.generated.json' with {type:'json'};
import './achievements.css';
const master=parseMaster(masterJson);
const tiers:Record<Tier,string>={none:'未獲得',bronze:'縹',silver:'緋',gold:'黒',goldPlus:'黒・全文確認'};
/** Title book in the learning records. Nothing is shown while the approved master is empty. */
export function AchievementEntry(props:{port:ApplicationPort;questions:readonly PublishedQuestion[];karutaEnabled:boolean}){
 if(!master.tags.length)return null;
 return <AchievementPanel {...props}/>;
}
function AchievementPanel({port,questions,karutaEnabled}:{port:ApplicationPort;questions:readonly PublishedQuestion[];karutaEnabled:boolean}){
 const load=useCallback(()=>loadAchievementSnapshot(port,questions,master,karutaEnabled),[port,questions,karutaEnabled]);
 const {state,retry,refreshing}=useRecordSource(load);
 return <section class="ha-panel" aria-label="称号帳"><h2>称号帳</h2>{state.status==='loading'?<p role="status">記録を確認しています。</p>:state.status!=='ready'?<p role="alert">記録を読み込めませんでした。<button type="button" onClick={retry}>再確認</button></p>:<>{refreshing&&<p role="status">更新中</p>}{earnedAchievements(state.data.rows).length===0&&<p>学習の中で称号に出会えます。</p>}{CATEGORIES.map(category=>{const rows=earnedAchievements(state.data.rows).filter(a=>a.category===category);return rows.length?<section key={category}><h3>{category}</h3><div class="ha-grid">{rows.map(a=><details key={a.tagId} class="ha-card"><summary><span class="ha-medal" data-tier={a.tier} aria-hidden="true">{a.tier==='goldPlus'?'黒＋':tiers[a.tier]}</span><span>{a.label}</span><small>{tiers[a.tier]}</small></summary><div class="ha-detail"><p>正答 {a.count}回</p><p>強い学習証拠 {a.strongCount}/{a.poemIds.length}首</p><p>別日の全文正答 {a.repeatedFullCount}/{a.poemIds.length}首</p><small>この歌群の学習実績です。文法・修辞の理解を証明するものではありません。</small></div></details>)}</div></section>:null;})}{state.data.unresolved>0&&<p class="ha-note">現行の問題目録で確認できない記録は、称号の計算に含めていません。</p>}</>}</section>;
}
