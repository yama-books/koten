import test from 'node:test';
import assert from 'node:assert/strict';
import { isExamMission, learningTasks, studyControls, studyConditions, evaluateLearningTrial, examReadiness, type StudyFacts, type TrialInput } from '../../packages/hyakunin/src/karuta/learning-policy.ts';
import { missions, missionTasks } from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';

const clean: StudyFacts = { standardMs:10000, elapsedMs:9000, extensions:0, extraUpper:false, views:[], eligible:true };
const input: TrialInput = { role:'check', stage:'none', physicalValid:true, contrast:true, targetPoemId:'p087', afterIntro:false, study:clean, examMission:false };
const viewed: StudyFacts = { ...clean, views:[{poemId:'p087',mode:'full',count:1}] };

test('curriculum stays at 79, first lesson is 3 guided takes, and only 11 existing finals are explicit exams',()=>{
  assert.equal(missions.length,79);
  const first=missions.find(m=>m.id==='v02-c1-start')!;
  const old=missionTasks(first);
  // missionTasks は短縮を接続済み（Q13）。both の 3 対象だけで、learningTasks を重ねても変わらない。
  assert.equal(old.reduce((n,t)=>n+t.targets.length,0),3);
  assert.deepEqual(learningTasks(first,old),old);
  const exams=missions.filter(isExamMission);
  assert.equal(exams.length,11);
  assert.equal(exams.reduce((n,m)=>n+m.targetNos.length,0),107);
  for(const m of missions.filter(m=>m!==first)){const tasks=missionTasks(m);assert.equal(learningTasks(m,tasks),tasks);}
});
test('practice permits assistance; exam locks only the two assistance controls',()=>{
  assert.deepEqual(studyControls('practice'),{review:'full',canExtend:true});
  assert.deepEqual(studyControls('check'),{review:'full',canExtend:true});
  assert.deepEqual(studyControls('exam'),{review:'off',canExtend:false});
});
test('unknown legacy data cannot assert no review or no extension',()=>{
  assert.deepEqual(studyConditions(undefined),{noReview:null,noExtension:null,withinBudget:null,independent:false});
  const unknown=evaluateLearningTrial({...input,study:undefined});
  assert.equal(unknown.completeStage,false);assert.equal(unknown.evidence,null);
});
test('guided success counts as learning, not independent confirmation or album proof',()=>{
  const result=evaluateLearningTrial({...input,role:'practice',stage:'both',study:viewed});
  assert.equal(result.completeStage,true);assert.equal(result.albumProof,false);
  assert.equal(result.independentProof,false);assert.equal(result.evidence?.basePoints,4);
  assert.equal(result.evidence?.cls,'weak');
});
test('viewing target downgrades evidence but keeps points; viewing any card blocks independent proof',()=>{
  const result=evaluateLearningTrial({...input,study:viewed});
  assert.equal(result.completeStage,false);assert.equal(result.evidence?.cls,'select');assert.equal(result.evidence?.basePoints,8);
  const other=evaluateLearningTrial({...input,study:{...viewed,views:[{poemId:'p018',mode:'full',count:1}]}});
  assert.equal(other.independentProof,false);assert.equal(other.evidence?.cls,'global');
});
test('extension alone prevents independent proof but preserves evidence strength',()=>{
  const result=evaluateLearningTrial({...input,study:{...clean,extensions:1,eligible:false}});
  assert.equal(result.independentProof,false);assert.equal(result.evidence?.cls,'global');
  assert.equal(result.conditions.noExtension,false);
});
test('exam cannot be passed through normal practice; a clean exam can pass',()=>{
  assert.equal(evaluateLearningTrial({...input,examMission:true}).examPassed,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true}).completeStage,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true,stage:'shortcut'}).shortcutProof,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true,role:'practice'}).completeStage,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true,role:'exam'}).examPassed,true);
  assert.equal(evaluateLearningTrial({...input,examMission:true,role:'exam',study:viewed}).examPassed,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true,role:'exam',physicalValid:false}).examPassed,false);
  assert.equal(evaluateLearningTrial({...input,examMission:true,role:'exam',study:{...clean,elapsedMs:12000,eligible:false}}).examPassed,false);
});
test('shortcut requires catalogue contrast; review never creates album proof',()=>{
  assert.equal(evaluateLearningTrial({...input,stage:'shortcut',contrast:false}).independentProof,false);
  const review=evaluateLearningTrial({...input,stage:'review'});
  assert.equal(review.albumProof,false);assert.equal(review.reviewProof,true);assert.equal(review.completeStage,false);
  const shortcut=evaluateLearningTrial({...input,stage:'shortcut'});
  assert.equal(shortcut.shortcutProof,true);assert.equal(shortcut.completeStage,false);
});
test('exam readiness only for unlocked unfinished final with remaining none targets',()=>{
  const mission=missions.find(m=>m.id==='v02-c1-final')!;
  const remaining=missionTasks(mission);
  assert.equal(examReadiness(mission,{unlocked:false,legacyComplete:false,remaining}),null);
  assert.equal(examReadiness(mission,{unlocked:true,legacyComplete:true,remaining}),null);
  assert.equal(examReadiness(mission,{unlocked:true,legacyComplete:false,remaining})?.count,7);
  assert.equal(examReadiness(mission,{unlocked:true,legacyComplete:false,remaining:[]}),null);
});

test('guided stages do not double-charge information already supplied by the stage',()=>{
  assert.equal(evaluateLearningTrial({...input,role:'practice',stage:'both',study:viewed}).evidence?.cls,'weak');
  assert.equal(evaluateLearningTrial({...input,role:'practice',stage:'poem',study:viewed}).evidence?.cls,'weak');
  assert.equal(evaluateLearningTrial({...input,role:'practice',stage:'poem',study:{...clean,views:[{poemId:'p087',mode:'lower',count:1}]}}).evidence?.cls,'assisted');
});
