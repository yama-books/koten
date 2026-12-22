import { DurableObject } from 'cloudflare:workers';
import { stampClockPong } from './clock.mjs';
import { disconnect } from './lifecycle.mjs';
import { isBotSeat } from '../../tools/karuta-battle/room.mjs';
import { bindSeat, forceCloseRoom, handleMessage, isCurrentConnection, nextDeadline, publicSnapshot,
  reconnectRequired, tickRoom, unbindSeat } from './room.mjs';
import { RoomStore } from './room-store.mjs';

export class RoomRuntime extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
    this.room = this.store.load();
    this.recover = !!this.room;
    this.pending = Promise.resolve();
  }

  now() {
    return Date.now();
  }

  deadline(state) { return nextDeadline(state); }
  tick(state, now) { return tickRoom(state, now); }
  alarmTime(due) { return due; }
  onAlarmWrite() {}
  onClosed() {}
  async afterSocketClose() {}
  allowMessage() { return true; }
  async allowConnect() { return true; }

  async commitMessage(_before, result) {
    await this.persist(result.state, result.receipt);
    return true;
  }

  async connect(before, state, seat, now, member, name, cat, banzuke) {
    const entry = state.connections[seat - 1];
    if (member) {
      const occupied = state.game.players.some((player) => player.seat === seat);
      if (!entry || (occupied && entry.admissionId !== member) ||
          (!occupied && (entry.admissionId === member || state.game.phase !== 'LOBBY'))) {
        return Response.json({ code: 'RECONNECT_REQUIRED' }, { status: 403 });
      }
    }
    let bound;
    try {
      bound = bindSeat(state, seat, now);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      // A replacement can exhaust the interruption budget.
      if (member && entry?.connected) {
        await this.closeRoom(now);
      }
      return Response.json({ code: 'RECONNECT_REQUIRED' }, { status: 409 });
    }
    state = bound.state;
    if (member) state.connections[seat - 1].admissionId = member;
    // The seat's last player may have left a name and a cat behind.
    if (name) state.connections[seat - 1].name = name;
    else delete state.connections[seat - 1].name;
    if (cat) state.connections[seat - 1].cat = cat;
    else delete state.connections[seat - 1].cat;
    if (banzuke) state.connections[seat - 1].banzuke = banzuke;
    else delete state.connections[seat - 1].banzuke;
    const [client, server] = Object.values(new WebSocketPair());
    const tag = `seat-${seat}`;
    const replacedSockets = this.ctx.getWebSockets(tag);
    await this.persist(state);
    if (!await this.allowConnect()) return Response.json({ code: 'SERVICE_UNAVAILABLE' }, { status: 503 });
    this.ctx.acceptWebSocket(server, [tag]);
    server.serializeAttachment(bound.connection);
    for (const ws of replacedSockets) {
      if (ws.readyState !== 1) continue;
      this.send(ws, reconnectRequired(state.observedAt));
      if (ws.readyState === 1) ws.close(4001, 'Connection replaced');
    }
    if (state.game.revision !== before.game.revision) this.publish(state);
    else this.send(server, publicSnapshot(state));
    return new Response(null, { status: 101, webSocket: client,
      headers: member ? { 'Sec-WebSocket-Protocol': 'karuta-v1' } : undefined });
  }

  async closeRoom(now) {
    if (!this.room) return;
    const state = forceCloseRoom(this.room, now);
    await this.persist(state);
    this.publish(state);
  }

  enqueue(run) {
    const operation = this.pending.then(run);
    this.pending = operation.catch(() => {});
    return operation;
  }

  // An earlier alarm remains a recovery wake-up if a process stops before the SQL commit.
  async persist(state, receipt, beforeCommit) {
    const due = this.deadline(state);
    const alarmAt = due === null ? null : this.alarmTime(due);
    if (this.scheduled === undefined) this.scheduled = await this.ctx.storage.getAlarm();
    let wroteAlarm = false;
    if (this.scheduled === null || (alarmAt !== null && this.scheduled > alarmAt)) {
      const guard = alarmAt ?? Date.now() + 1;
      await this.ctx.storage.setAlarm(guard);
      this.scheduled = guard;
      this.onAlarmWrite();
      wroteAlarm = true;
    }

    const previous = this.room;
    const changed = !previous || receipt || previous.game !== state.game || previous.connections !== state.connections ||
      previous.lifecycle !== state.lifecycle;
    if (changed) {
      this.store.commit(previous, state, receipt, beforeCommit);
    }
    this.room = due === null ? null : state;
    if (alarmAt === null && this.env.M4_B_DIRECT_STOP) {
      // Keep the recovery alarm until RoomDO has checked the sockets and notified admission.
      this.scheduled = await this.ctx.storage.getAlarm();
    } else if (this.scheduled !== alarmAt) {
      if (alarmAt === null) await this.ctx.storage.deleteAlarm();
      else await this.ctx.storage.setAlarm(alarmAt);
      this.scheduled = alarmAt;
      this.onAlarmWrite();
      wroteAlarm = true;
    }
    if (changed || wroteAlarm) await this.ctx.storage.sync();
    if (due === null) this.onClosed(state.roomId);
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
    const missing = before.connections.flatMap((entry, i) => entry.connected && !isBotSeat(before.game, i + 1) && !attachments.some((attachment) =>
      attachment?.seat === i + 1 && isCurrentConnection(before, attachment))
      ? [{ roomId: before.roomId, seat: i + 1, generation: entry.generation }] : []);
    if (missing.length) {
      let state = { ...before, observedAt: Math.max(before.observedAt, Math.min(now, before.expiresAt)) };
      for (const connection of missing) state = disconnect(state, connection);
      if (now >= before.expiresAt) {
        // Tick from the earlier committed time to ensure expiry takes precedence.
        state = this.tick(before, now);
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
    const state = this.tick(before, now);
    await this.persist(state);
    if (state.game.revision !== before.game.revision) this.publish(state);
  }

  webSocketMessage(ws, message) {
    const receivedAt = this.now();
    return this.enqueue(async () => {
      await this.recoverSockets(receivedAt);
      if (!this.room) return;
      const connection = ws.deserializeAttachment();
      const before = this.room;
      const advanced = this.tick(before, receivedAt);
      if (advanced.game.phase === 'CLOSED') {
        await this.persist(advanced);
        this.publish(advanced);
        return;
      }
      if (!await this.allowMessage(before, connection, message, receivedAt, ws)) return;
      const result = handleMessage(before, connection, message, receivedAt, this.store.receipts(before));
      if (!await this.commitMessage(before, result, connection, ws, receivedAt)) return;
      this.send(ws, result.reply);
      if (result.reply.payload.code === 'RECONNECT_REQUIRED' && ws.readyState === 1) {
        ws.close(4001, 'Connection replaced');
      }
      if (result.publish) this.publish(result.state);
    });
  }

  webSocketClose(ws, code) {
    const receivedAt = this.now();
    return this.enqueue(async () => {
      // An old generation still needs its own closing handshake.
      if (ws.readyState === 2) {
        if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code);
        else ws.close();
      }
      await this.recoverSockets(receivedAt);
      if (!this.room) {
        await this.afterSocketClose();
        return;
      }
      const before = this.room;
      const connection = ws.deserializeAttachment();
      if (!isCurrentConnection(before, connection)) return;
      const state = unbindSeat(this.tick(before, receivedAt), connection, receivedAt);
      await this.persist(state);
      if (state.game.revision !== before.game.revision) this.publish(state);
      if (ws.readyState === 1) ws.close(1011, 'Connection failed');
    });
  }

  webSocketError(ws) {
    return this.webSocketClose(ws);
  }

  alarm() {
    const receivedAt = this.now();
    return this.enqueue(async () => {
      this.scheduled = undefined;
      return this.step(receivedAt);
    });
  }
}
