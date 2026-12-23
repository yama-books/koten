/**
 * Where the ten CPU steps stand on the scale of the weekly ranking (`CPU_RATING` in services/karuta-battle/banzuke.mjs).
 * A made-up person takes each card a random while after its deciding syllables. Two such people give the scale (a gap of 1 is odds of e to 1),
 * and a step stands where the person who wins half the games against it stands. These are simulated games, not real players.
 *
 *   node --experimental-strip-types tools/karuta-battle/rating-anchors.ts
 */
import { readFileSync } from 'node:fs';
import { CpuMind, seeded } from '../../packages/hyakunin/src/karuta/cpu/character.ts';
import { levelOrder, type CpuLevel } from '../../packages/hyakunin/src/karuta/cpu/strength.ts';
import { parsePoems } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';

const poems = parsePoems(JSON.parse(readFileSync(new URL('../../packages/hyakunin/src/data/generated/poems.json', import.meta.url), 'utf8')));
const cards = makeCards(poems);
const random = seeded(20261223);
/** How much one person varies from card to card, and from match to match. Guesses: no player was measured. */
const SPREAD = 0.8, FORM = 0.4, MISS = 0.05, GAMES = 2000;
const opts = { unitMs: 300, hour: 13, memorize: 15, day: '2026-12-23', lowerPauseMs: 1000 };
const plain = { id: 'plain', n: '', w: '', b: 'all', r: 0 } as const;
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
/** `skill` is minus the logarithm of the typical wait in seconds. */
const person = (skill: number, read: number) => random() < MISS ? Infinity : read + 1000 * Math.exp(-skill + SPREAD * normal());
const draw = (count: number) => [...cards].map((card) => [random(), card] as const).sort((a, b) => a[0] - b[0]).slice(0, count).map(([, card]) => card);
const share = (mine: number, theirs: number) => mine > theirs ? 1 : mine === theirs ? 0.5 : 0;

function people(a: number, b: number, count: number, games = GAMES) {
  let won = 0;
  for (let g = 0; g < games; g++) {
    let mine = 0, theirs = 0;
    const first = a + FORM * normal(), second = b + FORM * normal();
    for (const card of draw(count)) { const read = card.length * opts.unitMs, x = person(first, read), y = person(second, read); if (x < y) mine++; else if (y < x) theirs++; }
    won += share(mine, theirs);
  }
  return won / games;
}
function against(skill: number, levels: readonly CpuLevel[], count = 10, games = GAMES) {
  let won = 0;
  for (let g = 0; g < games; g++) {
    const board = draw(count);
    const minds = levels.map((level, seat) => new CpuMind(plain, level, board, g * 31 + seat, { ...opts, seats: levels.length }, 1));
    const theirs = levels.map(() => 0);
    const today = skill + FORM * normal();
    let mine = 0;
    board.forEach((card, index) => {
      const read = card.length * opts.unitMs, at = person(today, read);
      const plans = minds.map((mind, seat) => mind.plan(card, { index, total: count, mine, theirs: theirs[seat]! }).takeAt ?? Infinity);
      const first = Math.min(...plans);
      if (at < first) mine++; else if (first < Infinity) theirs[plans.indexOf(first)]!++;
      minds.forEach((mind, seat) => mind.observe(at < first ? 'me' : plans[seat] === first && first < Infinity ? 'cpu' : 'none', false, at < first ? at - read : null));
    });
    won += share(mine, Math.max(...theirs));
  }
  return won / games;
}
const logit = (p: number) => Math.log(p / (1 - p));

const gaps = [0.2, 0.4, 0.6];
const slope = gaps.reduce((sum, gap) => sum + logit(people(gap, 0, 20, 3000)) / gap, 0) / gaps.length;
const even = levelOrder.map((level) => {
  let low = -2.6, high = 2.6;
  for (let i = 0; i < 10; i++) { const mid = (low + high) / 2; if (against(mid, [level]) < 0.5) low = mid; else high = mid; }
  return (low + high) / 2;
});
const rating = even.map((skill) => Math.round((skill - even[0]!) * slope * 10) / 10);
console.log('one step of skill is', slope.toFixed(2));
console.table(levelOrder.map((level, i) => ({ level, typicalWaitMs: Math.round(1000 * Math.exp(-even[i]!)), rating: rating[i] })));
// At a table of several CPUs the best of them decides the result, so the ranking looks at the strongest step alone.
for (const levels of [[4], [4, 4], [4, 4, 4], [6, 3], [3, 3]] as CpuLevel[][]) {
  const top = Math.max(...levels) as CpuLevel;
  for (const more of [0, 0.5]) {
    const skill = even[top - 1]! + more;
    console.log(levels.join('+'), `skill +${more}`, 'games', against(skill, levels).toFixed(2), 'ranking', (1 / (1 + Math.exp(-more * slope))).toFixed(2));
  }
}
