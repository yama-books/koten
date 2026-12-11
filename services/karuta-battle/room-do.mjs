import { Buckets, DATASET, LOBBY_MS, capability, randomId } from './admission-policy.mjs';
import { MAX_INPUT_BYTES, parseClientMessage } from './protocol.mjs';
import { createRoomState, forceCloseRoom, isCurrentConnection } from './room.mjs';
import { RoomRuntime } from './room-runtime.mjs';

import { LOCAL_HYAKUNIN_VERSION, LOCAL_POEM_IDS } from './hyakunin-local.mjs';

const RESULTS_MS = 120_000;
const ROOM_MESSAGES = 2_000;
const MESSAGE_BLOCK = 32;
const cards = Array.from('abc', (id) => ({ id, label: id, prompt: `fiction-${id}` }));

const hyakuninCards = LOCAL_POEM_IDS.map((id) => ({ id, label: id, prompt: id }));

function idleAt(state) {
  const lastChange = state.createdAt + state.game.lastChangeAt;
  if (state.game.phase === 'LOBBY') return lastChange + LOBBY_MS;
  if (state.game.phase === 'RESULTS') return lastChange + RESULTS_MS;
  return Infinity;
}

export class RoomDO extends RoomRuntime {
  constructor(ctx, env) {
    super(ctx, env);
    this.buckets = new Buckets(8);
    this.remaining = 0;
    this.store.sql.exec('CREATE TABLE IF NOT EXISTS message_budget (id INTEGER PRIMARY KEY, reserved INTEGER NOT NULL)');
  }

  deadline(state) {
    const deadline = super.deadline(state);
    return deadline === null ? null : Math.min(deadline, idleAt(state));
  }

  tick(state, now) {
    const idle = idleAt(state);
    if (idle <= now && idle < state.expiresAt) return forceCloseRoom(state, idle);
    const next = super.tick(state, now);
    return idleAt(next) <= now ? forceCloseRoom(next, idleAt(next)) : next;
  }

  onClosed(roomId) {
    this.store.sql.exec('DELETE FROM message_budget WHERE id = 1');
    this.ctx.waitUntil(this.env.ADMISSION.getByName('admission-v1').retire(roomId).catch(() => {}));
  }

  async allowMessage(state, connection, message, now, ws) {
    if (!isCurrentConnection(state, connection)) return true;
    if (this.remaining === 0) {
      const used = this.store.sql.exec('SELECT reserved FROM message_budget WHERE id = 1').toArray()[0]?.reserved ?? 0;
      this.remaining = Math.min(MESSAGE_BLOCK, ROOM_MESSAGES - used);
      if (this.remaining === 0) {
        await this.closeRoom(now);
        return false;
      }
      // Pay for a block before accepting it; a restart can discard unused allowance.
      this.store.sql.exec(`INSERT INTO message_budget VALUES (1, ?)
        ON CONFLICT(id) DO UPDATE SET reserved = excluded.reserved`, used + this.remaining);
    }
    this.remaining--;
    const clock = typeof message === 'string' && message.length <= MAX_INPUT_BYTES &&
      parseClientMessage(message).message?.type === 'CLOCK_PING';
    if (this.buckets.take(`${connection.seat}:${clock ? 'clock' : 'game'}`, now, clock ? 4 : 2, clock ? 12 : 8)) return true;
    this.send(ws, { v: 1, type: 'ERROR', revision: state.game.revision, serverNow: now, payload: { code: 'RATE_LIMIT' } });
    return false;
  }

  initialRoom({ roomId, createdAt, capacity }) {
    const hyakunin = this.env.LOCAL_HYAKUNIN_DECK === '1';
    const deck = hyakunin ? hyakuninCards : cards;
    return createRoomState({ roomId, datasetVersion: hyakunin ? LOCAL_HYAKUNIN_VERSION : DATASET,
      createdAt, capacity, cards: deck, order: deck.map(({ id }) => id), matchId: randomId(), requireRoundAck: true });
  }

  fetch(request) {
    return this.enqueue(async () => {
      const url = new URL(request.url);
      const roomId = request.headers.get('X-Room');
      const member = request.headers.get('X-Member');
      const seat = Number(request.headers.get('X-Seat'));
      const capacity = Number(request.headers.get('X-Capacity'));
      const createdAt = Number(request.headers.get('X-Created'));
      if (url.origin !== 'http://room.internal' || url.pathname !== '/connect' || url.search ||
          request.headers.get('Upgrade') !== 'websocket' || !capability(roomId) || !capability(member) ||
          ![2, 3, 4].includes(capacity) || !Number.isInteger(seat) || seat < 1 || seat > capacity ||
          !request.headers.has('X-Created') || !Number.isSafeInteger(createdAt) || createdAt < 0) {
        return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
      }
      const now = this.now();
      await this.step(now);
      if (this.room === null || now < createdAt || (!this.room && now >= createdAt + LOBBY_MS)) {
        return Response.json({ code: 'ROOM_EXPIRED' }, { status: 410 });
      }
      const before = this.room ?? this.initialRoom({ roomId, createdAt, capacity });
      return this.connect(before, before, seat, now, member);
    });
  }

  // These methods are callable only through the private DO binding.
  admissionStatus() {
    return this.enqueue(async () => {
      await this.step(this.now());
      if (this.room === undefined) return null;
      if (this.room === null) return { phase: 'CLOSED' };
      const { game, connections } = this.room;
      return { phase: game.phase, members: connections.map((entry, index) => ({
        id: entry.admissionId, occupied: game.players.some(({ seat }) => seat === index + 1),
      })) };
    });
  }

  shutdown() {
    return this.enqueue(async () => {
      await this.closeRoom(this.now());
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.readyState === 1) ws.close(1000, 'Room closed');
      }
    });
  }
}
