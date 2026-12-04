import test from 'node:test';
import assert from 'node:assert/strict';
import { karutaNextStepDay, memoryNextStepFacts, nextStepInputs } from '../../packages/hyakunin/src/ui/components/next-step-facts.ts';
import { numberedEvents } from './mastery/fixtures.ts';
import type { Evidence } from '../../packages/hyakunin/src/karuta/support-evidence.ts';

const day = '2026-11-29';
test('text and author first-90 caps are independently derived from the existing engine', () => {
  const text = numberedEvents('free-input', 10, 'p001:text', day);
  const author = numberedEvents('free-input', 10, 'p001:author', day).map(e => ({ ...e, eventId: 'author-' + e.eventId }));
  assert.deepEqual(memoryNextStepFacts(text, ['p001'], day).get('p001'), { text: 90, author: 0, textDaily: true, authorDaily: false });
  assert.deepEqual(memoryNextStepFacts(author, ['p001'], day).get('p001'), { text: 0, author: 90, textDaily: false, authorDaily: true });
  assert.deepEqual(memoryNextStepFacts([...text, ...author], ['p001'], day).get('p001'), { text: 90, author: 90, textDaily: true, authorDaily: true });
  assert.deepEqual(memoryNextStepFacts([...text, ...author], ['p001'], '2026-11-30').get('p001'), { text: 90, author: 90, textDaily: false, authorDaily: false });
});
test('a later successful recall is not a new initial-day cap', () => {
  const first = numberedEvents('free-input', 10, 'p001:author', day);
  const later = { ...first[0]!, eventId: 'later', questionId: 'later-q', localDate: '2026-11-30' };
  assert.deepEqual(memoryNextStepFacts([...first, later], ['p001'], later.localDate).get('p001'), { text: 0, author: 92, textDaily: false, authorDaily: false });
});
const ev = (id: string, day: number, cls: Evidence['cls'], error = false): Evidence =>
  ({ source: 'practice', id, poemId: 'p001', day, cls, error, basePoints: 0, levelFactor: 1 });
test('JST evidence distinguishes global proof today and an error day; ignores other dates', () => {
  assert.deepEqual(karutaNextStepDay([ev('1', 9, 'global'), ev('2', 10, 'board')], 10).get('p001'), { globalToday: false, errorToday: false });
  assert.deepEqual(karutaNextStepDay([ev('1', 10, 'global'), ev('2', 10, 'zero', true)], 10).get('p001'), { globalToday: true, errorToday: true });
});
test('batch adapter distinguishes missing data from successfully loaded empty records', () => {
  const base = { poemIds: ['p001'], localDate: day, todayJst: 10 };
  assert.deepEqual(nextStepInputs(base).get('p001'), {});
  assert.deepEqual(nextStepInputs({ ...base, events: [], evidences: [] }).get('p001'), {
    memory: { text: 0, author: 0, textDaily: false, authorDaily: false }, karutaDay: { globalToday: false, errorToday: false },
  });
});
