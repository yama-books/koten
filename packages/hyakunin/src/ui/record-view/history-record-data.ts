import type {Event} from '@koten/shared/domain/event';
import type {Card} from '../../karuta/engine.ts';
import type {PracticeRecord,RecallRecord} from '../../karuta/records.ts';
import type {MissionEvent} from '../../karuta/tomofuda-model.ts';
import type {Collection,LoadState,Metric,PracticeStats} from './record-view-model.ts';
import {readSource,practiceMetrics,missionCollection,type Source} from './record-readers.ts';
export type HistoryRecordData={recite:Source<Event>;practice:Source<PracticeRecord>;mission:Source<MissionEvent>;recall:Source<RecallRecord>;practiceStats:LoadState<PracticeStats>;collection:LoadState<Collection>;missionMetrics:LoadState<readonly Metric[]>};
export type HistoryRecordLoaders={listEvents?:()=>Promise<readonly Event[]>;karutaEnabled:boolean;missionEnabled:boolean;cards:readonly Card[];todayJst:number};
function source<T>(rows:readonly T[]):Source<T>{return {status:rows.length?'ok':'empty',records:rows};}
/** Read each store once, independently. Keep mission/ordinary-karuta gates separate. */
export async function loadHistoryRecordData(input:HistoryRecordLoaders):Promise<HistoryRecordData>{
 const [recite,normal,mission]=await Promise.all([
  readSource(input.listEvents),
  (async()=>{if(!input.karutaEnabled)return {status:'notAvailable'} as const;try{const [records,engine]=await Promise.all([import('../../karuta/records.ts'),import('../../karuta/engine.ts')]);const data=await records.readRecords();if(!Array.isArray(data.practice)||!Array.isArray(data.recall))throw new TypeError('Invalid record source');return {status:'ready' as const,data,stats:practiceMetrics(data,records.battleTakes(data.battle,data.room).length,engine.score)};}catch{return {status:'error'} as const;}})(),
  (async()=>{if(!input.karutaEnabled||!input.missionEnabled)return {status:'notAvailable'} as const;try{const [records,model]=await Promise.all([import('../../karuta/tomofuda-records.ts'),import('../../karuta/tomofuda-model.ts')]);const events=await records.readMissionEvents();const progress=model.missionProgress(events,new Map(input.cards.map(c=>[c.poem.cardNo,c])),input.todayJst);const required=model.missions.filter(m=>!m.optional),optional=model.missions.filter(m=>m.optional);const done=(rows:typeof required)=>rows.filter(m=>progress.states.get(m.id)?.complete).length;return {status:'ready' as const,events,collection:missionCollection(progress),metrics:[{label:'必須の課題のクリア',value:done(required),unit:`/ ${required.length}件`},{label:'自由練習のクリア',value:done(optional),unit:`/ ${optional.length}件`}]};}catch{return {status:'error'} as const;}})(),
 ]);
 const normalUnavailable=normal.status==='notAvailable'?'unavailable':'failed';
 const missionUnavailable=mission.status==='notAvailable'?'unavailable':'failed';
 return {recite,practice:normal.status==='ready'?source(normal.data.practice):{status:normalUnavailable},recall:normal.status==='ready'?source(normal.data.recall):{status:normalUnavailable},mission:mission.status==='ready'?source(mission.events):{status:missionUnavailable},practiceStats:normal.status==='ready'?{status:'ready',data:normal.stats}:{status:normal.status},collection:mission.status==='ready'?{status:'ready',data:mission.collection}:{status:mission.status},missionMetrics:mission.status==='ready'?{status:'ready',data:mission.metrics}:{status:mission.status}};
}
