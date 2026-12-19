// How the cards of a room lie on the board. The host picks it when making the room;
// the room draws one angle per card so that every screen shows the same board.
export const ORIENTATIONS = ['upright', 'opposite', 'quarter', 'free'];
export const ROOM_ORIENTATIONS = [...ORIENTATIONS, 'random'];

function randomBelow(range) {
  const value = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  do crypto.getRandomValues(value);
  while (value[0] >= limit);
  return value[0] % range;
}

/** 'random' becomes one of the four orientations, chosen once per room. */
export const resolveOrientation = (value) =>
  value === 'random' ? ORIENTATIONS[randomBelow(ORIENTATIONS.length)] : ORIENTATIONS.includes(value) ? value : 'upright';

export function angleFor(orientation, below = randomBelow) {
  if (orientation === 'opposite') return below(2) * 180;
  if (orientation === 'quarter') return below(4) * 90;
  if (orientation === 'free') return below(360);
  return 0;
}

export function createLayout(orientation, ids, below = randomBelow) {
  const resolved = ORIENTATIONS.includes(orientation) ? orientation : 'upright';
  return { orientation: resolved, angles: Object.fromEntries(ids.map((id) => [id, angleFor(resolved, below)])) };
}

export function validLayout(layout, ids) {
  if (!layout || typeof layout !== 'object' || !ORIENTATIONS.includes(layout.orientation)) return false;
  const angles = layout.angles;
  if (!angles || typeof angles !== 'object' || Array.isArray(angles)) return false;
  const keys = Object.keys(angles);
  return keys.length === ids.length && ids.every((id) => Number.isInteger(angles[id]) && angles[id] >= 0 && angles[id] < 360);
}
