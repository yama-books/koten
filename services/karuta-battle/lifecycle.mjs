import { humanCount, isBotSeat, nextBotAt, reduce, resolveRound, startCountdown, update } from '../../tools/karuta-battle/room.mjs';

const ACK_LEAD = 300;
const RECONNECT_WINDOW = 20_000;
const RESERVATION_LEAD = 1_000;
const MAX_INTERRUPTS = 2;
// A room's fifteen minutes hold about four matches; the cap also bounds the stored receipts.
export const MAX_MATCHES = 5;

export const initialLifecycle = () => ({ epoch: 1, acks: [], pausedFrom: null, interruptions: 0 });

export const ackDeadline = ({ game, lifecycle }) => game.phase === 'COUNTDOWN' && lifecycle &&
  lifecycle.acks.length < humanCount(game) ? game.roundStartAt - ACK_LEAD : Infinity;

export function lifecycleDeadline(state) {
  const { createdAt, game, connections, expiresAt } = state;
  return Math.min(expiresAt, createdAt + (game.until ?? Infinity), createdAt + (nextBotAt(game) ?? Infinity), createdAt + ackDeadline(state),
    ...connections.map((entry) => entry.resumeUntil ?? Infinity));
}

function close(state, at) {
  return { ...state, game: update(state.game, { phase: 'CLOSED', until: null }, at) };
}

function reserveSameRound(game, at) {
  const startAt = at + RESERVATION_LEAD;
  return update(game, { phase: 'COUNTDOWN', roundStartAt: startAt, until: startAt }, at);
}

// CPU seats stay ready.
function clearReady(game) {
  return game.players.map((player) => ({ ...player, ready: isBotSeat(game, player.seat) }));
}

export function advanceLifecycle(state, now) {
  while (state.game.phase !== 'CLOSED') {
    const deadline = lifecycleDeadline(state);
    if (deadline > now) break;
    const at = deadline - state.createdAt;
    const { game, lifecycle } = state;
    if (deadline === state.expiresAt) return close(state, at);

    const expiredSeats = state.connections.flatMap((entry, index) => entry.resumeUntil === deadline ? [index + 1] : []);
    if (expiredSeats.length) {
      if (game.phase !== 'LOBBY') return close(state, at);
      state = {
        ...state,
        connections: state.connections.map((entry, index) => expiredSeats.includes(index + 1)
          ? { ...entry, connected: false, resumeUntil: null, requests: [] } : entry),
        game: update(game, { players: clearReady(game).filter(({ seat }) => !expiredSeats.includes(seat)) }, at),
      };
      continue;
    }

    if (at === ackDeadline(state)) {
      if (now >= state.expiresAt) return close(state, state.expiresAt - state.createdAt);
      if (lifecycle.interruptions === MAX_INTERRUPTS) return close(state, at);
      // Give clients a fresh acknowledgement window after a delayed alarm.
      const observed = now - state.createdAt;
      return { ...state, game: reserveSameRound(game, observed), lifecycle: {
        ...lifecycle, epoch: lifecycle.epoch + 1, acks: [], interruptions: lifecycle.interruptions + 1,
      } };
    }

    const next = reduce(game, null, at);
    state = { ...state, game: next, lifecycle: next.roundIndex === game.roundIndex
      ? lifecycle : { ...lifecycle, acks: [] } };
  }
  return state;
}

export function disconnect(state, connection) {
  const { game, connections, lifecycle, observedAt, createdAt, expiresAt } = state;
  const index = connection.seat - 1;
  const entry = connections[index];
  if (!lifecycle || !entry?.connected || isBotSeat(game, connection.seat) || entry.generation !== connection.generation ||
      state.roomId !== connection.roomId || game.phase === 'CLOSED') return state;

  const at = observedAt - createdAt;
  const attached = connections.slice();
  attached[index] = { ...entry, connected: false, resumeUntil: Math.min(observedAt + RECONNECT_WINDOW, expiresAt) };
  state = { ...state, connections: attached };
  if (game.phase === 'RESULTS') {
    return { ...state, lifecycle: { ...lifecycle, rematchReady: [] }, game: update(game, {}, at) };
  }
  const players = clearReady(game);
  if (game.phase === 'LOBBY' || game.phase === 'PAUSED') return { ...state, game: update(game, { players }, at) };
  if (lifecycle.interruptions === MAX_INTERRUPTS) return close(state, at);
  const settled = game.phase === 'ROUND_OPEN' ? resolveRound(game, players, null, at) : game;
  return { ...state, game: update(settled, { phase: 'PAUSED', until: null, players }, at), lifecycle: {
    ...lifecycle, pausedFrom: settled.phase, acks: [], epoch: lifecycle.epoch + 1,
    interruptions: lifecycle.interruptions + 1,
  } };
}

export function readyAfterPause(state, seat) {
  const { game, lifecycle } = state;
  const at = state.observedAt - state.createdAt;
  if (game.players.find((player) => player.seat === seat).ready) return state;
  const players = game.players.map((player) => player.seat === seat ? { ...player, ready: true } : player);
  if (!players.every((player) => player.ready)) return { ...state, game: update(game, { players }, at) };

  let next;
  if (lifecycle.pausedFrom === 'COUNTDOWN') {
    next = reserveSameRound({ ...game, players }, at);
  } else if (game.roundIndex + 1 === game.order.length) {
    next = update(game, { phase: 'RESULTS', players }, at);
  } else {
    next = startCountdown(game, players, at);
  }
  return { ...state, game: next, lifecycle: { ...lifecycle, pausedFrom: null } };
}

function reshuffle(order) {
  const shuffled = [...order];
  // 16-bit draws are rejected above the last complete range.
  const draw = new Uint16Array(1);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const size = i + 1;
    const limit = 65_536 - 65_536 % size;
    do crypto.getRandomValues(draw);
    while (draw[0] >= limit);
    const j = draw[0] % size;
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (shuffled.length > 1 && shuffled.every((id, index) => id === order[index])) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return shuffled;
}

// The seats with the most cards; more than one is a draw between them.
function winners({ players }) {
  const top = Math.max(...players.map(({ score }) => score));
  return players.filter(({ score }) => score === top).map(({ seat }) => seat);
}

export const matchesPlayed = ({ lifecycle }) => (lifecycle.series?.length ?? 0) + 1;

export function readyForRematch(state, seat) {
  const { game, lifecycle, observedAt, createdAt } = state;
  const ready = lifecycle.rematchReady ?? [];
  if (ready.includes(seat)) return state;
  const at = observedAt - createdAt;
  const rematchReady = [...ready, seat];
  if (rematchReady.length < humanCount(game)) {
    return { ...state, lifecycle: { ...lifecycle, rematchReady }, game: update(game, {}, at) };
  }
  const players = game.players.map((player) => ({
    ...player, ready: isBotSeat(game, player.seat), score: 0, attempted: false, requestIds: [],
  }));
  const next = {
    ...game, matchId: crypto.randomUUID(), order: reshuffle(game.order), roundIndex: -1,
    slots: game.slots.map((slot) => ({ ...slot, owner: null, missed: false })),
  };
  return {
    ...state, game: startCountdown(next, players, at),
    // The series lives in the room alone and goes when the room closes.
    lifecycle: { ...initialLifecycle(), firstMatchId: lifecycle.firstMatchId ?? game.matchId, series: [...lifecycle.series ?? [], winners(game)] },
  };
}
