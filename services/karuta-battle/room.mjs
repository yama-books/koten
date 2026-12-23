import { createRoom, fillWithBots, isBotSeat, MAX_FILLED_BOTS, nextBotAt, MAX_ROUND_DURATION, reduce, roundDuration, roundId, ROOM_TTL, snapshot, update, validBots, worstCaseMatchDuration } from '../../tools/karuta-battle/room.mjs';
import { byteLength, isCounter, isId, MAX_SNAPSHOT_BYTES, parseClientMessage, PROTOCOL_VERSION } from './protocol.mjs';
import { validLayout } from './layout.mjs';
import { ackDeadline, advanceLifecycle, disconnect, initialLifecycle, lifecycleDeadline, matchesPlayed, MAX_MATCHES, readyAfterPause, readyForRematch } from './lifecycle.mjs';

const STORAGE_VERSION = 1;
const MAX_CARDS = 20;
export const MAX_REQUESTS_PER_SEAT = 512;
const EPOCH = 1;
const timedPhases = new Set(['COUNTDOWN', 'ROUND_OPEN', 'ROUND_REVIEW']);

export function createRoomState({ roomId, datasetVersion, createdAt, capacity, cards, order, matchId, requireRoundAck = false, layout, bots = [], botSeed = 0, roundMs }) {
  if (![roomId, datasetVersion, matchId].every(isId) || !isCounter(createdAt) ||
      !Number.isSafeInteger(createdAt + ROOM_TTL + MAX_ROUND_DURATION)) {
    throw new TypeError('Invalid room metadata');
  }
  const game = createRoom({ capacity, cards, order, matchId, bots, botSeed, roundMs });
  if (game.slots.length > MAX_CARDS || game.slots.some(({ id, label, prompt }) =>
    !isId(id) || byteLength(JSON.stringify(label)) > 256 || byteLength(JSON.stringify(prompt)) > 1024)) {
    throw new TypeError('Deck exceeds room limits');
  }
  if (layout !== undefined && !validLayout(layout, game.slots.map(({ id }) => id))) throw new TypeError('Invalid card layout');
  return {
    storageVersion: STORAGE_VERSION,
    roomId,
    datasetVersion,
    createdAt,
    expiresAt: createdAt + ROOM_TTL,
    observedAt: createdAt,
    game,
    ...(layout ? { layout } : {}),
    ...(requireRoundAck ? { lifecycle: initialLifecycle() } : {}),
    // A CPU seat never takes a socket: generation 0 cannot match a connection, and it always counts as present.
    connections: Array.from({ length: capacity }, (_, index) => ({ generation: 0, requests: [],
      ...(requireRoundAck ? { connected: isBotSeat(game, index + 1), resumeUntil: null } : {}),
    })),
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
        entry.requests.length > MAX_REQUESTS_PER_SEAT) ||
      (state.layout !== undefined && !validLayout(state.layout, game.slots.map(({ id }) => id))) ||
      // CPUs seated at creation sit last; CPUs that filled empty seats sit wherever nobody came.
      (game.bots !== undefined && (!validBots(game.bots.map(({ id, level }) => ({ id, level })), MAX_FILLED_BOTS) || game.bots.length === 0 ||
        !Number.isSafeInteger(game.botSeed) || game.capacity - game.bots.length < 1 ||
        new Set(game.bots.map(({ seat }) => seat)).size !== game.bots.length ||
        game.bots.some(({ seat }) => !Number.isInteger(seat) || seat < 1 || seat > game.capacity)))) {
    throw new TypeError('Invalid room storage record');
  }
  const live = observedAt < expiresAt;
  const idlePhases = state.lifecycle ? ['LOBBY', 'RESULTS', 'PAUSED'] : ['LOBBY', 'RESULTS'];
  const validDeadline = timedPhases.has(game.phase)
    ? live && isCounter(game.until) && game.until > observedAt - createdAt && isCounter(game.roundStartAt)
    : game.until === null && (game.phase === 'CLOSED' ? !live || !!state.lifecycle : live && idlePhases.includes(game.phase));
  if (!validDeadline) {
    throw new TypeError('Invalid room storage phase or deadline');
  }
  return state;
}

