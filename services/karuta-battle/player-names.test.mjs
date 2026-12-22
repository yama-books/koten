import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { drawNameCode, NAME_ANIMALS, NAME_RANKS, nameBook, playerName } from './player-names.mjs';
import { bindSeat, createRoomState, encodeRoomState, publicSnapshot, restoreRoomState } from './room.mjs';

test('only codes from the lists are names, whatever is sent', () => {
  assert.equal(playerName('0000'), '猫の少将');
  assert.equal(playerName('0101'), '犬の中将');
  const last = String(NAME_ANIMALS.length - 1).padStart(2, '0') + String(NAME_RANKS.length - 1).padStart(2, '0');
  assert.ok(playerName(last));
  for (const bad of ['', '000', '00000', '9900', '0099', '猫の少将', '<b>', '0000\n', 0, null, undefined, ['0000'], {}]) assert.equal(playerName(bad), null);
  for (let i = 0; i < 500; i++) assert.ok(playerName(drawNameCode()));
});

test('every name is unique and none belongs to a CPU', () => {
  const names = NAME_ANIMALS.flatMap((animal) => NAME_RANKS.map((rank) => animal + 'の' + rank));
  assert.equal(new Set(names).size, names.length);
  const cpus = readFileSync(new URL('../../packages/hyakunin/src/karuta/cpu/characters.json', import.meta.url), 'utf8');
  const taken = new Set([...cpus.matchAll(/"n":"([^"]+)"/g)].map((match) => match[1]));
  assert.ok(taken.size > 500);
  assert.deepEqual(names.filter((name) => taken.has(name)), []);
});

test('a snapshot carries the names of seated people, and nothing for those without one', () => {
  const cards = ['a', 'b'].map((id) => ({ id, label: id, prompt: id }));
  let state = createRoomState({ roomId: 'r', datasetVersion: 'd', createdAt: 1000, capacity: 2, cards, order: ['a', 'b'], matchId: 'm', requireRoundAck: true });
  state = bindSeat(state, 1, 1000).state;
  assert.equal('names' in publicSnapshot(state).payload, false);
  state.connections[0].name = '0000';
  state.connections[1].name = '0101';
  // The second seat is not taken yet.
  assert.deepEqual(publicSnapshot(restoreRoomState(encodeRoomState(state))).payload.names, { 1: '0000' });
  state = bindSeat(state, 2, 1000).state;
  assert.deepEqual(publicSnapshot(state).payload.names, { 1: '0000', 2: '0101' });
});

test('approved names are drawn once there are any, and names given earlier stay valid', () => {
  const book = nameBook({ names: [{ nameId: 'kfb1:test-001:test-002', displayName: '見本の名前', reading: 'みほんのなまえ' }] });
  assert.equal(book.drawNameCode(), 'kfb1:test-001:test-002');
  assert.equal(book.playerName('kfb1:test-001:test-002'), '見本の名前');
  assert.equal(book.playerReading('kfb1:test-001:test-002'), 'みほんのなまえ');
  assert.equal(book.playerName('0000'), '猫の少将');
  assert.equal(book.playerReading('0000'), null);
  assert.equal(book.playerName('kfb1:test-001:test-003'), null);
  assert.equal(playerName('kfb1:test-001:test-002'), null);
});
