import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdmissionSimulation } from './admission.mjs';
import { createTable } from './fake-transport.mjs';

test('10 isolated rooms × 4 seats × 20 cards × 2 simulated matches', () => {
  const gate = new AdmissionSimulation();
  const rooms = Array.from({ length: 10 }, (_, i) => {
    const roomId = 'room-' + i;
    assert.ok(gate.reserve({ requestId: roomId, roomId, seats: 4 }, 0).ok);
    return roomId;
  });
  const deck = Array.from({ length: 20 }, (_, i) =>
    ({ id: String(i), prompt: 'question-' + i, label: 'card-' + i }));
  const matches = new Set();
  let elapsed = 0;
  for (let m = 0; m < 2; m++) {
    const games = rooms.map((roomId, i) => {
      const order = deck.map((_, j) => String((j + i + m) % 20));
      const table = createTable(4, deck, order);
      const views = [];
      const seats = [1, 2, 3, 4].map(seat => {
        const port = table.connect(seat);
        port.subscribe(view => { views[seat - 1] = view; });
        port.ready();
        return port;
      });
      matches.add(views[0].matchId);
      return { table, seats, views, order, roomId };
    });
    for (let j = 0; j < 20; j++) {
      for (const { table, seats, views, order, roomId } of games) {
        table.advanceBy(j === 0 ? 3000 : 2000);
        assert.ok(gate.room(roomId, elapsed + table.now()));
        const open = views[0];
        assert.equal(open.prompt, 'question-' + order[j]);
        for (let k = 0; k < 4; k++) seats[(k + j) % 4].tap(order[j], open);
        for (const view of views) assert.equal(view.slots[Number(order[j])].owner, j % 4 + 1);
      }
    }
    for (const { table, views } of games) {
      table.advanceBy(1000);
      assert.equal(views[0].phase, 'RESULTS');
      assert.deepEqual(views[0].players.map(p => p.score), [5, 5, 5, 5]);
    }
    elapsed += games[0].table.now();
  }
  assert.equal(matches.size, 20);
  assert.equal(gate.inspect(900000).seats, 0);
});