export function nextDeadline(state) {
  if (state.game.phase === 'CLOSED') return null;
  if (state.lifecycle) return lifecycleDeadline(state);
  const bot = nextBotAt(state.game);
  const until = bot === null ? state.game.until : Math.min(bot, state.game.until);
  return until === null ? state.expiresAt : Math.min(state.expiresAt, state.createdAt + until);
}

export function tickRoom(state, now) {
  if (!isCounter(now)) throw new RangeError('Expected server epoch milliseconds');
  if (now <= state.observedAt || state.game.phase === 'CLOSED') return state;
  if (state.lifecycle) return { ...advanceLifecycle(state, now), observedAt: now };
  const game = reduce(state.game, null, now - state.createdAt);
  return { ...state, observedAt: now, game };
}

export function forceCloseRoom(state, now) {
  const observedAt = Math.max(state.observedAt, Math.min(state.expiresAt, now));
  const game = update(state.game, { phase: 'CLOSED', until: null }, observedAt - state.createdAt);
  return { ...state, observedAt, game, forced: true };
}

export function unbindSeat(state, connection, now) {
  return disconnect(tickRoom(state, now), connection);
}

export function isCurrentConnection(state, connection) {
  const seat = connection?.seat;
  const entry = isCounter(seat) && state.connections[seat - 1];
  return !!(connection?.roomId === state.roomId && entry && entry.generation > 0 &&
    entry.generation === connection.generation && (!state.lifecycle || entry.connected));
}

export function reconnectRequired(serverNow) {
  return { v: PROTOCOL_VERSION, type: 'ERROR', revision: 0, serverNow, payload: { code: 'RECONNECT_REQUIRED' } };
}

function replaceConnection(state, seat, entry) {
  const connections = state.connections.slice();
  connections[seat - 1] = entry;
  return { ...state, connections };
}

// Called only after the transport authorizes a seat, including on replacement of a socket.
export function bindSeat(state, seat, now) {
  const entry = isCounter(seat) && !isBotSeat(state.game, seat) && state.connections[seat - 1];
  if (!entry || !isCounter(entry.generation + 1)) throw new RangeError('Invalid seat or generation');
  if (now < state.observedAt) throw new RangeError('Server clock moved backward');
  state = tickRoom(state, now);
  if (state.game.phase === 'CLOSED' || (entry.generation === 0 && state.game.phase !== 'LOBBY')) {
    throw new RangeError('Seat unavailable');
  }
  const replacesVote = state.game.phase === 'RESULTS' && state.lifecycle?.rematchReady?.length;
  if (state.lifecycle && entry.connected && (timedPhases.has(state.game.phase) || state.game.phase === 'PAUSED' || replacesVote)) {
    state = disconnect(state, { roomId: state.roomId, seat, generation: entry.generation });
    if (state.game.phase === 'CLOSED') throw new RangeError('Seat unavailable');
  }
  const generation = entry.generation + 1;
  let game = reduce(state.game, { type: 'JOIN', seat }, now - state.createdAt);
  const bound = state.lifecycle ? { ...state.connections[seat - 1], generation, connected: true, resumeUntil: null,
    member: game === state.game ? entry.member : generation }
    : { ...entry, generation };
  if (state.lifecycle && game === state.game && !entry.connected) {
    game = update(game, {}, now - state.createdAt);
  }
  return {
    state: replaceConnection({ ...state, game }, seat, bound),
    connection: { roomId: state.roomId, seat, generation },
  };
}

const currentEpoch = (state) => state.lifecycle?.epoch ?? EPOCH;

function envelope(state, type, payload, requestId) {
  const { game } = state;
  return {
    v: PROTOCOL_VERSION,
    type,
    revision: game.revision,
    serverNow: state.observedAt,
    matchId: game.matchId,
    ...(timedPhases.has(game.phase) ? { roundId: roundId(game), epoch: currentEpoch(state) } : {}),
    ...(requestId === undefined ? {} : { requestId }),
    payload,
  };
}

