import { createRoom, reduce, snapshot } from './room.mjs';

function shuffle(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Fictional text only. The browser hosts both ends of this offline simulation.
const deck = ['さくら', 'もみじ', 'つき', 'ほたる', 'ゆき'].map((label, i) =>
  ({ id: 'mock-' + i, prompt: label, label }));

export function createTable(capacity, cards = shuffle(deck), order = shuffle(cards.map(c => c.id))) {
  const matchId = crypto.randomUUID();
  let state = createRoom({ capacity, cards, order, matchId });
  let now = 0;
  const seats = new Set();
  const listeners = new Set();
  const queue = [];
  let sending = false;

  function dispatch(event) {
    queue.push({ event, at: now });
    if (sending) return;
    sending = true;
    try {
      while (queue.length) {
        const { event, at } = queue.shift();
        const before = state.revision;
        state = reduce(state, event, at);
        if (state.revision === before) continue;
        const view = snapshot(state);
        for (const listener of [...listeners]) listener(structuredClone(view));
      }
    } finally {
      sending = false;
    }
  }

  return {
    now: () => now,
    advanceBy(ms) {
      if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(now + ms)) throw new RangeError('clock');
      now += ms;
      if (state.until != null && now >= state.until || now >= 900_000 && state.phase !== 'CLOSED') {
        dispatch({ type: 'TICK' });
      }
    },
    connect(seat) {
      if (!Number.isInteger(seat) || seat < 1 || seat > capacity || seats.has(seat) ||
          state.phase !== 'LOBBY') throw new RangeError('seat unavailable');
      seats.add(seat);
      dispatch({ type: 'JOIN', seat });
      let serial = 0;
      return {
        subscribe(fn) {
          listeners.add(fn);
          fn(structuredClone(snapshot(state)));
          return () => listeners.delete(fn);
        },
        ready: () => dispatch({ type: 'READY', seat }),
        tap(poemId, view = snapshot(state)) {
          dispatch({ type: 'TAP', seat, matchId: view.matchId, roundId: view.roundId,
            epoch: view.epoch, poemId, requestId: String(++serial) });
        },
      };
    },
  };
}
