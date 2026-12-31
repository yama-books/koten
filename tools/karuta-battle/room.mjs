export const ROOM_TTL = 15 * 60_000;
const FIRST_COUNTDOWN = 3_000;
const NEXT_COUNTDOWN = 1_000;
export const ROUND_DURATION = 10_000;
export const MAX_ROUND_DURATION = 30_000;
const REVIEW_DURATION = 1_000;

/** A room that reads the whole poem sets a longer round of its own. */
export const roundDuration = (state) => state.roundMs ?? ROUND_DURATION;

export function worstCaseMatchDuration(cardCount, roundMs = ROUND_DURATION) {
  return FIRST_COUNTDOWN + (cardCount - 1) * NEXT_COUNTDOWN + cardCount * (roundMs + REVIEW_DURATION);
}

function isId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

// CPU seats. The timing follows the app's ten CPU steps. A card may say when its deciding letter
// shows (readAt, from the round's start); a card that does not gets BOT_READ_MS to read the prompt.
// Keep this table in step with packages/hyakunin/src/karuta/cpu/strength.ts.
export const BOT_READ_MS = 1_000;
export const BOT_LEVELS = Object.freeze({
  1: [4800, 0.38, 0.06], 2: [3300, 0.27, 0.05], 3: [2700, 0.21, 0.045], 4: [1900, 0.13, 0.04], 5: [1400, 0.09, 0.035],
  6: [800, 0.04, 0.03], 7: [600, 0.025, 0.02], 8: [450, 0.012, 0.015], 9: [350, 0.004, 0.01], 10: [220, 0, 0.005],
});
// Where the lower verse is read too, the easy steps wait for it: the share of cards still taken on the upper verse,
// the share left until the reading has ended, and the part of the lower verse in which the rest are taken.
// Keep this table in step with cpuWaits in the same file.
export const BOT_WAITS = Object.freeze({ 1: [0.07, 0.42, 0.5, 1], 2: [0.18, 0.12, 0.32, 0.9], 3: [0.32, 0, 0.15, 0.75] });
// 猫 (c504), the strongest CPU, plays only at the top step: about 0.1 second, with no misses or faults.
const CAT = Object.freeze([100, 0, 0]);
export const MAX_BOTS = 2;
export const isBotId = (value) => typeof value === 'string' && /^c\d{3}$/.test(value);
export const isBotLevel = (value) => Number.isInteger(value) && value >= 1 && value <= 10;
/** A room starts with up to two CPUs; filling empty seats at the start can bring the total to three beside one person. */
export const MAX_FILLED_BOTS = 3;
export const validBots = (bots, max = MAX_BOTS) => Array.isArray(bots) && bots.length <= max &&
  bots.every((bot) => bot && typeof bot === 'object' && Object.keys(bot).length === 2 && isBotId(bot.id) && isBotLevel(bot.level)) &&
  new Set(bots.map(({ id }) => id)).size === bots.length;

