import master from '../../packages/hyakunin/src/achievements/master.generated.json' with { type: 'json' };
// 週のランキング: the week, one match's stars, and the ranks. No storage here (2026-12-23 利用者指示).
const HOUR = 3_600_000;
export const WEEK_MS = 7 * 24 * HOUR;
// Weeks run from Monday 0:00 in Japan; 1970-01-05 was a Monday.
const FIRST_MONDAY = 4 * 24 * HOUR - 9 * HOUR;
export const weekOf = (now) => Math.floor((now - FIRST_MONDAY) / WEEK_MS);
export const weekStart = (week) => FIRST_MONDAY + week * WEEK_MS;

/**
 * Every match against the CPU counts, the newer the heavier: one fifteen matches older weighs half as much, so nothing stops at a limit
 * and playing longer still does not decide the order (2026-12-24 利用者指示「頭打ちにしない」). Matches between people all count in full.
 */
export const CPU_HALF_LIFE = 15;
/** Kept against the CPU at most: the hundredth newest weighs about one part in a hundred. */
export const MAX_CPU_BOUTS = 100;
/** The matches kept, oldest first: every one with a person, and the latest hundred against the CPU. */
export function countedBouts(bouts, isCpu) {
  let over = bouts.filter(isCpu).length - MAX_CPU_BOUTS;
  return bouts.filter((bout) => !isCpu(bout) || over-- <= 0);
}
/** Fewer people than this make no banzuke. One is enough, so the first match already puts a name on it (2026-12-25 利用者指示). */
export const MIN_PEOPLE = 1;
/** The approved learning titles. A person on the banzuke may show theirs beside the name, never to order it (2026-12-26 利用者指示). */
export const TITLE_IDS = Object.freeze(master.tags.map(({ tagId }) => tagId));
/** The steps of a title: bronze, silver, gold, and gold with every poem written out twice. */
export const TITLE_STEPS = 4;
/** A device's learning titles as [title id, step], each title once, or null when the list is not one. */
export function validTitles(list) {
  if (!Array.isArray(list) || list.length > TITLE_IDS.length) return null;
  const seen = new Set();
  for (const pair of list) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const [id, step] = pair;
    if (!TITLE_IDS.includes(id) || seen.has(id) || !Number.isInteger(step) || step < 1 || step > TITLE_STEPS) return null;
    seen.add(id);
  }
  return list;
}

/** Up to this many names are shown even when they are more than the upper half. */
const MIN_NAMES = 10;
/** A match someone left counts only after this many cards were read. */
export const MIN_CARDS_READ = 10;
/**
 * Court offices from the highest, with the rank each went with and how many held it (2026-12-23 利用者指示「なるべく史実に沿うような人数で」).
 * The seats are the regular posts of the ninth and tenth centuries, without 権官: 参議 had no decreed number but usually eight,
 * and 中将・少将 are two on each side. No place is ever shown as a number.
 */
export const COURT = Object.freeze([
  { name: '公卿', offices: [['太政大臣', '一位', 1], ['左大臣', '二位', 1], ['右大臣', '二位', 1], ['内大臣', '二位', 1], ['大納言', '三位', 2], ['中納言', '三位', 3], ['参議', '四位', 8]] },
  { name: '殿上人', offices: [['蔵人頭', '四位', 2], ['大弁', '四位', 2], ['中将', '四位', 4], ['中弁', '五位', 2], ['少将', '五位', 4], ['少弁', '五位', 2], ['少納言', '五位', 3], ['侍従', '五位', 8]] },
]);
const SEATS = COURT.flatMap(({ offices }) => offices.flatMap(([office, , seats]) => Array(seats).fill(office)));
const REST = '歌人';

/**
 * Strength on one scale for people and CPUs; a gap of 1 is odds of e to 1. The CPU steps come from simulated games
 * (tools/karuta-battle/rating-anchors.ts), not from real players.
 */
export const CPU_RATING = Object.freeze([0, 0.3, 1.4, 4.5, 5.5, 7.1, 7.9, 8.7, 9.3, 10.6]);
/** Before any match everyone stands about at the third step, and a few matches move them less than many. */
const START = 2;
const START_SPREAD = 3;
/** The service cannot check a CPU result, so it weighs a quarter of a match between people. */
const CPU_WEIGHT = 0.5;
const PERSON_WEIGHT = 2;
/** The weight of a match against the CPU with this many newer ones after it. */
export const cpuWeight = (newer) => CPU_WEIGHT * 0.5 ** (newer / CPU_HALF_LIFE);
/** Only someone who beat a person this week holds one of the first four offices (the ministers). */
const MINISTERS = 4;
const SCORE = { W: 1, D: 0.5, L: 0 };

/**
 * The strength that explains this week's matches best, by id. A bout is [opponent id or null for a CPU, result, CPU step or null].
 * All matches are weighed together; only those against the CPU fade with age, and beating a weak opponent again hardly changes anything.
 * Nothing is carried over: every week starts anew.
 */
