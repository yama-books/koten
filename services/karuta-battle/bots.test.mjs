import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindSeat, createRoomState, encodeRoomState, handleMessage, nextDeadline,
  publicSnapshot, restoreRoomState, tickRoom, unbindSeat } from './room.mjs';
import { BOT_LEVELS, BOT_WAITS, botPlan, createRoom } from '../../tools/karuta-battle/room.mjs';

const epochMs = 1_800_000_000_000;
const cards = Array.from('abcd', (id) => ({ id, label: id, prompt: id.toUpperCase() }));
const options = (bots, extra = {}) => ({ roomId: 'room', datasetVersion: 'fiction', matchId: 'match', createdAt: epochMs,
  capacity: 2 + bots.length, cards, order: ['a', 'b', 'c', 'd'], requireRoundAck: true, bots, botSeed: 7, ...extra });

function send(state, connection, type, requestId, at, round, payload = {}) {
  const { matchId, roundId, epoch } = round ?? {};
  return handleMessage(state, connection, JSON.stringify({ v: 1, type, requestId, payload,
    ...(round ? { matchId, roundId, epoch } : {}),
  }), epochMs + at);
}

// Two people join and ready up, then both acknowledge the first round.
function openRoom(bots, extra) {
  const first = bindSeat(createRoomState(options(bots, extra)), 1, epochMs);
  const second = bindSeat(first.state, 2, epochMs);
  let state = send(second.state, first.connection, 'READY', 'ready', 0).state;
  state = send(state, second.connection, 'READY', 'ready', 0).state;
  const round = publicSnapshot(state);
  state = send(state, first.connection, 'ROUND_ACK', 'ack-1', 100, round).state;
  state = send(state, second.connection, 'ROUND_ACK', 'ack-1', 100, round).state;
  return { state, a: first.connection, b: second.connection };
}

test('CPU seats come last, ready, present, and shown in the snapshot', () => {
  const state = createRoomState(options([{ id: 'c010', level: 4 }, { id: 'c200', level: 9 }]));
  const view = publicSnapshot(state).payload;
  assert.equal(view.capacity, 4);
  assert.deepEqual(view.bots, [{ seat: 3, id: 'c010', level: 4 }, { seat: 4, id: 'c200', level: 9 }]);
  assert.deepEqual(view.players.map(({ seat, ready }) => [seat, ready]), [[3, true], [4, true]]);
  assert.deepEqual(view.connectedSeats, [3, 4]);
  assert.throws(() => bindSeat(state, 3, epochMs), RangeError);
  assert.deepEqual(restoreRoomState(encodeRoomState(state)), state);
  assert.equal(publicSnapshot(createRoomState(options([]))).payload.bots, undefined);
});

test('room options reject more than two CPUs, fewer than two people, and unknown characters', () => {
  const room = (capacity, bots) => createRoom({ capacity, cards, order: ['a', 'b', 'c', 'd'], matchId: 'm', bots });
  assert.throws(() => room(4, [{ id: 'c001', level: 1 }, { id: 'c002', level: 1 }, { id: 'c003', level: 1 }]), TypeError);
  assert.throws(() => room(2, [{ id: 'c001', level: 1 }]), TypeError);
  assert.throws(() => room(3, [{ id: 'x1', level: 1 }]), TypeError);
  assert.throws(() => room(3, [{ id: 'c001', level: 11 }]), TypeError);
  assert.throws(() => room(4, [{ id: 'c001', level: 2 }, { id: 'c001', level: 3 }]), TypeError);
  assert.equal(room(3, [{ id: 'c001', level: 1 }]).players.length, 1);
});

test('people alone acknowledge the round; the CPU takes at its planned moment', () => {
  const { state } = openRoom([{ id: 'c010', level: 10 }]);
  assert.equal(state.lifecycle.epoch, 1);
  const open = tickRoom(state, epochMs + 3_000);
  assert.equal(open.game.phase, 'ROUND_OPEN');
  const plan = botPlan(open.game, open.game.bots[0]);
  assert.ok(plan, 'a level-10 CPU almost always moves; this seed does');
  assert.equal(nextDeadline(open), epochMs + plan.at);
  const before = tickRoom(open, epochMs + plan.at - 1);
  assert.equal(before.game.phase, 'ROUND_OPEN');
  const after = tickRoom(open, epochMs + plan.at);
  if (plan.kind === 'take') {
    assert.equal(after.game.phase, 'ROUND_REVIEW');
    assert.equal(after.game.slots.find(({ id }) => id === 'a').owner, 3);
    assert.equal(after.game.players.find(({ seat }) => seat === 3).score, 1);
  } else {
    assert.equal(after.game.players.find(({ seat }) => seat === 3).attempted, true);
  }
  assert.deepEqual(restoreRoomState(encodeRoomState(after)), after);
});

test('a person who takes first beats the CPU, and a disconnect never removes the CPU', () => {
  const { state, a, b } = openRoom([{ id: 'c010', level: 1 }]);
  const open = tickRoom(state, epochMs + 3_000);
  const round = publicSnapshot(open);
  const taken = send(open, a, 'TAP', 'tap', 3_050, round, { poemId: 'a' });
  assert.equal(taken.reply.payload.outcome, 'CORRECT');
  assert.equal(taken.state.game.slots.find(({ id }) => id === 'a').owner, 1);
  assert.equal(taken.state.game.players.find(({ seat }) => seat === 3).score, 0);
  const paused = unbindSeat(taken.state, b, epochMs + 3_100);
  assert.equal(paused.game.phase, 'PAUSED');
  assert.equal(paused.connections[2].connected, true);
  assert.equal(paused.game.players.find(({ seat }) => seat === 3).ready, true);
});

