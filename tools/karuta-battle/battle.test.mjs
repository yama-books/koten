import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTable } from './fake-transport.mjs';
import { createRoom, reduce, snapshot } from './room.mjs';

const cards = Array.from('abcde', id => ({ id, label: id, prompt: id.toUpperCase() }));
const order = [...'cadbe'];

function setup(n) {
  const table = createTable(n, cards, order);
  const views = [];
  const seats = Array.from({ length: n }, (_, i) => {
    const seat = table.connect(i + 1);
    seat.subscribe(v => { views[i] = v; });
    assert.equal(views[i].phase, 'LOBBY');
    seat.ready();
    return seat;
  });
  return { table, seats, views };
}

for (const n of [2, 3, 4]) {
  test(n + ' seats: one award per 100 contenders, identical fixed slots through results', () => {
    const { table, seats, views } = setup(n);
    assert.throws(() => table.connect(1));
    assert.throws(() => table.connect(n + 1));
    assert.equal(views[0].phase, 'COUNTDOWN');
    assert.equal(views[0].prompt, null);
    assert.ok(!('order' in views[0]) && !('prompt' in views[0].slots[0]));
    views[0].slots[0].label = 'tampered';
    assert.equal(views[1].slots[0].label, 'a');
    table.advanceBy(2999);
    seats[0].tap('c');
    table.advanceBy(1);
    for (const [i, id] of order.entries()) {
      const open = views[0];
      assert.equal(open.phase, 'ROUND_OPEN');
      assert.equal(open.prompt, id.toUpperCase());
      for (let j = 0; j < 100; j++) seats[(i + j) % n].tap(id, open);
      for (const v of views) {
        assert.deepEqual(v, views[0]);
        assert.deepEqual(v.slots.map(s => s.id), [...'abcde']);
        assert.equal(v.slots.find(s => s.id === id).owner, i % n + 1);
        assert.equal(v.players.reduce((sum, p) => sum + p.score, 0), i + 1);
        assert.equal(v.players.filter(p => p.attempted).length, 1);
      }
      table.advanceBy(2000);
    }
    assert.equal(views[0].phase, 'RESULTS');
  });
}

test('wrong answer locks only that seat, no-winner round and stale messages', () => {
  const { table, seats: [a, b], views } = setup(2);
  table.advanceBy(3000);
  const first = views[0];
  a.tap('a');
  a.tap('c');
  assert.deepEqual(views[0].players.map(p => p.attempted), [true, false]);
  b.tap('b');
  assert.equal(views[0].slots[2].missed, true);
  table.advanceBy(2000);
  const second = views[0];
  for (const view of [first, { ...second, epoch: 0 }, { ...second, matchId: 'old' }]) a.tap('a', view);
  for (const id of ['c', 'unknown']) a.tap(id);
  assert.equal(views[0], second);
  a.tap('a');
  assert.equal(views[0].players[0].score, 1);
});

test('exclusive deadline and late clock notifications never extend a round', () => {
  const { table, seats, views } = setup(2);
  table.advanceBy(13000);
  seats[0].tap('c');
  assert.equal(views[0].slots[2].missed, true);
  table.advanceBy(60000);
  assert.equal(views[0].phase, 'RESULTS');
  assert.ok(views[0].slots.every(s => s.missed));
  assert.deepEqual(views[0].players.map(p => p.score), [0, 0]);
  assert.throws(() => table.advanceBy(-1));
  table.advanceBy(900000);
  assert.equal(views[0].phase, 'CLOSED');
});

test('server clock advances on input alone, duplicate request cannot claim next card', () => {
  let s = createRoom({ capacity: 2, cards, order, matchId: 'm' });
  for (const seat of [1, 2]) for (const type of ['JOIN', 'READY']) s = reduce(s, { type, seat }, 0);
  const tap = { type: 'TAP', seat: 1, requestId: 'x', matchId: 'm', roundId: '1',
    epoch: 1, poemId: 'c', score: 99, clientTime: 1 };
  const won = reduce(s, tap, 12999);
  assert.equal(snapshot(won).players[0].score, 1);
  assert.equal(snapshot(reduce(s, tap, 13000)).players[0].score, 0);
  const replay = reduce(won, { ...tap, roundId: '2', poemId: 'a' }, 14999);
  assert.equal(snapshot(replay).phase, 'ROUND_OPEN');
  assert.equal(snapshot(replay).players[0].score, 1);
});
