import { createRoom, reduce, roundId, ROUND_DURATION, ROOM_TTL, snapshot } from '../../tools/karuta-battle/room.mjs';
import { byteLength, isCounter, isId, MAX_SNAPSHOT_BYTES, parseClientMessage, PROTOCOL_VERSION } from './protocol.mjs';

const STORAGE_VERSION = 1;
const MAX_CARDS = 20;
export const MAX_REQUESTS_PER_SEAT = 512;
const EPOCH = 1;
const timedPhases = new Set(['COUNTDOWN', 'ROUND_OPEN', 'ROUND_REVIEW']);

export function createRoomState({ roomId, datasetVersion, createdAt, capacity, cards, order, matchId }) {
  if (![roomId, datasetVersion, matchId].every(isId) || !isCounter(createdAt) ||
      !Number.isSafeInteger(createdAt + ROOM_TTL + ROUND_DURATION)) {
    throw new TypeError('Invalid room metadata');
  }
  const game = createRoom({ capacity, cards, order, matchId });
  if (game.slots.length > MAX_CARDS || game.slots.some(({ id, label, prompt }) =>
    !isId(id) || byteLength(JSON.stringify(label)) > 256 || byteLength(JSON.stringify(prompt)) > 1024)) {
    throw new TypeError('Deck exceeds room limits');
  }
  return {
    storageVersion: STORAGE_VERSION,
    roomId,
    datasetVersion,
    createdAt,
    expiresAt: createdAt + ROOM_TTL,
    observedAt: createdAt,
    game,
    connections: Array.from({ length: capacity }, () => ({ generation: 0, requests: [] })),
  };
}

export const encodeRoomState = (state) => JSON.stringify(state);

// This storage format is private. The caller supplies only its own committed record.
export function restoreRoomState(text) {
  const state = JSON.parse(text);
  if (state?.storageVersion !== STORAGE_VERSION) throw new TypeError('Unsupported room storage version');
  const { createdAt, expiresAt, observedAt, game, connections } = state;
  if (![state.roomId, state.datasetVersion, game?.matchId].every(isId) ||
      ![createdAt, expiresAt, observedAt, game?.revision, game?.lastChangeAt].every(isCounter) ||
      expiresAt !== createdAt + ROOM_TTL || observedAt < createdAt ||
      game.lastChangeAt > Math.min(observedAt - createdAt, ROOM_TTL) ||
      !Array.isArray(game.players) || !Array.isArray(game.slots) || !Array.isArray(game.order) ||
      ![2, 3, 4].includes(game.capacity) || !Array.isArray(connections) || connections.length !== game.capacity ||
      connections.some((entry) => !isCounter(entry?.generation) || !Array.isArray(entry.requests) ||
        entry.requests.length > MAX_REQUESTS_PER_SEAT)) {
    throw new TypeError('Invalid room storage record');
  }
  const live = observedAt < expiresAt;
  const validDeadline = timedPhases.has(game.phase)
    ? live && isCounter(game.until) && game.until > observedAt - createdAt && isCounter(game.roundStartAt)
    : ['LOBBY', 'RESULTS', 'CLOSED'].includes(game.phase) && game.until === null && (game.phase !== 'CLOSED') === live;
  if (!validDeadline) {
    throw new TypeError('Invalid room storage phase or deadline');
  }
  return state;
}

export function nextDeadline(state) {
  if (state.game.phase === 'CLOSED') return null;
  return state.game.until === null ? state.expiresAt : Math.min(state.expiresAt, state.createdAt + state.game.until);
}

export function tickRoom(state, now) {
  if (!isCounter(now)) throw new RangeError('Expected server epoch milliseconds');
  if (now <= state.observedAt || state.game.phase === 'CLOSED') return state;
  const game = reduce(state.game, null, now - state.createdAt);
  return { ...state, observedAt: now, game };
}

function replaceConnection(state, seat, entry) {
  const connections = state.connections.slice();
  connections[seat - 1] = entry;
  return { ...state, connections };
}

// Called only after the transport authorizes a seat, including on replacement of a socket.
export function bindSeat(state, seat, now) {
  const entry = isCounter(seat) && state.connections[seat - 1];
  if (!entry || !isCounter(entry.generation + 1)) throw new RangeError('Invalid seat or generation');
  if (now < state.observedAt) throw new RangeError('Server clock moved backward');
  state = tickRoom(state, now);
  if (state.game.phase === 'CLOSED' || (entry.generation === 0 && state.game.phase !== 'LOBBY')) {
    throw new RangeError('Seat unavailable');
  }
  const generation = entry.generation + 1;
  const game = reduce(state.game, { type: 'JOIN', seat }, now - state.createdAt);
  return {
    state: replaceConnection({ ...state, game }, seat, { ...entry, generation }),
    connection: { roomId: state.roomId, seat, generation },
  };
}

function envelope(state, type, payload, requestId) {
  const { game } = state;
  return {
    v: PROTOCOL_VERSION,
    type,
    revision: game.revision,
    serverNow: state.observedAt,
    matchId: game.matchId,
    ...(timedPhases.has(game.phase) ? { roundId: roundId(game), epoch: EPOCH } : {}),
    ...(requestId === undefined ? {} : { requestId }),
    payload,
  };
}