test('a whole match with CPUs ends, and stronger CPUs take more often', () => {
  const finish = (level, seed) => {
    let { state } = openRoom([{ id: 'c010', level }, { id: 'c011', level }], { botSeed: seed });
    for (let at = 200; at < 120_000 && state.game.phase !== 'RESULTS'; at += 50) {
      state = tickRoom(state, epochMs + at);
      if (state.game.phase === 'COUNTDOWN' && !state.lifecycle.acks.length) {
        const round = publicSnapshot(state);
        for (const seat of [1, 2]) {
          state = send(state, { roomId: 'room', seat, generation: 1 }, 'ROUND_ACK', `ack-round-${state.game.roundIndex}`, at, round).state;
        }
      }
    }
    assert.equal(state.game.phase, 'RESULTS');
    return state.game.players.filter(({ seat }) => seat > 2).reduce((sum, { score }) => sum + score, 0);
  };
  let weak = 0;
  let strong = 0;
  for (let seed = 1; seed <= 12; seed++) {
    weak += finish(1, seed);
    strong += finish(10, seed);
  }
  assert.equal(strong, 48, 'with no one tapping, two level-10 CPUs take every card');
  assert.ok(weak < strong);
});

test('the timing table matches the ten CPU steps of the app', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../../packages/hyakunin/src/karuta/cpu/strength.ts', import.meta.url), 'utf8');
  for (const [level, [delay, miss, fault]] of Object.entries(BOT_LEVELS)) {
    const line = source.split('\n').find((text) => text.trimStart().startsWith(`${level}: {`));
    assert.match(line, new RegExp(`delayMs: ${delay}, missRate: ${miss}, faultRate: ${fault} `));
  }
});

test('a CPU never takes before the deciding letter shows; the quickest leaves a moment after it', () => {
  const timed = cards.map((card, index) => ({ ...card, readAt: index * 400 }));
  const { state } = openRoom([{ id: 'c010', level: 10 }], { cards: timed, order: ['d', 'c', 'b', 'a'] });
  const open = tickRoom(state, epochMs + 3_000);
  const plan = botPlan(open.game, open.game.bots[0]);
  assert.equal(plan.kind, 'take', 'a level-10 CPU takes on this seed');
  // Card d shows its deciding letter 1.2 s into the round; level 10 waits 0.7–1.3 × 220 ms after that.
  const after = plan.at - open.game.roundStartAt;
  assert.ok(after >= 1_200 + 154 && after <= 1_200 + 286, String(after));
  assert.throws(() => createRoom({ capacity: 2, cards: [{ ...cards[0], readAt: 10_000 }], order: ['a'], matchId: 'm' }), TypeError);
  assert.throws(() => createRoom({ capacity: 2, cards: [{ ...cards[0], readAt: -1 }], order: ['a'], matchId: 'm' }), TypeError);
});

test('a full-deck room reads in an order of its own, apart from how the board is laid out', async () => {
  const { drawHyakuninRoom, readAtFor } = await import('./hyakunin-deck.mjs');
  const make = () => createRoomState({ ...options([]), ...drawHyakuninRoom() });
  const rooms = Array.from({ length: 5 }, make);
  for (const room of rooms) {
    const board = room.game.slots.map(({ id }) => id);
    assert.equal(board.length, 20);
    assert.deepEqual([...room.game.order].sort(), [...board].sort());
    assert.notDeepEqual(room.game.order, board);
    assert.ok(room.game.slots.every(({ id, readAt }) => readAt === readAtFor(id)));
    assert.equal(publicSnapshot(room).payload.slots.some((slot) => 'readAt' in slot), false);
  }
});

test('where the whole poem is read, the easy steps mostly wait for the lower verse and the harder ones do not', async () => {
  const { drawHyakuninRoom, FULL_ROUND_MS, readingTimes } = await import('./hyakunin-deck.mjs');
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../../packages/hyakunin/src/karuta/cpu/strength.ts', import.meta.url), 'utf8');
  for (const [level, [upper, end, from, to]] of Object.entries(BOT_WAITS)) {
    assert.ok(source.includes(`  ${level}: { upper: ${upper}, end: ${end}, from: ${from}, to: ${to}, `), `step ${level}`);
  }
  const share = (level) => {
    let early = 0;
    let taken = 0;
    for (let botSeed = 1; botSeed <= 40; botSeed++) {
      const drawn = drawHyakuninRoom();
      const { state } = openRoom([{ id: 'c010', level }], { ...drawn, botSeed });
      const open = tickRoom(state, epochMs + 3_000);
      assert.equal(publicSnapshot(open).payload.deadlineAt - publicSnapshot(open).payload.startAt, FULL_ROUND_MS);
      for (let roundIndex = 0; roundIndex < 20; roundIndex++) {
        const plan = botPlan({ ...open.game, roundIndex }, open.game.bots[0]);
        if (plan?.kind !== 'take') continue;
        taken++;
        if (plan.after < readingTimes(drawn.order[roundIndex]).lowerAt) early++;
      }
    }
    return early / taken;
  };
  assert.ok(share(1) < 0.2);
  assert.ok(share(2) < 0.35);
  assert.ok(share(3) < 0.55);
  assert.ok(share(4) > 0.95);
});