export function publicSnapshot(state, requestId) {
  const { phase, capacity, bots, players, slots, prompt } = snapshot(state.game);
  const active = phase === 'COUNTDOWN' || phase === 'ROUND_OPEN';
  const startAt = active ? state.createdAt + state.game.roundStartAt : null;
  const deadlineAt = active ? Math.min(startAt + roundDuration(state.game), state.expiresAt) : null;
  const sent = (key) => {
    const found = players.flatMap(({ seat }) => state.connections[seat - 1][key] ? [[seat, state.connections[seat - 1][key]]] : []);
    return found.length ? Object.fromEntries(found) : undefined;
  };
  const names = sent('name');
  const cats = sent('cat');
  const message = envelope(state, 'SNAPSHOT', {
    phase, capacity, ...(names ? { names } : {}), ...(cats ? { cats } : {}), ...(bots ? { bots } : {}), players, slots, prompt, startAt, deadlineAt,
    nextDeadlineAt: nextDeadline(state), expiresAt: state.expiresAt, datasetVersion: state.datasetVersion,
    ...(state.layout ? { layout: state.layout } : {}),
    ...(state.lifecycle ? {
      connectedSeats: state.connections.flatMap((entry, index) => entry.connected ? [index + 1] : []),
      ...(phase === 'RESULTS' ? { rematchReadySeats: state.lifecycle.rematchReady ?? [] } : {}),
      ...(state.lifecycle.series ? { series: state.lifecycle.series } : {}),
      ackBy: Number.isFinite(ackDeadline(state)) ? state.createdAt + ackDeadline(state) : null,
    } : {}),
  }, requestId);
  if (byteLength(JSON.stringify(message)) > MAX_SNAPSHOT_BYTES) throw new RangeError('Snapshot too large');
  return message;
}

function matchesRound(state, message) {
  return message.matchId === state.game.matchId && message.roundId === roundId(state.game) &&
    message.epoch === currentEpoch(state);
}

function tapError(state, player, message) {
  const { game } = state;
  if (!matchesRound(state, message) || !timedPhases.has(game.phase)) return 'STALE_ROUND';
  const elapsed = state.observedAt - state.createdAt;
  if (elapsed < game.roundStartAt) return 'TOO_EARLY';
  if (elapsed >= game.roundStartAt + roundDuration(game)) return 'TOO_LATE';
  if (game.phase !== 'ROUND_OPEN') return 'STALE_ROUND';
  if (player.attempted) return 'ALREADY_ATTEMPTED';
  if (!game.slots.some(({ id, owner, missed }) => id === message.payload.poemId && owner === null && !missed)) {
    return 'INVALID_CARD';
  }
  return null;
}

function applyAction(state, message, seat) {
  const { game } = state;
  const { type, requestId, payload } = message;
  const player = game.players.find((entry) => entry.seat === seat);
  const fail = (code) => ({ state, reply: envelope(state, 'ERROR', { code }, requestId) });
  if (type === 'REMATCH_READY') {
    if (message.matchId !== game.matchId) return fail('STALE_MATCH');
    if (!state.lifecycle || game.phase !== 'RESULTS') return fail('INVALID_PHASE');
    if (matchesPlayed(state) >= MAX_MATCHES) return fail('REMATCH_LIMIT');
    if (state.observedAt + worstCaseMatchDuration(game.order.length, roundDuration(game)) >= state.expiresAt) return fail('NOT_ENOUGH_TIME');
    if (game.players.length !== game.capacity || !state.connections.every(({ connected }) => connected)) {
      return fail('NOT_READY');
    }
    state = readyForRematch(state, seat);
    return { state, reply: envelope(state, 'PLAYER_STATE', { ready: true }, requestId) };
  }
  if (type === 'ROUND_ACK') {
    if (game.phase !== 'COUNTDOWN' || !matchesRound(state, message)) return fail('STALE_ROUND');
    if (!state.lifecycle.acks.includes(seat)) {
      state = { ...state, lifecycle: { ...state.lifecycle, acks: [...state.lifecycle.acks, seat] },
        game: update(game, {}, state.observedAt - state.createdAt) };
    }
    return { state, reply: envelope(state, 'PHASE', { acknowledged: true }, requestId) };
  }
  if (type === 'FILL_CPUS') {
    if (game.phase !== 'LOBBY') return fail('INVALID_PHASE');
    // The person in the lowest seat made the room, or took it over as admission does when the maker left.
    const people = game.players.filter((entry) => !isBotSeat(game, entry.seat));
    if (people[0]?.seat !== seat) return fail('NOT_HOST');
    if (!people.every(({ ready }) => ready)) return fail('NOT_READY');
    if (game.players.length === game.capacity) return fail('ROOM_FULL');
    let filled;
    try { filled = fillWithBots(game, payload.cpus, state.observedAt - state.createdAt); } catch { return fail('INVALID_CPUS'); }
    // A CPU seat never takes a socket and always counts as present.
    const connections = state.connections.map((entry, index) => isBotSeat(filled, index + 1) && !isBotSeat(game, index + 1)
      ? { ...entry, ...(state.lifecycle ? { connected: true, resumeUntil: null } : {}) } : entry);
    state = { ...state, game: filled, connections };
    return { state, reply: envelope(state, 'PLAYER_STATE', { ready: true }, requestId) };
  }
  if (type === 'READY' && game.phase === 'PAUSED') {
    if (game.players.some(({ seat: member }) => !state.connections[member - 1].connected)) return fail('NOT_READY');
    state = readyAfterPause(state, seat);
    return { state, reply: envelope(state, 'PLAYER_STATE', { ready: true }, requestId) };
  }
  const code = type === 'TAP' ? tapError(state, player, message) : game.phase !== 'LOBBY' ? 'INVALID_PHASE' : null;
  if (code) return fail(code);

  const nextGame = reduce(game, { ...message, epoch: EPOCH, seat, poemId: payload.poemId }, state.observedAt - state.createdAt);
  state = nextGame === game ? state : { ...state, game: nextGame };
  if (type === 'READY') return { state, reply: envelope(state, 'PLAYER_STATE', { ready: true }, requestId) };
  const score = nextGame.players.find((entry) => entry.seat === seat).score;
  return { state, reply: envelope(state, 'TAP_RESULT', { outcome: score > player.score ? 'CORRECT' : 'WRONG' }, requestId) };
}

