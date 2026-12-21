import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byteLength, MAX_INPUT_BYTES, MAX_SNAPSHOT_BYTES, parseClientMessage } from './protocol.mjs';
import { bindSeat, createRoomState, handleMessage, publicSnapshot } from './room.mjs';

const tap = { v: 1, type: 'TAP', requestId: 'req-1', matchId: 'm', roundId: '1', epoch: 1, payload: { poemId: 'b' } };
const parse = (message) => parseClientMessage(JSON.stringify(message));

test('v1 enforces the 2 KiB UTF-8 limit before JSON validation', () => {
  const text = JSON.stringify(tap).padEnd(MAX_INPUT_BYTES);
  assert.equal(byteLength(text), MAX_INPUT_BYTES);
  assert.deepEqual(parseClientMessage(text), { message: tap });
  assert.deepEqual(parseClientMessage(`${text} `), { error: 'MESSAGE_TOO_LARGE' });
  const multibyte = JSON.stringify({ ...tap, payload: { poemId: '札'.repeat(700) } });
  assert.ok(multibyte.length < MAX_INPUT_BYTES && byteLength(multibyte) > MAX_INPUT_BYTES);
  assert.deepEqual(parseClientMessage(multibyte), { error: 'MESSAGE_TOO_LARGE' });
});

test('rejects malformed types, unknown fields and all self-reported TAP authority', () => {
  for (const input of ['{', '{}', 'null', '123', '[]', new Uint8Array(), tap]) {
    assert.deepEqual(parseClientMessage(input), { error: 'INVALID_MESSAGE' });
  }
  const invalid = [
    { v: '1' }, { type: 0 }, { requestId: '' }, { requestId: 'a\n' }, { requestId: 'a'.repeat(129) },
    { roundId: null }, { epoch: -1 }, { epoch: 1.5 }, { payload: [] }, { payload: { poemId: 1 } },
    { payload: {} }, { payload: { poemId: 'b', ['__proto__']: 'synthetic' } },
  ];
  for (const [field, value] of Object.entries({ seat: 2, generation: 2, playerId: 'p', clientTime: 7,
    serverReceivedAt: 7, score: 99, correct: true })) {
    invalid.push({ [field]: value }, { payload: { poemId: 'b', [field]: value } });
  }
  for (const overrides of invalid) assert.deepEqual(parse({ ...tap, ...overrides }), { error: 'INVALID_MESSAGE' });
  assert.deepEqual(parseClientMessage(JSON.stringify(tap).replace('"epoch":1', '"epoch":1e999')),
    { error: 'INVALID_MESSAGE' });
  assert.deepEqual(parse({ ...tap, v: 2 }), { error: 'VERSION_MISMATCH' });
});

test('known deferred messages and unknown types are rejected explicitly', () => {
  const base = { v: 1, requestId: 'req', payload: {} };
  for (const type of ['SET_SETTINGS', 'UNREADY', 'BOARD_ACK', 'ROUND_ACK', 'PAUSE_NOTICE', 'LEAVE', 'KICK']) {
    assert.deepEqual(parse({ ...base, type }), { error: 'UNSUPPORTED_MESSAGE' });
  }
  assert.deepEqual(parse({ ...base, type: 'JOIN' }), { error: 'UNKNOWN_MESSAGE' });
  assert.deepEqual(parse({ ...base, type: 'READY', matchId: 'm' }), { error: 'INVALID_MESSAGE' });
  assert.deepEqual(parse({ ...base, type: 'SYNC_REQUEST', payload: { lastRevision: -1 } }), { error: 'INVALID_MESSAGE' });
  assert.deepEqual(parse({ ...base, type: 'CLOCK_PING', payload: { seq: 0, clientStamp: -1 } }), { error: 'INVALID_MESSAGE' });
});

test('rematch consent requires the result match ID and an empty payload', () => {
  const request = { v: 1, requestId: 'consent', type: 'REMATCH_READY', matchId: 'finished', payload: {} };
  assert.deepEqual(parse(request), { message: request });
  for (const change of [{ matchId: '' }, { matchId: undefined }, { roundId: '1' }, { epoch: 1 },
    { payload: { seat: 4 } }]) {
    assert.deepEqual(parse({ ...request, ...change }), { error: 'INVALID_MESSAGE' });
  }
});

test('maximum fixture board fits the public snapshot byte budget', () => {
  const id = 'a'.repeat(126);
  const cards = Array.from({ length: 20 }, (_, i) => ({ id: id + String(i).padStart(2, '0'),
    label: '札'.repeat(84), prompt: '読'.repeat(340) }));
  const config = { roomId: 'room', datasetVersion: id, matchId: id, capacity: 4, createdAt: 0, cards,
    order: cards.map((card) => card.id) };
  let state = createRoomState(config);
  let connection;
  for (let seat = 1; seat <= 4; seat++) {
    ({ state, connection } = bindSeat(state, seat, 0));
    const ready = { v: 1, type: 'READY', requestId: 'ready', payload: {} };
    state = handleMessage(state, connection, JSON.stringify(ready), 0).state;
  }
  const sync = { v: 1, type: 'SYNC_REQUEST', requestId: id, payload: { lastRevision: 0 } };
  const result = handleMessage(state, connection, JSON.stringify(sync), 3000);
  assert.equal(result.reply.payload.prompt, cards[0].prompt);
  assert.ok(byteLength(JSON.stringify(result.reply)) <= MAX_SNAPSHOT_BYTES);
  assert.equal(publicSnapshot(result.state).payload.slots.length, 20);
  assert.throws(() => createRoomState({ ...config, cards: [{ ...cards[0], label: '札'.repeat(100) }],
    order: [cards[0].id] }), TypeError);
});
