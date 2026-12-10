import { createRoomState, tickRoom } from '../room.mjs';
import { RoomRuntime } from '../room-runtime.mjs';

const matchId = 'm'.repeat(128);
const isLoopback = (url) => url.hostname === '127.0.0.1';
const faultModes = ['before-commit', 'after-commit'];

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const room = /^\/local\/rooms\/([A-Za-z0-9_-]{1,128})\/(connect|step|metrics|fault)$/.exec(url.pathname);
    if (env.LOCAL_ROOM_FIXTURE !== '1' || !room || !isLoopback(url) || (origin && origin !== url.origin)) {
      return new Response(null, { status: 404 });
    }
    return env.ROOM.getByName(room[1]).fetch(request);
  },
};

function fixture(roomId, createdAt, wide) {
  const cards = wide
    ? Array.from({ length: 20 }, (_, i) => ({ id: 'p'.repeat(126) + String(i).padStart(2, '0'),
      label: 'l'.repeat(254), prompt: 'q'.repeat(1022) }))
    : Array.from('abc', (id) => ({ id, label: id, prompt: `fiction-${id}` }));
  return createRoomState({ roomId, datasetVersion: 'fiction-v1', matchId, createdAt, capacity: 4, cards,
    order: cards.map(({ id }) => id), requireRoundAck: true });
}

export class RoomDO extends RoomRuntime {
  constructor(ctx, env) {
    super(ctx, env);
    this.clockOffset = 0;
    this.alarmWrites = 0;
  }

  now() { return Date.now() + this.clockOffset; }
  alarmTime(due) { return due - this.clockOffset; }
  onAlarmWrite() { this.alarmWrites++; }

  fetch(request) {
    const receivedAt = this.now();
    const url = new URL(request.url);
    const [, , , roomId, action] = url.pathname.split('/');
    return this.enqueue(async () => {
      if (this.env.LOCAL_ROOM_FIXTURE !== '1' || !isLoopback(url)) return new Response(null, { status: 404 });
      if (action === 'metrics' && request.method === 'GET') {
        return Response.json({ ...this.store.metrics(), alarm: await this.ctx.storage.getAlarm(), alarmWrites: this.alarmWrites });
      }
      if (action === 'fault' && request.method === 'POST' && faultModes.includes(url.searchParams.get('when'))) {
        const fault = url.searchParams.get('when');
        const seat = Number(url.searchParams.get('seat'));
        if (!Number.isInteger(seat) || seat < 1 || seat > 4) return new Response(null, { status: 400 });
        this.fault = { fault, seat };
        return new Response(null, { status: 204 });
      }
      if (action === 'step' && request.method === 'POST') {
        const advance = Number(url.searchParams.get('ms'));
        if (!Number.isInteger(advance) || advance < 0 || advance > 900_000 || this.clockOffset + advance > 900_000) {
          return new Response(null, { status: 400 });
        }
        this.clockOffset += advance;
        await this.step(this.now());
        return new Response(null, { status: 204 });
      }
      if (action !== 'connect' || request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response(null, { status: 404 });
      }
      const seat = Number(url.searchParams.get('seat'));
      if (!Number.isInteger(seat) || seat < 1 || seat > 4) return new Response(null, { status: 400 });
      await this.recoverSockets(receivedAt);
      if (this.room === null) return new Response(null, { status: 410 });
      const before = this.room ?? fixture(roomId, receivedAt, url.searchParams.get('deck') === 'wide');
      let state = tickRoom(before, receivedAt);
      if (state.game.phase === 'CLOSED') {
        await this.persist(state);
        this.publish(state);
        return new Response(null, { status: 410 });
      }
      return this.connect(before, state, seat, receivedAt);
    });
  }

  async commitMessage(before, result, connection, ws, receivedAt) {
    const fault = result.receipt && this.fault?.seat === connection?.seat ? this.fault.fault : null;
    if (fault) this.fault = null;
    let injected = false;
    try {
      await this.persist(result.state, result.receipt, fault === 'before-commit' ? () => {
        injected = true;
        throw new Error('Fixture transaction aborted');
      } : undefined);
    } catch (error) {
      if (!injected) throw error;
      this.send(ws, { v: 1, type: 'ERROR', revision: before.game.revision, serverNow: receivedAt,
        requestId: result.receipt.id, payload: { code: 'SERVICE_UNAVAILABLE' } });
      return false;
    }
    if (fault === 'after-commit') {
      ws.close(1011, 'Fixture delivery interrupted');
      return false;
    }
    return true;
  }
}
