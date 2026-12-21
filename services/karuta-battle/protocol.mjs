export const PROTOCOL_VERSION = 1;
export const MAX_INPUT_BYTES = 2 * 1024;
export const MAX_SNAPSHOT_BYTES = 16 * 1024;

const encoder = new TextEncoder();
const baseFields = ['v', 'type', 'requestId', 'payload'];
const matchFields = [...baseFields, 'matchId'];
const tapFields = [...baseFields, 'matchId', 'roundId', 'epoch'];
const unsupported = new Set([
  'SET_SETTINGS', 'UNREADY', 'BOARD_ACK', 'ROUND_ACK', 'PAUSE_NOTICE',
  'LEAVE', 'KICK',
]);

export const byteLength = (text) => encoder.encode(text).byteLength;
export const isCounter = (value) => Number.isSafeInteger(value) && value >= 0;
export const isStamp = (value) => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
export const isId = (value) => typeof value === 'string' && value.length >= 1 && value.length <= 128 &&
  !/[^A-Za-z0-9_-]/.test(value);

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

export function parseClientMessage(text, { roundAck = false } = {}) {
  if (typeof text !== 'string') return { error: 'INVALID_MESSAGE' };
  if (text.length > MAX_INPUT_BYTES || byteLength(text) > MAX_INPUT_BYTES) {
    return { error: 'MESSAGE_TOO_LARGE' };
  }

  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return { error: 'INVALID_MESSAGE' };
  }
  if (message === null || typeof message !== 'object' || Array.isArray(message) ||
      !isId(message.type) || !isId(message.requestId) || !Number.isSafeInteger(message.v)) {
    return { error: 'INVALID_MESSAGE' };
  }
  if (message.v !== PROTOCOL_VERSION) return { error: 'VERSION_MISMATCH' };

  const { type, payload } = message;
  const roundMessage = type === 'TAP' || (roundAck && type === 'ROUND_ACK');
  const matchMessage = type === 'REMATCH_READY';
  const fields = roundMessage ? tapFields : matchMessage ? matchFields : baseFields;
  if (!hasFields(message, fields) || ((roundMessage || matchMessage) && !isId(message.matchId))) {
    return { error: 'INVALID_MESSAGE' };
  }
  if (roundMessage && (!isId(message.roundId) || !isCounter(message.epoch))) {
    return { error: 'INVALID_MESSAGE' };
  }
  let valid;
  switch (type) {
    case 'READY':
    case 'REMATCH_READY':
      valid = hasFields(payload, []);
      break;
    case 'TAP':
      valid = hasFields(payload, ['poemId']) && isId(payload.poemId);
      break;
    case 'FILL_CPUS':
      // The room checks each CPU; here only the shape.
      valid = hasFields(payload, ['cpus']) && Array.isArray(payload.cpus) && payload.cpus.length >= 1 && payload.cpus.length <= 3;
      break;
    case 'ROUND_ACK':
      if (!roundAck) return { error: 'UNSUPPORTED_MESSAGE' };
      valid = hasFields(payload, []);
      break;
    case 'SYNC_REQUEST':
      valid = hasFields(payload, ['lastRevision']) && isCounter(payload.lastRevision);
      break;
    case 'CLOCK_PING':
      valid = hasFields(payload, ['clientStamp', 'seq']) && isStamp(payload.clientStamp) && isCounter(payload.seq);
      break;
    default:
      return { error: unsupported.has(type) ? 'UNSUPPORTED_MESSAGE' : 'UNKNOWN_MESSAGE' };
  }
  return valid ? { message } : { error: 'INVALID_MESSAGE' };
}
