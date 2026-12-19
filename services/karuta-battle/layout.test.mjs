import assert from 'node:assert/strict';
import test from 'node:test';
import { angleFor, createLayout, resolveOrientation, ROOM_ORIENTATIONS, validLayout } from './layout.mjs';
import { createRoomState, publicSnapshot, encodeRoomState, restoreRoomState } from './room.mjs';

const ids = ['a', 'b', 'c', 'd'];

test('each orientation gives only its own angles', () => {
  for (let i = 0; i < 50; i++) {
    assert.equal(angleFor('upright'), 0);
    assert.ok([0, 180].includes(angleFor('opposite')));
    assert.ok([0, 90, 180, 270].includes(angleFor('quarter')));
    const free = angleFor('free');
    assert.ok(Number.isInteger(free) && free >= 0 && free < 360);
  }
});

test('random resolves once to one of the four orientations', () => {
  const seen = new Set(Array.from({ length: 200 }, () => resolveOrientation('random')));
  assert.deepEqual([...seen].sort(), ['free', 'opposite', 'quarter', 'upright']);
  assert.equal(resolveOrientation('sideways'), 'upright');
  assert.ok(ROOM_ORIENTATIONS.includes('random'));
});

test('a layout covers exactly the dealt cards', () => {
  const layout = createLayout('quarter', ids);
  assert.ok(validLayout(layout, ids));
  assert.ok(!validLayout(layout, [...ids, 'e']));
  assert.ok(!validLayout({ ...layout, orientation: 'random' }, ids));
  assert.ok(!validLayout({ orientation: 'upright', angles: { a: 0, b: 0, c: 0, d: 360 } }, ids));
});

test('the room sends the same layout to every seat and keeps it in storage', () => {
  const cards = ids.map((id) => ({ id, label: id, prompt: id }));
  const layout = createLayout('opposite', ids);
  const state = createRoomState({ roomId: 'room1', datasetVersion: 'v1', createdAt: 1000, capacity: 2,
    cards, order: ids, matchId: 'match1', requireRoundAck: true, layout });
  assert.deepEqual(publicSnapshot(state).payload.layout, layout);
  assert.deepEqual(restoreRoomState(encodeRoomState(state)).layout, layout);
  const plain = createRoomState({ roomId: 'room1', datasetVersion: 'v1', createdAt: 1000, capacity: 2,
    cards, order: ids, matchId: 'match1' });
  assert.equal(publicSnapshot(plain).payload.layout, undefined);
  assert.throws(() => createRoomState({ roomId: 'room1', datasetVersion: 'v1', createdAt: 1000, capacity: 2,
    cards, order: ids, matchId: 'match1', layout: createLayout('upright', ['a']) }));
});
