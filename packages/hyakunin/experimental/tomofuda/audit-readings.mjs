import { readFileSync } from 'node:fs';
import { parsePoems } from '../../src/data/schema.ts';
import { auditCatalog } from './audit.mjs';
import { buildCurriculum } from './core.mjs';
import { buildKarutaCatalog } from './karuta-adapter.mjs';

const source = new URL('../../src/data/generated/poems.json', import.meta.url);
const poems = parsePoems(JSON.parse(readFileSync(source, 'utf8')));
const catalog = buildKarutaCatalog(poems);
const report = auditCatalog(catalog);
const missions = buildCurriculum(catalog);
const checks = new Set(missions.filter(mission => mission.tasks.some(task =>
  ['take', 'mix', 'final'].includes(task.kind) && task.hint === 'none')).flatMap(mission => mission.poemIds));

console.log(JSON.stringify({
  ...report,
  comparisonDifferences: report.poems.filter(poem => poem.computedKimariji !== poem.comparisonKimariji),
  curriculum: {
    missions: missions.length,
    chapters: [...new Set(missions.map(mission => mission.chapter))],
    coveredPoems: checks.size,
    largestBoard: Math.max(...missions.map(mission => mission.poemIds.length)),
  },
  note: 'The karuta engine supplies modern display and normalized comparison units. Curriculum coverage is a diagnostic.',
}, null, 2));