function random(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** When a CPU seat moves in the open round, in game time; a fault comes before any take. */
export function botPlan(state, bot) {
  const [delay, missRate, faultRate] = bot.id === 'c504' && bot.level === 10 ? CAT : BOT_LEVELS[bot.level];
  const draw = random(`${state.botSeed}:${state.matchId}:${state.roundIndex}:${bot.seat}`);
  const slot = state.slots.find(({ id }) => id === state.order[state.roundIndex]);
  const readAt = slot?.readAt ?? BOT_READ_MS;
  const missed = draw() < missRate;
  const wait = slot?.lowerAt === undefined ? undefined : BOT_WAITS[bot.level];
  if (wait) {
    const [upper, end, from, to] = wait;
    const part = draw();
    // The quickest CPU takes the card, so each goes early less often to keep the table at the step's share.
    if (part >= 1 - Math.pow(1 - upper, 1 / state.bots.length)) {
      const after = Math.round(part >= 1 - end ? slot.readEnd + 300 + 1200 * draw()
        : slot.lowerAt + (slot.readEnd - slot.lowerAt) * (from + (to - from) * draw()));
      return missed || after >= roundDuration(state) ? null : { kind: 'take', after, at: state.roundStartAt + after };
    }
  }
  const take = missed ? null : Math.round(readAt + delay * (0.7 + draw() * 0.6));
  const fault = draw() < faultRate ? Math.round(400 + draw() * Math.max(200, (take ?? 4000) - 500)) : null;
  const move = fault !== null && (take === null || fault < take) ? { kind: 'fault', after: fault } : take === null ? null : { kind: 'take', after: take };
  return move && move.after < roundDuration(state) ? { ...move, at: state.roundStartAt + move.after } : null;
}

export const isBotSeat = (state, seat) => (state.bots ?? []).some((bot) => bot.seat === seat);
export const humanCount = (state) => state.capacity - (state.bots?.length ?? 0);

function nextBotMove(state) {
  if (state.phase !== 'ROUND_OPEN' || !state.bots?.length) return null;
  let next = null;
  for (const bot of state.bots) {
    if (state.players.find(({ seat }) => seat === bot.seat)?.attempted) continue;
    const plan = botPlan(state, bot);
    if (plan && plan.at < state.until && (!next || plan.at < next.at)) next = { ...plan, seat: bot.seat };
  }
  return next;
}

/** The game time of the next CPU move, or null. */
export const nextBotAt = (state) => nextBotMove(state)?.at ?? null;

function botMove(state, move) {
  const take = move.kind === 'take';
  const players = state.players.map((entry) => entry.seat === move.seat
    ? { ...entry, attempted: true, score: entry.score + Number(take) } : entry);
  if (take) return resolveRound(state, players, move.seat, move.at);
  if (players.every(({ attempted }) => attempted)) return resolveRound(state, players, null, move.at);
  return update(state, { players }, move.at);
}

export function createRoom({ capacity, cards, order, matchId, bots = [], botSeed = 0, roundMs }) {
  if (roundMs !== undefined && !(Number.isSafeInteger(roundMs) && roundMs > 0 && roundMs <= MAX_ROUND_DURATION)) throw new TypeError('Expected a round length');
  if (![2, 3, 4].includes(capacity) || !isId(matchId)) {
    throw new TypeError('Expected a capacity of 2–4 and a match ID');
  }
  if (!validBots(bots) || capacity - bots.length < 2 || !Number.isSafeInteger(botSeed)) {
    throw new TypeError('Expected at most two CPU seats beside two players');
  }
  if (!Array.isArray(cards) || cards.length === 0 || !Array.isArray(order)) {
    throw new TypeError('Expected cards and their round order');
  }

  const slots = Array.from(cards, (card) => {
    if (!card || !isId(card.id) || typeof card.prompt !== 'string' || typeof card.label !== 'string') {
      throw new TypeError('Expected a card ID, prompt, and label');
    }
    if (card.readAt !== undefined && !(Number.isSafeInteger(card.readAt) && card.readAt >= 0 && card.readAt < ROUND_DURATION)) {
      throw new TypeError('Expected the deciding letter within the round');
    }
    if (card.lowerAt !== undefined && !(Number.isSafeInteger(card.lowerAt) && Number.isSafeInteger(card.readEnd) &&
        card.lowerAt >= 0 && card.readEnd > card.lowerAt && card.readEnd < (roundMs ?? ROUND_DURATION))) {
      throw new TypeError('Expected the whole reading within the round');
    }
    return { id: card.id, label: card.label, prompt: card.prompt, ...(card.readAt !== undefined && { readAt: card.readAt }),
      ...(card.lowerAt !== undefined && { lowerAt: card.lowerAt, readEnd: card.readEnd }), owner: null, missed: false };
  });
  const cardIds = new Set(slots.map(({ id }) => id));
  if (cardIds.size !== slots.length || order.length !== slots.length ||
      new Set(order).size !== slots.length || !Array.from(order).every((id) => cardIds.has(id))) {
    throw new TypeError('Round order must contain each card ID exactly once');
  }

  // CPU seats come last, already seated and ready.
  const seated = bots.map((bot, index) => ({ seat: capacity - bots.length + index + 1, id: bot.id, level: bot.level }));
  return {
    phase: 'LOBBY',
    revision: 0,
    matchId,
    capacity,
    ...(roundMs !== undefined ? { roundMs } : {}),
    ...(seated.length ? { bots: seated, botSeed } : {}),
    players: seated.map(({ seat }) => ({ seat, ready: true, score: 0, attempted: false, requestIds: [] })),
    slots,
    order: [...order],
    roundIndex: -1,
    roundStartAt: null,
    until: null,
    lastChangeAt: 0,
  };
}

/**
 * Seat CPUs in every seat nobody took and start at once (2026-12-21 利用者指示: 集まらなかったら CPU で埋めて始める).
 * The caller checks who may ask; this checks the seats and the CPUs.
 */
export function fillWithBots(state, bots, at) {
  if (state.phase !== 'LOBBY') throw new TypeError('Seats are filled only before the match');
  const empty = Array.from({ length: state.capacity }, (_, index) => index + 1)
    .filter((seat) => !state.players.some((player) => player.seat === seat));
  const all = [...(state.bots ?? []).map(({ id, level }) => ({ id, level })), ...(Array.isArray(bots) ? bots : [])];
  if (!empty.length || !Array.isArray(bots) || bots.length !== empty.length || !validBots(all, MAX_FILLED_BOTS)) {
    throw new TypeError('Expected one CPU for each empty seat');
  }
  const seated = [...(state.bots ?? []), ...bots.map((bot, index) => ({ seat: empty[index], id: bot.id, level: bot.level }))]
    .sort((first, second) => first.seat - second.seat);
  const players = [...state.players, ...empty.map((seat) => ({ seat, ready: true, score: 0, attempted: false, requestIds: [] }))]
    .sort((first, second) => first.seat - second.seat);
  // A room made without CPUs has no seed; the match ID gives one that every replay agrees on.
  const botSeed = state.botSeed ?? Math.floor(random(state.matchId)() * 0x1_0000_0000);
  return startCountdown({ ...state, bots: seated, botSeed }, players, at);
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
  for (;;) {
    const bot = nextBotMove(state);
    if (bot && bot.at <= now && bot.at < ROOM_TTL) {
      state = botMove(state, bot);
      continue;
    }
    if (!(state.until !== null && state.until <= now && state.until < ROOM_TTL)) break;
    const at = state.until;
    switch (state.phase) {
      case 'COUNTDOWN':
        state = update(state, { phase: 'ROUND_OPEN', until: at + roundDuration(state) }, at);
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
  if (!event || !Number.isInteger(event.seat) || event.seat < 1 || event.seat > state.capacity || isBotSeat(state, event.seat)) {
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
    ...(state.bots ? { bots: state.bots.map(({ seat, id, level }) => ({ seat, id, level })) } : {}),
    players: state.players.map(({ seat, ready, score, attempted }) => ({ seat, ready, score, attempted })),
    slots: state.slots.map(({ id, label, owner, missed }) => ({ id, label, owner, missed })),
    prompt: showPrompt ? state.slots.find(({ id }) => id === state.order[state.roundIndex]).prompt : null,
    until: state.until,
  };
}
