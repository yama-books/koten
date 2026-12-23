// The full Hyakunin Isshu deck for the private service. Rooms carry poem IDs only; each client
// renders the text from its own bundled poems and refuses to play if its readings differ.
export const HYAKUNIN_POEM_IDS = Object.freeze(Array.from({ length: 100 }, (_, index) => 'p' + String(index + 1).padStart(3, '0')));
// SHA-256 of JSON [[poemId, modern ku, historical ku], ...] for p001..p100 (hyakunin-deck.test.mjs).
export const HYAKUNIN_READING_HASH = '506938de63ef8e887f7c18bbcf49331641cbf2e2434d9b6d0276243512c2148e';
export const HYAKUNIN_VERSION = 'hyakunin-v1-' + HYAKUNIN_READING_HASH;
export const HYAKUNIN_DECK_SIZE = 20;
// Each screen shows the upper verse one letter every READING_UNIT_MS from the round's start.
export const READING_UNIT_MS = 400;
// Deciding-letter counts for p001..p100, one digit each, as the app's makeCards finds them
// (tests/unit/hyakunin-battle-reading.test.ts keeps the two in step).
export const KIMARIJI_LENGTHS = '3322223332632262214231223233436322322332242332233622332313232236223431222246133312532314222352332332';
/** When the deciding letter of a poem shows, counted from the round's start. */
export function readAtFor(poemId) {
  const index = HYAKUNIN_POEM_IDS.indexOf(poemId);
  if (index < 0) throw new RangeError('Unknown poem');
  return (Number(KIMARIJI_LENGTHS[index]) - 1) * READING_UNIT_MS;
}

// Reading units of the upper and the lower verse for p001..p100, less ten, one digit each (the same test keeps them in step).
export const UPPER_UNITS = '8779777787877788777777788877878777777778877777787777778787777777777778777888777777778777777877777777';
export const LOWER_UNITS = '4544444444444444444565544445444444444544444444445444454444445444444444445444545544444444444444444454';
// The lower verse is read as well, a breath after the upper one, and time to answer remains after both (2026-12-23 利用者指示).
export const LOWER_PAUSE_MS = 1_000;
export const ANSWER_MS = 3_000;
/** When the lower verse starts and when the whole poem has been read, counted from the round's start. */
export function readingTimes(poemId) {
  const index = HYAKUNIN_POEM_IDS.indexOf(poemId);
  if (index < 0) throw new RangeError('Unknown poem');
  const lowerAt = (Number(UPPER_UNITS[index]) + 10) * READING_UNIT_MS + LOWER_PAUSE_MS;
  return { lowerAt, readEnd: lowerAt + (Number(LOWER_UNITS[index]) + 10) * READING_UNIT_MS };
}
// Every round is as long as the longest poem needs, so its length says nothing about the card.
export const FULL_ROUND_MS = Math.max(...HYAKUNIN_POEM_IDS.map((id) => readingTimes(id).readEnd)) + ANSWER_MS;

function shuffle(items) {
  const ids = [...items];
  const random = new Uint32Array(1);
  for (let i = ids.length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    do crypto.getRandomValues(random);
    while (random[0] >= limit);
    const j = random[0] % range;
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

// A narrowed range or theme travels as 100 bits in 25 hex digits; bit n stands for poem n + 1.
export const MIN_POOL = 4;
export function encodePool(numbers) {
  let bits = 0n;
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > 100) throw new RangeError('Unknown poem');
    bits |= 1n << BigInt(n - 1);
  }
  return bits.toString(16).padStart(25, '0');
}
/** The poem IDs of a pool, or null when it is malformed or holds too few poems to play. */
export function decodePool(pool) {
  if (typeof pool !== 'string' || !/^[0-9a-f]{25}$/.test(pool)) return null;
  const bits = BigInt('0x' + pool);
  const ids = HYAKUNIN_POEM_IDS.filter((_, index) => bits >> BigInt(index) & 1n);
  return ids.length >= MIN_POOL ? ids : null;
}

/** Picks distinct poem IDs uniformly at random, in a random order. */
export function drawHyakuninDeck(size = HYAKUNIN_DECK_SIZE) {
  if (!Number.isInteger(size) || size < 1 || size > HYAKUNIN_POEM_IDS.length) throw new RangeError('Invalid deck size');
  return shuffle(HYAKUNIN_POEM_IDS).slice(0, size);
}

/** A room's cards in board order, and a reading order shuffled apart from it, so the board gives nothing away. */
export function drawHyakuninRoom(size = HYAKUNIN_DECK_SIZE, pool) {
  // A pool smaller than the board plays every poem it holds.
  const ids = pool ? shuffle(pool).slice(0, size) : drawHyakuninDeck(size);
  const order = shuffle(ids);
  if (order.length > 1 && order.every((id, index) => id === ids[index])) [order[0], order[1]] = [order[1], order[0]];
  return { cards: ids.map((id) => ({ id, label: id, prompt: id, readAt: readAtFor(id), ...readingTimes(id) })), order, roundMs: FULL_ROUND_MS };
}

// The private service keeps its own admission state, apart from any earlier trial on the same Worker.
export function admissionName(env) {
  return env.HYAKUNIN_DECK === 'full' ? 'admission-private-v1' : 'admission-v1';
}

// In the private service the six-digit room number is a passphrase: it seats a named player directly.
export function passphraseJoins(env) {
  return env.HYAKUNIN_DECK === 'full';
}
// Wrong passphrases across all rooms. With at most 10 rooms of 10^6 numbers, 30 misses per
// 10 minutes leaves a guessing player about one chance in 3,000 per window.
export const PASSPHRASE_MISSES = Object.freeze({ burst: 30, refillPerSecond: 30 / 600 });

// Public play: no Access login. Each network client (an IPv4 address or an IPv6 /64) gets its own
// slow budgets for creating rooms and for wrong passphrases, on top of the shared limits.
export function publicPlay(env) { return passphraseJoins(env) && env.KARUTA_PUBLIC === 'open'; }
export const PUBLIC_LIMITS = Object.freeze({
  create: Object.freeze({ burst: 6, refillPerSecond: 6 / 3600, idleMs: 3_600_000 }),
  misses: Object.freeze({ burst: 10, refillPerSecond: 10 / 600, idleMs: 600_000 }),
  // Spent only when a random match finds nobody waiting and opens a room of its own.
  match: Object.freeze({ burst: 10, refillPerSecond: 10 / 3600, idleMs: 3_600_000 }),
});
// Random matches leave this many of the day's rooms for friends.
export const ROOMS_KEPT_FOR_FRIENDS = 10;
