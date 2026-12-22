import {adaptLearning,adaptKaruta} from './evidence.ts';
import {jstToday,projectAchievements,type Master} from './model.ts';
import {projectBattleTitles} from './battle-titles.ts';
import type {PublishedQuestion} from '../data/question-schema.ts';
import type {ApplicationPort} from '../ui/adapters/indexeddb-port.ts';
/** Failure is not zero progress. Caller uses the existing useRecordSource retry/error behavior. */
export async function loadAchievementSnapshot(port:Pick<ApplicationPort,'listEvents'>,questions:readonly PublishedQuestion[],master:Master,karutaEnabled:boolean){
 const karuta=(import.meta.env.VITE_HYAKUNIN_KARUTA_PREVIEW==='1'||import.meta.env.VITE_HYAKUNIN_KARUTA_RELEASE==='1')&&karutaEnabled;
 const [events,support,battles]=await Promise.all([port.listEvents(),karuta?import('../karuta/support-load.ts').then(m=>m.loadSupportEvidenceSnapshot()):Promise.resolve({evidences:[],complete:true}),
  karuta?import('../karuta/records.ts').then(m=>m.readRecords()):Promise.resolve({battle:[],room:[]})]);
 if(!support.complete)throw new Error('incomplete karuta ledger');
 const learning=adaptLearning(events,questions);return {rows:projectAchievements(master,[...learning.evidence,...adaptKaruta(support.evidences)],jstToday()),unresolved:learning.unresolved,battles:projectBattleTitles(battles.battle,battles.room)};
}