export function publicSnapshot(state, requestId) {
  const { phase, capacity, players, slots, prompt } = snapshot(state.game);
  const active = phase === 'COUNTDOWN' || phase === 'ROUND_OPEN';
  const startAt = active ? state.createdAt + state.game.roundStartAt : null;
  const deadlineAt = active ? Math.min(startAt + ROUND_DURATION, state.expiresAt) : null;
  const message = envelope(state, 'SNAPSHOT', {
    phase, capacity, players, slots, prompt, startAt, deadlineAt,
    nextDeadlineAt: nextDeadline(state), expiresAt: state.expiresAt, datasetVersion: state.datasetVersion,
  }, requestId);
  if (byteLength(JSON.stringify(message)) > MAX_SNAPSHOT_BYTES) throw new RangeError('Snapshot too large');
  return message;
}

function tapError(state, player, { matchId, roundId: requestedRound, epoch, payload }) {
  const { game } = state;
  if (matchId !== game.matchId || requestedRound !== roundId(game) || epoch !== EPOCH ||
      !timedPhases.has(game.phase)) return 'STALE_ROUND';
  const elapsed = state.observedAt - state.createdAt;
  if (elapsed < game.roundStartAt) return 'TOO_EARLY';
  if (elapsed >= game.roundStartAt + ROUND_DURATION) return 'TOO_LATE';
  if (game.phase !== 'ROUND_OPEN') return 'STALE_ROUND';
  if (player.attempted) return 'ALREADY_ATTEMPTED';
  if (!game.slots.some(({ id, owner, missed }) => id === payload.poemId && owner === null && !missed)) {
    return 'INVALID_CARD';
  }
  return null;
}

function applyAction(state, message, seat) {
  const { game } = state;
  const { type, requestId, payload } = message;
  const player = game.players.find((entry) => entry.seat === seat);
  const code = type === 'TAP' ? tapError(state, player, message) : game.phase !== 'LOBBY' ? 'INVALID_PHASE' : null;
  if (code) return { state, reply: envelope(state, 'ERROR', { code }, requestId) };

  const nextGame = reduce(game, { ...message, seat, poemId: payload.poemId }, state.observedAt - state.createdAt);
  state = nextGame === game ? state : { ...state, game: nextGame };
  if (type === 'READY') return { state, reply: envelope(state, 'PLAYER_STATE', { ready: true }, requestId) };
  const score = nextGame.players.find((entry) => entry.seat === seat).score;
  return { state, reply: envelope(state, 'TAP_RESULT', { outcome: score > player.score ? 'CORRECT' : 'WRONG' }, requestId) };
}

function handleAction(state, message, seat, entry) {
  const { type, requestId, matchId, roundId: requestedRound, epoch, payload } = message;
  const command = JSON.stringify([type, matchId, requestedRound, epoch, payload.poemId]);
  const previous = entry.requests.find((request) => request.id === requestId);
  if (previous?.command === command) return { state, reply: structuredClone(previous.reply) };
  if (previous || entry.requests.length >= MAX_REQUESTS_PER_SEAT) {
    const code = previous ? 'REQUEST_ID_REUSED' : 'RATE_LIMIT';
    return { state, reply: envelope(state, 'ERROR', { code }, requestId) };
  }

  const result = applyAction(state, message, seat);
  const requests = [...entry.requests, { id: requestId, command, reply: structuredClone(result.reply) }];
  return { state: replaceConnection(result.state, seat, { ...entry, requests }), reply: result.reply };
}

export function handleMessage(state, connection, text, receivedAt) {
  const beforeRevision = state.game.revision;
  const seat = connection?.seat;
  const entry = isCounter(seat) && state.connections[seat - 1];
  const validSeat = connection?.roomId === state.roomId && entry &&
    entry.generation > 0 && entry.generation === connection.generation;
  const clockError = !isCounter(receivedAt) || receivedAt < state.observedAt;
  if (!clockError) state = tickRoom(state, receivedAt);
  const finish = (result) => ({ ...result, publish: result.state.game.revision !== beforeRevision });
  if (!validSeat) {
    const reply = { v: PROTOCOL_VERSION, type: 'ERROR', revision: 0, serverNow: state.observedAt,
      payload: { code: 'RECONNECT_REQUIRED' } };
    return finish({ state, reply });
  }
  const error = (code, requestId) => finish({ state, reply: envelope(state, 'ERROR', { code }, requestId) });
  if (state.game.phase === 'CLOSED') return error('ROOM_EXPIRED');
  if (clockError) return error('CLOCK_REGRESSION');

  const parsed = parseClientMessage(text);
  if (parsed.error) return error(parsed.error);
  const { message } = parsed;
  const { type, requestId, payload } = message;
  if (type === 'SYNC_REQUEST') return finish({ state, reply: publicSnapshot(state, requestId) });
  if (type === 'CLOCK_PING') return finish({ state, reply: envelope(state, 'CLOCK_PONG', {
    clientStamp: payload.clientStamp, seq: payload.seq, serverReceiveAt: receivedAt, serverSendAt: receivedAt,
  }, requestId) });
  return finish(handleAction(state, message, seat, entry));
}
