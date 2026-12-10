import { DurableObject } from 'cloudflare:workers';
import { stampClockPong } from '../clock.mjs';
import { disconnect } from '../lifecycle.mjs';
import { bindSeat, createRoomState, handleMessage, isCurrentConnection, nextDeadline, publicSnapshot, reconnectRequired,
  tickRoom, unbindSeat } from '../room.mjs';
import { RoomStore } from '../room-store.mjs';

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

export class RoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
    this.room = this.store.load();
    this.recover = !!this.room;
    this.pending = Promise.resolve();
    this.clockOffset = 0;
    this.alarmWrites = 0;
  }

  now() {
    return Date.now() + this.clockOffset;
  }

  enqueue(run) {
    const operation = this.pending.then(run);
    this.pending = operation.catch(() => {});
    return operation;
  }

  // An earlier alarm remains a recovery wake-up if a process stops before the SQL commit.
  async persist(state, receipt, beforeCommit) {
    const due = nextDeadline(state);
    const alarmAt = due === null ? null : due - this.clockOffset;
    if (this.scheduled === undefined) this.scheduled = await this.ctx.storage.getAlarm();
    let wroteAlarm = false;
    if (this.scheduled === null || (alarmAt !== null && this.scheduled > alarmAt)) {
      const guard = alarmAt ?? Date.now() + 1;
      await this.ctx.storage.setAlarm(guard);
      this.scheduled = guard;
      this.alarmWrites++;
      wroteAlarm = true;
    }

    const previous = this.room;
    const changed = !previous || receipt || previous.game !== state.game || previous.connections !== state.connections ||
      previous.lifecycle !== state.lifecycle;
    if (changed) {
      this.store.commit(previous, state, receipt, beforeCommit);
    }
    this.room = due === null ? null : state;
    if (this.scheduled !== alarmAt) {
      if (alarmAt === null) await this.ctx.storage.deleteAlarm();
      else await this.ctx.storage.setAlarm(alarmAt);
      this.scheduled = alarmAt;
      this.alarmWrites++;
      wroteAlarm = true;
    }
    if (changed || wroteAlarm) await this.ctx.storage.sync();
  }

  send(ws, message) {
    if (ws.readyState !== 1) return;
    try {
      const reply = message.type === 'CLOCK_PONG' ? stampClockPong(message, this.now()) : message;
      ws.send(JSON.stringify(reply));
    } catch {
      ws.close(1011, 'Delivery failed');
    }
  }

  publish(state) {
    const view = publicSnapshot(state);
    const closed = state.game.phase === 'CLOSED';
    for (const ws of this.ctx.getWebSockets()) {
      if (isCurrentConnection(state, ws.deserializeAttachment())) this.send(ws, view);
      if (closed && ws.readyState === 1) ws.close(1000, 'Room closed');
    }
  }

  async recoverSockets(now) {
    if (!this.recover) return;
    const before = this.room;
    const sockets = this.ctx.getWebSockets().filter((ws) => ws.readyState === 1);
    const attachments = sockets.map((ws) => ws.deserializeAttachment());
    const missing = before.connections.flatMap((entry, i) => entry.connected && !attachments.some((attachment) =>
      attachment?.seat === i + 1 && isCurrentConnection(before, attachment))
      ? [{ roomId: before.roomId, seat: i + 1, generation: entry.generation }] : []);
    if (missing.length) {
      let state = { ...before, observedAt: Math.max(before.observedAt, Math.min(now, before.expiresAt)) };
      for (const connection of missing) state = disconnect(state, connection);
      if (now >= before.expiresAt) {
        // Tick from the earlier committed time to ensure expiry takes precedence.
        state = tickRoom(before, now);
      }
      await this.persist(state);
      this.publish(state);
    }
    this.recover = false;
  }

  async step(now) {
    await this.recoverSockets(now);
    if (!this.room) return;
    const before = this.room;
    const state = tickRoom(before, now);
    await this.persist(state);
    if (state.game.revision !== before.game.revision) this.publish(state);
  }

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
      const [client, server] = Object.values(new WebSocketPair());
      const tag = `seat-${seat}`;
      const replacedSockets = this.ctx.getWebSockets(tag);
      let bound;
      try {
        bound = bindSeat(state, seat, receivedAt);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return new Response(null, { status: 409 });
      }
      state = bound.state;
      await this.persist(state);
      this.ctx.acceptWebSocket(server, [tag]);
      server.serializeAttachment(bound.connection);
      for (const ws of replacedSockets) {
        if (ws.readyState !== 1) continue;
        this.send(ws, reconnectRequired(state.observedAt));
        if (ws.readyState === 1) ws.close(4001, 'Connection replaced');
      }
      if (state.game.revision !== before.game.revision) this.publish(state);
      else this.send(server, publicSnapshot(state));
      return new Response(null, { status: 101, webSocket: client });
    });
  }

  webSocketMessage(ws, message) {
    const receivedAt = this.now();
    return this.enqueue(async () => {
      await this.recoverSockets(receivedAt);
      if (!this.room) return;
      const connection = ws.deserializeAttachment();
      const before = this.room;
      const result = handleMessage(before, connection, message, receivedAt, this.store.receipts(before));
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
        return;
      }
      if (fault === 'after-commit') {
        ws.close(1011, 'Fixture delivery interrupted');
        return;
      }
      this.send(ws, result.reply);
      if (result.reply.payload.code === 'RECONNECT_REQUIRED' && ws.readyState === 1) {
        ws.close(4001, 'Connection replaced');
      }
      if (result.publish) this.publish(result.state);
    });
  }

  webSocketClose(ws) {
    const receivedAt = this.now();
    return this.enqueue(async () => {
      await this.recoverSockets(receivedAt);
      if (!this.room) return;
      const before = this.room;
      const connection = ws.deserializeAttachment();
      if (!isCurrentConnection(before, connection)) return;
      const state = unbindSeat(before, connection, receivedAt);
      await this.persist(state);
      if (state.game.revision !== before.game.revision) this.publish(state);
      if (ws.readyState !== 3) ws.close(1000, 'Connection closed');
    });
  }

  webSocketError(ws) {
    return this.webSocketClose(ws);
  }

  alarm() {
    const receivedAt = this.now();
    return this.enqueue(() => {
      this.scheduled = undefined;
      return this.step(receivedAt);
    });
  }
}
