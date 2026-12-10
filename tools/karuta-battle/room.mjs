export const ROOM_TTL = 15 * 60_000;
const FIRST_COUNTDOWN = 3_000;
const NEXT_COUNTDOWN = 1_000;
export const ROUND_DURATION = 10_000;
const REVIEW_DURATION = 1_000;

export function worstCaseMatchDuration(cardCount) {
  return FIRST_COUNTDOWN + (cardCount - 1) * NEXT_COUNTDOWN + cardCount * (ROUND_DURATION + REVIEW_DURATION);
}

function isId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

export function createRoom({ capacity, cards, order, matchId }) {
  if (![2, 3, 4].includes(capacity) || !isId(matchId)) {
    throw new TypeError('Expected a capacity of 2–4 and a match ID');
  }
  if (!Array.isArray(cards) || cards.length === 0 || !Array.isArray(order)) {
    throw new TypeError('Expected cards and their round order');
  }

  const slots = Array.from(cards, (card) => {
    if (!card || !isId(card.id) || typeof card.prompt !== 'string' || typeof card.label !== 'string') {
      throw new TypeError('Expected a card ID, prompt, and label');
    }
    return { id: card.id, label: card.label, prompt: card.prompt, owner: null, missed: false };
  });
  const cardIds = new Set(slots.map(({ id }) => id));
  if (cardIds.size !== slots.length || order.length !== slots.length ||
      new Set(order).size !== slots.length || !Array.from(order).every((id) => cardIds.has(id))) {
    throw new TypeError('Round order must contain each card ID exactly once');
  }

  return {
    phase: 'LOBBY',
    revision: 0,
    matchId,
    capacity,
    players: [],
    slots,
    order: [...order],
    roundIndex: -1,
    roundStartAt: null,
    until: null,
    lastChangeAt: 0,
  };
}

export function update(state, changes, at) {
  return { ...state, ...changes, revision: state.revision + 1, lastChangeAt: at };
}

export function startCountdown(state, players, at) {
  const startAt = at + (state.roundIndex === -1 ? FIRST_COUNTDOWN : NEXT_COUNTDOWN);
  return update(state, {
    phase: 'COUNTDOWN',
    roundIndex: state.roundIndex + 1,
    players: players.map((player) => ({ ...player, attempted: false })),
    roundStartAt: startAt,
    until: startAt,
  }, at);
}

export function resolveRound(state, players, owner, at) {
  const answerId = state.order[state.roundIndex];
  return update(state, {
    phase: 'ROUND_REVIEW',
    until: at + REVIEW_DURATION,
    players,
    slots: state.slots.map((slot) => slot.id === answerId
      ? { ...slot, owner, missed: owner === null }
      : slot),
  }, at);
}

function advanceClock(state, now) {
  while (state.until !== null && state.until <= now && state.until < ROOM_TTL) {
    const at = state.until;
    switch (state.phase) {
      case 'COUNTDOWN':
        state = update(state, { phase: 'ROUND_OPEN', until: at + ROUND_DURATION }, at);
        break;
      case 'ROUND_OPEN':
        state = resolveRound(state, state.players, null, at);
        break;
      case 'ROUND_REVIEW':
        state = state.roundIndex + 1 === state.order.length
          ? update(state, { phase: 'RESULTS', until: null }, at)
          : startCountdown(state, state.players, at);
        break;
    }
  }
  if (now >= ROOM_TTL && state.phase !== 'CLOSED') {
    return update(state, { phase: 'CLOSED', until: null }, ROOM_TTL);
  }
  return state;
}

function tap(state, player, event, now) {
  if (state.phase !== 'ROUND_OPEN' || !player || player.attempted ||
      event.matchId !== state.matchId || event.roundId !== roundId(state) ||
      event.epoch !== 1 || !isId(event.requestId) || player.requestIds.includes(event.requestId)) {
    return state;
  }
  const slot = state.slots.find(({ id }) => id === event.poemId);
  if (!slot || slot.owner !== null || slot.missed) return state;

  const correct = slot.id === state.order[state.roundIndex];
  const players = state.players.map((entry) => entry === player
    ? {
        ...entry,
        attempted: true,
        score: entry.score + Number(correct),
        requestIds: [...entry.requestIds, event.requestId],
      }
    : entry);

  if (correct) return resolveRound(state, players, player.seat, now);
  if (players.every(({ attempted }) => attempted)) return resolveRound(state, players, null, now);
  return update(state, { players }, now);
}

export function reduce(state, event, now) {
  if (!Number.isFinite(now) || now < state.lastChangeAt) return state;
  state = advanceClock(state, now);
  if (!event || !Number.isInteger(event.seat) || event.seat < 1 || event.seat > state.capacity) {
    return state;
  }

  const player = state.players.find(({ seat }) => seat === event.seat);
  if (event.type === 'TAP') return tap(state, player, event, now);
  if (state.phase !== 'LOBBY') return state;
  if (event.type === 'JOIN' && !player) {
    const players = [...state.players, {
      seat: event.seat, ready: false, score: 0, attempted: false, requestIds: [],
    }].sort((first, second) => first.seat - second.seat);
    return update(state, { players }, now);
  }
  if (event.type === 'READY' && player && !player.ready) {
    const players = state.players.map((entry) => entry === player ? { ...entry, ready: true } : entry);
    if (players.length === state.capacity && players.every(({ ready }) => ready)) {
      return startCountdown(state, players, now);
    }
    return update(state, { players }, now);
  }
  return state;
}

export function roundId(state) {
  return state.roundIndex < 0 ? null : String(state.roundIndex + 1);
}

export function snapshot(state) {
  const showPrompt = state.phase === 'ROUND_OPEN' || state.phase === 'ROUND_REVIEW';
  return {
    phase: state.phase,
    revision: state.revision,
    matchId: state.matchId,
    roundId: roundId(state),
    epoch: state.roundIndex < 0 ? 0 : 1,
    capacity: state.capacity,
    players: state.players.map(({ seat, ready, score, attempted }) => ({ seat, ready, score, attempted })),
    slots: state.slots.map(({ id, label, owner, missed }) => ({ id, label, owner, missed })),
    prompt: showPrompt ? state.slots.find(({ id }) => id === state.order[state.roundIndex]).prompt : null,
    until: state.until,
  };
}
