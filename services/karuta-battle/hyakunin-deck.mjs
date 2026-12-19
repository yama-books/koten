// The full Hyakunin Isshu deck for the private service. Rooms carry poem IDs only; each client
// renders the text from its own bundled poems and refuses to play if its readings differ.
export const HYAKUNIN_POEM_IDS = Object.freeze(Array.from({ length: 100 }, (_, index) => 'p' + String(index + 1).padStart(3, '0')));
// SHA-256 of JSON [[poemId, modern ku, historical ku], ...] for p001..p100 (hyakunin-deck.test.mjs).
export const HYAKUNIN_READING_HASH = '506938de63ef8e887f7c18bbcf49331641cbf2e2434d9b6d0276243512c2148e';
export const HYAKUNIN_VERSION = 'hyakunin-v1-' + HYAKUNIN_READING_HASH;
export const HYAKUNIN_DECK_SIZE = 20;

/** Picks distinct poem IDs uniformly at random, in a random order. */
export function drawHyakuninDeck(size = HYAKUNIN_DECK_SIZE) {
  if (!Number.isInteger(size) || size < 1 || size > HYAKUNIN_POEM_IDS.length) throw new RangeError('Invalid deck size');
  const ids = [...HYAKUNIN_POEM_IDS];
  const random = new Uint32Array(1);
  for (let i = ids.length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    do crypto.getRandomValues(random);
    while (random[0] >= limit);
    const j = random[0] % range;
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, size);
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
});
