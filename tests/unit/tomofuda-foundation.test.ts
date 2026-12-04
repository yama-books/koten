import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog, buildCurriculum, threshold, planRound, assessRound, acknowledge, project, recommendNext, VERSION } from '../../packages/hyakunin/experimental/tomofuda/core.mjs';
import { auditCatalog, auditReadings } from '../../packages/hyakunin/experimental/tomofuda/audit.mjs';
import { buildKarutaCatalog } from '../../packages/hyakunin/experimental/tomofuda/karuta-adapter.mjs';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';

// Artificial readings, not a source of Hyakunin Isshu text or kimariji.
const rows = ['あいうえおか','あいうえおき','あいさ','たな'].map((reading,i)=>({id:`x${i}`,no:i+1,reading}));
const catalog = buildCatalog(rows,{strict:false,readingVersion:'synthetic'});
const m = {id:'synthetic',version:VERSION,chapter:1,title:'synthetic',groupId:'prefix:あいうえお',poemIds:['x0','x1'],prerequisites:[],tasks:[{id:'check',kind:'take',hint:'none',each:2,total:4}]};
const round = planRound(catalog,m,'check',{targetId:'x0',rng:()=>0.5});
const answer = (id:string, selectedId='x0', extra={}) => ({id,runId:'r1',visible:6,earlyCount:0,errors:0,hint:'none',phase:'upper',outcome:'correct',selectedId,revealed:false,...extra});

test('strict gate and audit reject partial input',()=>{
  assert.throws(()=>buildCatalog(rows,{readingVersion:'synthetic'}),/100/);
  assert.throws(()=>auditReadings(rows,'synthetic'),/100/);
});
test('nested contrasts have true branch points only',()=>{
  assert.equal(catalog.byGroup.get('prefix:あいうえお').parentId,'prefix:あい');
  assert.equal(catalog.byGroup.has('prefix:あいう'),false);
  assert.equal(threshold(catalog,'x0',['x0','x2']),3);
  assert.equal(round.threshold,6);
});
test('board preserves rival and rejects overflow',()=>{
  assert.deepEqual(new Set(round.board),new Set(['x0','x1']));
  assert.throws(()=>planRound(catalog,m,'check',{targetId:'x0',boardSize:1}));
});
test('no early, corrected, revealed or assisted answer counts',()=>{
  for(const extra of [{visible:5},{earlyCount:1},{errors:1},{hint:'both'},{revealed:true},{phase:'lower'}])
    assert.equal(assessRound(catalog,m,round,answer('e','x0',extra)).valid,false);
  assert.equal(assessRound(catalog,m,round,answer('ok')).groupEvidence,true);
});
test('quota per song, duplicate IDs and unlock',()=>{
  const next={...m,id:'next',prerequisites:[m.id]};
  const a=assessRound(catalog,m,round,answer('a'));
  const b=assessRound(catalog,m,round,answer('b'));
  let p=project(catalog,[m,next],[a,b,a]);
  assert.equal(p.states.get(m.id).tasks[0].total,2);
  assert.equal(p.states.get(next.id).unlocked,false);
  assert.equal(recommendNext(m,p.states.get(m.id),[],{rng:()=>0.5}).targetId,'x1');
  assert.throws(()=>project(catalog,[m,next],[a,{...a,errors:1}]),/conflicting/);
  const r=planRound(catalog,m,'check',{targetId:'x1'});
  p=project(catalog,[m,next],[a,b,assessRound(catalog,m,r,answer('c','x1')),assessRound(catalog,m,r,answer('d','x1'))]);
  assert.equal(p.states.get(m.id).complete,true);
  assert.equal(p.states.get(next.id).unlocked,true);
});
test('recovery recommendation consumes previous trouble',()=>{
  const s=project(catalog,[m],[]).states.get(m.id);
  const recent=['a','b'].map(id=>({id,missionId:m.id,taskId:'check',earlyCount:1}));
  assert.equal(recommendNext(m,s,recent).action,'waitReview');
  assert.equal(recommendNext(m,s,recent,{recoveredThroughId:'b'}).action,'practice');
});

const poemFile = new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url);
const realCatalog = buildKarutaCatalog(parsePoems(JSON.parse(readFileSync(poemFile, 'utf8'))));

test('karuta display and comparison agree across all 100 poems, with the expected p044 distinction', () => {
  const report = auditCatalog(realCatalog);
  assert.equal(report.matchesExpected, true);
  assert.equal(report.poems.length, 100);
  assert.deepEqual(report.poems.filter(poem => poem.computedKimariji !== poem.comparisonKimariji), [
    { id: 'p044', no: 44, fixedLength: 3, computedKimariji: 'おうこ', comparisonKimariji: 'おおこ' },
  ]);
  const longO = realCatalog.byGroup.get('prefix:おお');
  assert.deepEqual(longO.poemIds, ['p044', 'p060', 'p095']);
  assert.deepEqual(longO.displayPrefixes, ['おう', 'おお']);
  assert.deepEqual(realCatalog.byGroup.get('prefix:あさぼらけ').poemIds, ['p031', 'p064']);
  assert.equal(realCatalog.byGroup.get('prefix:あさぼらけ').parentId, 'prefix:あさ');
  assert.equal(threshold(realCatalog, 'p031', ['p031', 'p039']), 3);
  assert.equal(threshold(realCatalog, 'p031', ['p031', 'p064']), 6);
});

test('provided display and comparison units must align', () => {
  assert.throws(() => buildCatalog([
    { ...rows[0], comparisonTokens: ['あ'] }, ...rows.slice(1),
  ], { strict: false, readingVersion: 'synthetic' }), /not aligned/);
});

test('provisional route exercises all chapters and projects 100 distinct poems without exceeding 12 cards', () => {
  const missions = buildCurriculum(realCatalog);
  assert.deepEqual([...new Set(missions.map(mission => mission.chapter))], [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(project(realCatalog, missions, []).recommended, 'c1-start');
  assert.equal(project(realCatalog, missions, []).states.get('c2-う').unlocked, false);
  const events = [];
  for (const mission of missions) {
    for (const task of mission.tasks) {
      if (task.kind === 'compare') {
        events.push(acknowledge(realCatalog, mission, task.id, `e${events.length}`));
        continue;
      }
      for (const targetId of mission.poemIds) {
        const planned = planRound(realCatalog, mission, task.id, { targetId, rng: () => 0.5 });
        assert.ok(planned.board.length <= 12);
        for (let repetition = 0; repetition < task.each; repetition++) {
          events.push(assessRound(realCatalog, mission, planned, {
            id: `e${events.length}`, runId: mission.id, visible: planned.threshold,
            earlyCount: 0, errors: 0, hint: task.hint, phase: 'upper', outcome: 'correct',
            selectedId: targetId, selectedPosition: planned.threshold, revealed: false,
          }));
        }
      }
    }
  }
  const progress = project(realCatalog, missions, events);
  assert.equal(progress.recommended, null);
  assert.ok([...progress.states.values()].every(state => state.complete && state.unlocked));
  assert.equal(progress.verifiedPoemIds.length, 100);
});
