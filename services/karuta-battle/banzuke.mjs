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
export const MIN_PEOPLE = 10;
/** At most this many names are shown. */
export const MAX_NAMES = 10;
/** A match someone left counts only after this many cards were read. */
export const MIN_CARDS_READ = 10;
/** Court offices from the highest, one for each place (2026-12-23 利用者指示). The place itself is never shown as a number. */
export const RANKS = Object.freeze(['太政大臣', '左大臣', '右大臣', '内大臣', '大納言', '中納言', '参議', '中将', '少将', '少納言']);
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
 * at the top leave the second office empty. Names stop before the group that would pass ten, so nobody is left
 * out by a tie-break.
 */
export function standings(entries, ownId) {
  const own = entries.find(({ id }) => id === ownId);
  const open = entries.length >= MIN_PEOPLE;
  const levels = open ? [...new Set(entries.map(({ record }) => starsOf(record)))].filter((stars) => stars > 0).sort((a, b) => b - a) : [];
  const officeOf = (stars) => stars > 0 ? RANKS[entries.filter(({ record }) => starsOf(record) > stars).length] ?? REST : REST;
  const rows = [];
  for (const stars of levels) {
    const group = entries.filter(({ record }) => starsOf(record) === stars);
    if (rows.length + group.length > MAX_NAMES) break;
    rows.push(...group.map(({ name, cat, record }) => ({ rank: officeOf(stars), name, cat, stars: starsOf(record) / 2 })));
  }
  return { open, rows, me: own ? { rank: open ? officeOf(starsOf(own.record)) : null, record: own.record } : null };
}
