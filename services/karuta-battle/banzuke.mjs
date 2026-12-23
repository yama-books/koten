// 週のランキング: the week, one match's stars, and the ranks. No storage here (2026-12-23 利用者指示).
const HOUR = 3_600_000;
export const WEEK_MS = 7 * 24 * HOUR;
// Weeks run from Monday 0:00 in Japan; 1970-01-05 was a Monday.
const FIRST_MONDAY = 4 * 24 * HOUR - 9 * HOUR;
export const weekOf = (now) => Math.floor((now - FIRST_MONDAY) / WEEK_MS);
export const weekStart = (week) => FIRST_MONDAY + week * WEEK_MS;

/** Only the first fifteen matches of a week count, so playing longer does not decide the order. */
export const MAX_BOUTS = 15;
/** Fewer people than this make no banzuke. */
export const MIN_PEOPLE = 5;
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

const POINTS = { W: 2, D: 1, L: 0 };
/** Stars in halves: a win is 2, a draw 1. */
export const starsOf = (record) => Array.from(record).reduce((sum, result) => sum + POINTS[result], 0);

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

/**
 * The table people see. Equal stars share an office, and the next group takes the office of its own place: two
 * at the top leave the second office empty. Names stop at the upper half of the people (ten when there are fewer
 * than twenty) and before a group that would pass it, so no low place is shown and no tie-break leaves anyone out.
 */
export function standings(entries, ownId) {
  const own = entries.find(({ id }) => id === ownId);
  const open = entries.length >= MIN_PEOPLE;
  const seats = Math.min(SEATS.length, Math.max(MIN_NAMES, Math.floor(entries.length / 2)));
  const levels = open ? [...new Set(entries.map(({ record }) => starsOf(record)))].filter((stars) => stars > 0).sort((a, b) => b - a) : [];
  const officeOf = (stars) => {
    const place = entries.filter(({ record }) => starsOf(record) > stars).length;
    return stars > 0 && place < seats ? SEATS[place] : REST;
  };
  const rows = [];
  for (const stars of levels) {
    const group = entries.filter(({ record }) => starsOf(record) === stars);
    if (rows.length + group.length > seats) break;
    rows.push(...group.map(({ name, cat, record }) => ({ rank: officeOf(stars), name, cat, stars: starsOf(record) / 2 })));
  }
  return { open, rows, me: own ? { rank: open ? officeOf(starsOf(own.record)) : null, record: own.record } : null };
}