export function ratings(entries) {
  const nodes = new Map();
  const node = (id) => nodes.get(id) ?? nodes.set(id, { at: START, bouts: [] }).get(id);
  const known = new Set(entries.map(({ id }) => id));
  for (const { id, record, bouts = [] } of entries) {
    const own = node(id);
    const cpu = [];
    // Results kept before the opponent was: about a third-step CPU, and older than any kept bout.
    for (const result of record.slice(0, Math.max(0, record.length - bouts.length))) cpu.push({ fixed: START, score: SCORE[result] });
    for (const [opponent, result, level] of bouts) {
      if (opponent === null) cpu.push({ fixed: CPU_RATING[level - 1] ?? START, score: SCORE[result] });
      else {
        own.bouts.push({ other: node(opponent), score: SCORE[result], weight: PERSON_WEIGHT });
        // Someone who is not on the table still has a strength, known only from the people who met them.
        if (!known.has(opponent)) node(opponent).bouts.push({ other: own, score: 1 - SCORE[result], weight: PERSON_WEIGHT });
      }
    }
    cpu.forEach((bout, at) => own.bouts.push({ ...bout, weight: cpuWeight(cpu.length - 1 - at) }));
  }
  for (let round = 0, moved = 1; round < 200 && moved > 1e-5; round++) {
    moved = 0;
    for (const own of nodes.values()) {
      let slope = (START - own.at) / START_SPREAD ** 2;
      let bend = 1 / START_SPREAD ** 2;
      for (const { other, fixed, score, weight } of own.bouts) {
        const chance = 1 / (1 + Math.exp((other ? other.at : fixed) - own.at));
        slope += weight * (score - chance);
        bend += weight * chance * (1 - chance);
      }
      const step = Math.max(-1, Math.min(1, slope / bend));
      own.at += step;
      moved = Math.max(moved, Math.abs(step));
    }
  }
  return new Map(entries.map(({ id }) => [id, Math.round(nodes.get(id).at * 100) / 100]));
}

const playing = new Set(['COUNTDOWN', 'ROUND_OPEN', 'ROUND_REVIEW', 'PAUSED']);

/**
 * The result by seat ('W', 'L' or 'D') when this step ended the first match of a random room, or null.
 * Someone who left loses; when nobody or everybody left, or the service closed the room, nothing counts.
 */
export function boutResult(before, after) {
  if (!after.random || !before || !playing.has(before.game.phase) || after.lifecycle?.series?.length || after.game.bots?.length) return null;
  const { game, connections } = after;
  if (game.phase === 'RESULTS') {
    const top = Math.max(...game.players.map(({ score }) => score));
    const won = game.players.filter(({ score }) => score === top);
    return game.players.map(({ score }) => score < top ? 'L' : won.length > 1 ? 'D' : 'W');
  }
  if (game.phase !== 'CLOSED' || after.forced || after.observedAt >= after.expiresAt) return null;
  if (game.slots.filter(({ owner, missed }) => owner !== null || missed).length < MIN_CARDS_READ) return null;
  if (connections.filter(({ connected }) => !connected).length !== 1) return null;
  return connections.map(({ connected }) => connected ? 'W' : 'L');
}

/** Everyone with their strength and whether they beat a person, strongest first. Worth keeping until a result changes. */
export function ranked(entries) {
  const strength = ratings(entries);
  return entries.map((entry) => ({ ...entry, strength: strength.get(entry.id), won: /[WD]/.test(entry.record),
    beatPerson: (entry.bouts ?? []).some(([opponent, result]) => opponent !== null && result === 'W') }))
    .sort((a, b) => b.won - a.won || b.strength - a.strength || b.beatPerson - a.beatPerson);
}

/**
 * The table people see, from the strongest. Everyone who played this week is on it, a win or not (2026-12-25 利用者指示). Equal people share an office, and the next ones take the office of their own place: two
 * at the top leave the second office empty. Names stop at the upper half of the people (ten when there are fewer than twenty) and
 * before a group that would pass it, so no low place is shown and no tie-break leaves anyone out. Among those, the strongest who
 * beat a person are the ministers, and everyone else starts below them. Each row tells the week's results and the learning titles the person
 * sent; no strength leaves the service.
 */
export function standings(people, ownId) {
  const own = people.find(({ id }) => id === ownId);
  const open = people.length >= MIN_PEOPLE;
  const limit = Math.min(SEATS.length, Math.max(MIN_NAMES, Math.floor(people.length / 2)));
  const groups = [];
  let count = 0;
  for (const person of open ? people : []) {
    const last = groups.at(-1);
    if (last && last.members[0].strength === person.strength && last.members[0].beatPerson === person.beatPerson) last.members.push(person);
    else if (count >= limit) break;
    else groups.push({ members: [person] });
    count++;
  }
  // Only the last group can pass the limit.
  if (count > limit) groups.at(-1).unnamed = true;
  const ministers = [];
  for (let seat = 0; seat < MINISTERS;) {
    const next = groups.find((group) => group.members[0].beatPerson && !ministers.includes(group));
    if (!next) break;
    ministers.push(next);
    next.office = SEATS[seat];
    seat += next.members.length;
  }
  const others = groups.filter((group) => !ministers.includes(group));
  others.reduce((seat, group) => { group.office = SEATS[seat]; return seat + group.members.length; }, MINISTERS);
  // With an empty minister's place the last people may find no office left.
  const table = [...ministers, ...others].filter(({ office }) => office);
  return { open, rows: table.filter(({ unnamed }) => !unnamed).flatMap(({ members, office }) => members.map(({ name, cat, record, titles }) => ({ rank: office, name, cat, record, titles: titles ?? [] }))),
    me: own ? { rank: open ? table.find(({ members }) => members.includes(own))?.office ?? REST : null, record: own.record } : null };
}