function handleAction(state, message, seat, entry, receipts) {
  const { type, requestId, matchId, roundId: requestedRound, epoch, payload } = message;
  const command = JSON.stringify([type, matchId, requestedRound, epoch, payload.poemId]);
  const previous = receipts ? receipts.find(seat, requestId) : entry.requests.find((request) => request.id === requestId);
  if (previous?.command === command) return { state, reply: structuredClone(previous.reply) };
  if (previous || (receipts ? receipts.full(seat) : entry.requests.length >= MAX_REQUESTS_PER_SEAT)) {
    const code = previous ? 'REQUEST_ID_REUSED' : 'RATE_LIMIT';
    return { state, reply: envelope(state, 'ERROR', { code }, requestId) };
  }

  const result = applyAction(state, message, seat);
  const receipt = { id: requestId, command, reply: structuredClone(result.reply) };
  if (receipts) return { ...result, receipt: { seat, ...receipt } };
  const requests = [...entry.requests, receipt];
  return { state: replaceConnection(result.state, seat, { ...result.state.connections[seat - 1], requests }), reply: result.reply };
}

export function handleMessage(state, connection, text, receivedAt, receipts) {
  const beforeRevision = state.game.revision;
  const seat = connection?.seat;
  const clockError = !isCounter(receivedAt) || receivedAt < state.observedAt;
  if (!clockError) state = tickRoom(state, receivedAt);
  const finish = (result) => ({ ...result, publish: result.state.game.revision !== beforeRevision });
  if (!isCurrentConnection(state, connection)) {
    return finish({ state, reply: reconnectRequired(state.observedAt) });
  }
  const error = (code, requestId) => finish({ state, reply: envelope(state, 'ERROR', { code }, requestId) });
  if (state.game.phase === 'CLOSED') return error('ROOM_EXPIRED');
  if (clockError) return error('CLOCK_REGRESSION');

  const parsed = parseClientMessage(text, { roundAck: !!state.lifecycle });
  if (parsed.error) return error(parsed.error);
  const { message } = parsed;
  const { type, requestId, payload } = message;
  if (type === 'SYNC_REQUEST') return finish({ state, reply: publicSnapshot(state, requestId) });
  if (type === 'CLOCK_PING') return finish({ state, reply: envelope(state, 'CLOCK_PONG', {
    clientStamp: payload.clientStamp, seq: payload.seq, serverReceiveAt: receivedAt, serverSendAt: receivedAt,
  }, requestId) });
  return finish(handleAction(state, message, seat, state.connections[seat - 1], receipts));
}
