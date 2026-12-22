import { HEAD_TO_HEAD_PROFILE, trialObjectStub } from './trial-do-stub.mjs';
import { createLayout, resolveOrientation, ROOM_ORIENTATIONS } from './layout.mjs';
import { Buckets, DATASET, LOBBY_MS, capability, longCapability, randomId } from './admission-policy.mjs';
import { TRIAL_LEASE_MS, withTrialRpcDeadline } from './admission-do.mjs';
import { MAX_INPUT_BYTES, parseClientMessage } from './protocol.mjs';
import { createRoomState, forceCloseRoom, isCurrentConnection } from './room.mjs';
import { validBots } from '../../tools/karuta-battle/room.mjs';
import { boutResult } from './banzuke.mjs';
import { BANZUKE_NAME } from './banzuke-do.mjs';
import { RoomRuntime } from './room-runtime.mjs';

import { LOCAL_HYAKUNIN_VERSION, LOCAL_POEM_IDS } from './hyakunin-local.mjs';
import { playerName, validCat } from './player-names.mjs';
import { admissionName, decodePool, drawHyakuninRoom, HYAKUNIN_DECK_SIZE, HYAKUNIN_VERSION } from './hyakunin-deck.mjs';

const RESULTS_MS = 120_000;
const ROOM_MESSAGES = 2_000;
const HEAD_TO_HEAD_ROOM_MESSAGES = 1_200;
const MESSAGE_BLOCK = 32;
const CLOSE_CHECK_LIMIT = 5;
const CLOSE_CHECK_MS = 1_000;
const EXPIRED_DURING_COMMIT = Symbol('Room lease expired');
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
    this.messageLimit = env.M4_B_TRIAL_PROFILE === HEAD_TO_HEAD_PROFILE ? HEAD_TO_HEAD_ROOM_MESSAGES : ROOM_MESSAGES;
    this.store.sql.exec('CREATE TABLE IF NOT EXISTS room_operating_lease (id INTEGER PRIMARY KEY, until_ms INTEGER NOT NULL)');
    if (env.M4_B_DIRECT_STOP) {
      this.store.sql.exec('CREATE TABLE IF NOT EXISTS room_closure (id INTEGER PRIMARY KEY, room_id TEXT, checks INTEGER NOT NULL)');
    }
    this.operatingUntil = this.store.sql.exec('SELECT until_ms FROM room_operating_lease WHERE id = 1').toArray()[0]?.until_ms ?? 0;
    this.store.sql.exec('CREATE TABLE IF NOT EXISTS message_budget (id INTEGER PRIMARY KEY, reserved INTEGER NOT NULL)');
  }

  deadline(state) {
    const deadline = super.deadline(state);
    return deadline === null ? null : Math.min(deadline, idleAt(state), this.env.M4_B_DIRECT_STOP ? this.operatingUntil : Infinity);
  }

  tick(state, now) {
    if (this.env.M4_B_DIRECT_STOP && Math.max(now, this.now()) >= this.operatingUntil) return forceCloseRoom(state, now);
    const idle = idleAt(state);
    if (idle <= now && idle < state.expiresAt) return forceCloseRoom(state, idle);
    const next = super.tick(state, now);
    return idleAt(next) <= now ? forceCloseRoom(next, idleAt(next)) : next;
  }

  onClosed(roomId) {
    this.store.sql.exec('DELETE FROM message_budget WHERE id = 1');
    if (this.env.M4_B_DIRECT_STOP) {
      this.ctx.waitUntil(this.enqueue(() => this.#checkClosure()).catch(() => {}));
    } else {
      this.ctx.waitUntil(this.#admission().retire(roomId).catch(() => {}));
    }
  }

  #admission() {
    return trialObjectStub(this.env, 'ADMISSION', admissionName(this.env));
  }

  async persist(state, receipt, beforeCommit) {
    const before = this.room;
    await this.#store(state, receipt, beforeCommit);
    this.#reportBout(before, state);
  }

  /** Tells the banzuke how a random match ended, if someone in it takes part. The match never waits for the answer. */
  #reportBout(before, state) {
    if (!this.env.BANZUKE || !state.connections.some(({ banzuke }) => banzuke)) return;
    const results = boutResult(before, state);
    if (!results) return;
    const players = state.connections.map(({ banzuke, name, cat }, index) => ({ ...(banzuke && { id: banzuke }), name, cat, result: results[index] }));
    this.ctx.waitUntil(Promise.resolve().then(() => trialObjectStub(this.env, 'BANZUKE', BANZUKE_NAME).record(players)).catch(() => {}));
  }

  async #store(state, receipt, beforeCommit) {
    if (!this.env.M4_B_DIRECT_STOP || state.game.phase !== 'CLOSED') return super.persist(state, receipt, beforeCommit);
    return super.persist(state, receipt, () => {
      beforeCommit?.();
      this.store.sql.exec('INSERT OR IGNORE INTO room_closure VALUES (1, ?, 0)', state.roomId);
    });
  }

  async #checkClosure() {
    if (this.room !== null) return;
    const closure = this.store.sql.exec('SELECT room_id, checks FROM room_closure WHERE id = 1').toArray()[0];
    if (!closure || closure.checks >= CLOSE_CHECK_LIMIT) return;
    const sockets = this.ctx.getWebSockets();
    this.store.sql.exec('UPDATE room_closure SET checks = checks + 1 WHERE id = 1');
    const next = closure.checks + 1 < CLOSE_CHECK_LIMIT ? this.now() + CLOSE_CHECK_MS : null;
    try {
      if (next !== null) await this.ctx.storage.setAlarm(next);
      else await this.ctx.storage.deleteAlarm();
      this.scheduled = next;
    } catch {
      // A missing recovery alarm must not prevent immediate closure or acknowledgement.
    }
    await this.ctx.storage.sync();
    if (sockets.some((ws) => ws.readyState !== 3)) {
      for (const ws of sockets) if (ws.readyState === 1) ws.close(1000, 'Room closed');
      return;
    }
    // This callback may arrive after Admission's delivery budget has been exhausted.
    // Run it outside the room's serial queue so a stalled RPC cannot block socket handling.
    if (closure.room_id) this.ctx.waitUntil(this.#admission().retire(closure.room_id, true)
      .then((confirmed) => confirmed && this.enqueue(async () => {
        this.store.sql.exec('DELETE FROM room_closure WHERE id = 1');
        await this.ctx.storage.deleteAlarm();
        this.scheduled = null;
      })).catch(() => {}));
  }

  async afterSocketClose() {
    if (this.env.M4_B_DIRECT_STOP && this.ctx.getWebSockets().every((ws) => ws.readyState === 3)) {
      await this.#checkClosure();
    }
  }

  alarm() {
    if (!this.env.M4_B_DIRECT_STOP) return super.alarm();
    return this.enqueue(async () => {
      this.scheduled = undefined;
      if (this.room === null) await this.#checkClosure();
      else await this.step(this.now());
    });
  }

  async allowConnect() {
    if (!this.env.M4_B_DIRECT_STOP || this.now() < this.operatingUntil) return true;
    await this.closeRoom(this.now());
    return false;
  }

  async commitMessage(before, result) {
    if (!this.env.M4_B_DIRECT_STOP) return super.commitMessage(before, result);
    try {
      if (this.now() >= this.operatingUntil) throw EXPIRED_DURING_COMMIT;
      await this.persist(result.state, result.receipt, () => {
        if (this.now() >= this.operatingUntil) throw EXPIRED_DURING_COMMIT;
      });
      if (this.now() < this.operatingUntil || result.state.game.phase === 'CLOSED') return true;
    } catch (error) {
      if (error !== EXPIRED_DURING_COMMIT) throw error;
    }
    await this.closeRoom(this.now());
    return false;
  }

  async allowMessage(state, connection, message, now, ws) {
    if (!isCurrentConnection(state, connection)) return true;
    if (this.remaining === 0) {
      const used = this.store.sql.exec('SELECT reserved FROM message_budget WHERE id = 1').toArray()[0]?.reserved ?? 0;
      this.remaining = Math.min(MESSAGE_BLOCK, this.messageLimit - used);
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

  initialRoom({ roomId, createdAt, capacity, orientation, cpus = [], pool, random = false }) {
    const full = this.env.HYAKUNIN_DECK === 'full';
    const hyakunin = this.env.LOCAL_HYAKUNIN_DECK === '1';
    const drawn = full ? drawHyakuninRoom(HYAKUNIN_DECK_SIZE, pool) : null;
    const deck = drawn ? drawn.cards : hyakunin ? hyakuninCards : cards;
    const state = createRoomState({ roomId, datasetVersion: full ? HYAKUNIN_VERSION : hyakunin ? LOCAL_HYAKUNIN_VERSION : DATASET,
      createdAt, capacity: capacity + cpus.length, cards: deck, order: drawn ? drawn.order : deck.map(({ id }) => id), matchId: randomId(), requireRoundAck: true,
      roundMs: drawn?.roundMs, bots: cpus, botSeed: crypto.getRandomValues(new Uint32Array(1))[0],
      layout: createLayout(resolveOrientation(orientation), deck.map(({ id }) => id)) });
    return random ? { ...state, random: true } : state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomId = request.headers.get('X-Room');
    const member = request.headers.get('X-Member');
    const seat = Number(request.headers.get('X-Seat'));
    const capacity = Number(request.headers.get('X-Capacity'));
    const createdAt = Number(request.headers.get('X-Created'));
    const orientation = request.headers.get('X-Orientation') ?? 'upright';
    let cpus = [];
    try { cpus = JSON.parse(request.headers.get('X-Cpus') ?? '[]'); } catch { cpus = null; }
    const pool = request.headers.has('X-Pool') ? decodePool(request.headers.get('X-Pool')) : undefined;
    const name = request.headers.get('X-Name') ?? undefined;
    const cat = request.headers.has('X-Cat') ? Number(request.headers.get('X-Cat')) : undefined;
    const banzuke = request.headers.get('X-Banzuke') ?? undefined;
    const random = request.headers.get('X-Random') === '1';
    if (url.origin !== 'http://room.internal' || url.pathname !== '/connect' || url.search ||
        request.headers.get('Upgrade') !== 'websocket' || !capability(roomId) || !capability(member) ||
        ![2, 3, 4].includes(capacity) || !Number.isInteger(seat) || seat < 1 || seat > capacity ||
        !request.headers.has('X-Created') || !Number.isSafeInteger(createdAt) || createdAt < 0 ||
        !ROOM_ORIENTATIONS.includes(orientation) || !validBots(cpus) || pool === null || (name !== undefined && !playerName(name)) ||
        (cat !== undefined && !validCat(cat)) || (banzuke !== undefined && (!random || !longCapability(banzuke))) || capacity + cpus.length > 4) {
      return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
    }
    const grant = this.env.M4_B_DIRECT_STOP ? await this.#readGrant() : null;
    return this.enqueue(async () => {
      const now = this.now();
      await this.step(now);
      if (this.room === null || now < createdAt || (!this.room && now >= createdAt + LOBBY_MS)) {
        return Response.json({ code: 'ROOM_EXPIRED' }, { status: 410 });
      }
      if (this.env.M4_B_DIRECT_STOP) {
        const current = this.now();
        if (!grant || grant <= current || (this.room && current >= this.operatingUntil) ||
            (grant > this.operatingUntil && !await this.#writeLease(grant, current))) {
          return Response.json({ code: 'SERVICE_UNAVAILABLE' }, { status: 503 });
        }
      }
      const before = this.room ?? this.initialRoom({ roomId, createdAt, capacity, orientation, cpus, pool, random });
      return this.connect(before, before, seat, now, member, name, cat, banzuke);
    });
  }

  async #readGrant() {
    try {
      // The local game/alarm/close queue must run even if Admission never answers.
      const grant = await withTrialRpcDeadline(this.#admission().operatingGrant());
      return Number.isSafeInteger(grant) ? grant : null;
    } catch {
      return null;
    }
  }

  // These methods are callable only through the private DO binding.
  admissionStatus() {
    return this.enqueue(async () => {
      await this.step(this.now());
      if (this.room === undefined) return null;
      if (this.room === null) return { phase: 'CLOSED' };
      const { game, connections } = this.room;
      return { phase: game.phase, members: connections.map((entry, index) => ({
        id: entry.admissionId, occupied: game.players.some(({ seat }) => seat === index + 1), connected: entry.connected === true,
      })) };
    });
  }

  async #writeLease(expiry, now) {
    if (!Number.isSafeInteger(expiry) || expiry <= now || expiry > now + TRIAL_LEASE_MS) return false;
    this.store.sql.exec('INSERT INTO room_operating_lease VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET until_ms = excluded.until_ms', expiry);
    await this.ctx.storage.sync();
    this.operatingUntil = expiry;
    return true;
  }

  async renewOperatingLease(expiry) {
    if (!this.env.M4_B_DIRECT_STOP) return null;
    const grant = await this.#readGrant();
    return this.enqueue(async () => {
      const now = this.now();
      await this.step(now);
      if (this.room === undefined) return grant === expiry ? 'inactive' : null;
      if (this.room === null) return 'closed';
      const current = this.now();
      if (grant !== expiry || expiry <= current || current >= this.operatingUntil) return null;
      if (expiry <= this.operatingUntil || await this.#writeLease(expiry, current)) return 'renewed';
      return null;
    });
  }

  shutdown() {
    return this.enqueue(async () => {
      await this.closeRoom(this.now());
      if (this.env.M4_B_DIRECT_STOP && this.room === undefined) {
        // Fence off an upgrade that might still arrive after an empty room was confirmed.
        this.store.sql.exec('INSERT OR IGNORE INTO room_state (id, body) VALUES (1, NULL)');
        await this.ctx.storage.sync();
        this.room = null;
      }
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.readyState === 1) ws.close(1000, 'Room closed');
      }
      return { closed: this.room == null && this.ctx.getWebSockets().every(ws => ws.readyState === 3) };
    });
  }
}
