import { HEAD_TO_HEAD_PROFILE, trialObjectStub } from './trial-do-stub.mjs';
import { banzukeId } from './banzuke-do.mjs';
import { validTrialStop } from './m4b-stop.mjs';
import { DurableObject } from 'cloudflare:workers';
import {
  ADMISSION_LIMITS, Buckets, capacityError, DAY_MS, digest, LOBBY_MS, PENDING_MS,
  randomId, reservationDays, shortCode, TICKET_MS,
} from './admission-policy.mjs';
import { PASSPHRASE_MISSES, PUBLIC_LIMITS, passphraseJoins, publicPlay, ROOMS_KEPT_FOR_FRIENDS } from './hyakunin-deck.mjs';

const reply = (status, body) => ({ status, body });
const fail = (status, code) => reply(status, { code });
const invalidInvite = () => fail(404, 'ROOM_NOT_FOUND_OR_INVALID_INVITE');
const waitingApproval = () => reply(202, { status: 'PENDING_APPROVAL' });
const unavailable = () => fail(503, 'SERVICE_UNAVAILABLE');
const denied = () => fail(403, 'RECONNECT_REQUIRED');
const badProof = () => fail(409, 'REQUEST_CONFLICT');
export const TRIAL_LEASE_MS = 24_000;
export { HEAD_TO_HEAD_PROFILE };
// Too close to the end of its joining time, a waiting room takes no random opponent.
const MATCH_MARGIN_MS = 15_000;
export const HEAD_TO_HEAD_WINDOW_MS = 180_000;
// Retry offsets are measured after each attempt. The last attempt starts at least 25 seconds after stop.
const STOP_RETRY_MS = [1_000, 3_000, 6_000, 15_000];
const RPC_TIMEOUT_MS = 750;

const NO_RPC_RESULT = Symbol('RPC timed out');

export function withTrialRpcDeadline(promise) {
  let timer;
  return Promise.race([promise, new Promise((resolve) => {
    timer = setTimeout(() => resolve(NO_RPC_RESULT), RPC_TIMEOUT_MS);
  })]).finally(() => clearTimeout(timer));
}

const modes = ['open', 'drain', 'emergency'];

export class AdmissionDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.storage = ctx.storage;
    this.queue = Promise.resolve();
    this.headToHead = env.M4_B_TRIAL_PROFILE === HEAD_TO_HEAD_PROFILE;
    this.alarmQueue = Promise.resolve();
    this.sql.exec('CREATE TABLE IF NOT EXISTS operating_lease (id INTEGER PRIMARY KEY, until_ms INTEGER NOT NULL)');
    if (this.headToHead) {
      this.sql.exec('CREATE TABLE IF NOT EXISTS trial_horizon (id INTEGER PRIMARY KEY CHECK(id = 1), until_ms INTEGER NOT NULL)');
    }
    if (env.M4_B_DIRECT_STOP) {
      this.sql.exec('CREATE TABLE IF NOT EXISTS stop_retry (room_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, next_at INTEGER) WITHOUT ROWID');
    }
    this.ingress = new Buckets(8);
    this.passphrase = passphraseJoins(env);
    this.misses = { tokens: PASSPHRASE_MISSES.burst, at: 0 };
    this.public = publicPlay(env);
    this.clientCreates = new Buckets(4096, PUBLIC_LIMITS.create.idleMs);
    this.clientMisses = new Buckets(4096, PUBLIC_LIMITS.misses.idleMs);
    this.clientMatches = new Buckets(4096, PUBLIC_LIMITS.match.idleMs);
    this.limits = new Map(['create', 'match', 'join', 'resume', 'pending', 'approve', 'upgrade']
      .map((action) => [action, new Buckets(512)]));
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lease (
      id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, invitation TEXT UNIQUE NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, capacity INTEGER NOT NULL, body TEXT NOT NULL
    ) WITHOUT ROWID`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS daily (day INTEGER PRIMARY KEY, rooms INTEGER NOT NULL)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS creation (
      request_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, expires_at INTEGER NOT NULL
    ) WITHOUT ROWID`);
    // Per isolated namespace. Only a count is retained, never participant or room identifiers.
    if (env.M4_B_TRIAL_ID) {
      this.sql.exec('CREATE TABLE IF NOT EXISTS trial_budget (id INTEGER PRIMARY KEY CHECK(id = 1), used INTEGER NOT NULL CHECK(used BETWEEN 0 AND 2))');
    }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS mode (id INTEGER PRIMARY KEY CHECK(id = 1), value TEXT NOT NULL)`);
  }

  now() { return Date.now(); }

  #serial(run) {
    const operation = this.queue.then(run);
    this.queue = operation.catch(() => {});
    return operation;
  }

  #mode() {
    return this.sql.exec('SELECT value FROM mode WHERE id = 1').toArray()[0]?.value ?? 'open';
  }

  #roomById(id) {
    return this.sql.exec('SELECT * FROM lease WHERE id = ?', id).toArray()[0];
  }

  #save(row, data) {
    this.sql.exec('UPDATE lease SET body = ? WHERE id = ?', JSON.stringify(data), row.id);
  }

  #remove(id) {
    if (this.env.M4_B_DIRECT_STOP) {
      this.storage.transactionSync(() => {
        this.sql.exec('DELETE FROM lease WHERE id = ?', id);
        this.sql.exec('DELETE FROM stop_retry WHERE room_id = ?', id);
      });
    } else this.sql.exec('DELETE FROM lease WHERE id = ?', id);
  }

  #rooms() {
    return this.sql.exec('SELECT * FROM lease').toArray();
  }

  #arm(deadline) {
    const scheduled = this.alarmQueue.then(async () => {
      const current = await this.storage.getAlarm();
      if (current === null || current > deadline) await this.storage.setAlarm(deadline);
    });
    this.alarmQueue = scheduled.catch(() => {});
    return scheduled;
  }

  #sweep(now) {
    // Absolute expiry also applies in RoomDO, independently of this reservation.
    if (!this.env.M4_B_DIRECT_STOP) this.sql.exec('DELETE FROM lease WHERE expires_at <= ?', now);
    this.sql.exec('DELETE FROM creation WHERE expires_at <= ?', now);
    this.sql.exec('DELETE FROM daily WHERE day < ?', Math.floor(now / DAY_MS));
  }

  #stub(id) { return trialObjectStub(this.env, 'ROOM', id); }

  async #inspect(row, now) {
    const live = await this.#stub(row.id).admissionStatus();
    if (live?.phase === 'CLOSED' || (!live && now >= row.created_at + LOBBY_MS)) {
      if (!this.env.M4_B_DIRECT_STOP || (await this.#stub(row.id).shutdown())?.closed) this.#remove(row.id);
      return null;
    }
    const data = JSON.parse(row.body);
    const before = data.members.length + data.pending.length;
    data.pending = data.pending.filter((item) => now < item.expiresAt);
    data.members = data.members.filter((member) => {
      const active = live?.members[member.seat - 1];
      if (active?.id === member.id) return active.occupied;
      // An already bound but now absent member must not be revived by an old ticket.
      return !member.bound && now < member.initialUntil;
    });
    if (!data.members.some((member) => member.id === data.host)) {
      data.host = [...data.members].sort((a, b) => a.seat - b.seat)[0]?.id ?? null;
    }
    if (data.members.length + data.pending.length !== before) this.#save(row, data);
    // Someone is there to play: a live connection, or a new member still on the way in.
    const waiting = data.members.some((member) => member.bound ? live?.members[member.seat - 1]?.connected : true);
    return { data, waiting, phase: live?.phase ?? 'LOBBY' };
  }

  #allowed(action, subject, now) {
    // The configured ingress is loopback. All loopback clients share a deliberately loose bucket.
    const lane = ['resume', 'upgrade'].includes(action) ? 'connection' : 'entry';
    return this.ingress.take(lane, now, 60, 160) &&
      this.limits.get(action).take(subject, now, 2, 12);
  }

  dispatch(action, body, origin, client) {
    return this.#serial(async () => {
      const now = this.now();
      if (!this.limits.has(action)) return fail(404, 'NOT_FOUND');
      const subject = body.code ?? body.invitation ?? body.roomId ?? body.createRequestId ?? body.matchRequestId;
      if (!this.#allowed(action, subject, now)) return fail(429, 'RATE_LIMIT');
      // Without a login, the entry Worker names the network client; one is required in public play.
      const who = this.public ? typeof client === 'string' && /^[0-9a-f]{32}$/.test(client) ? client : null : undefined;
      if (who === null) return fail(400, 'INVALID_REQUEST');
      this.#sweep(now);
      if (!await this.#operating(now)) return unavailable();
      let result;
      switch (action) {
        case 'create': {
          const { burst, refillPerSecond } = PUBLIC_LIMITS.create;
          if (who && !this.clientCreates.take(who, now, refillPerSecond, burst)) return fail(429, 'RATE_LIMIT');
          result = await this.#create(body, origin, now);
          break;
        }
        case 'match': result = await this.#match(body, origin, now, who); break;
        case 'join': result = await this.#join(body, origin, now, who); break;
        case 'resume': result = await this.#resume(body, origin, now); break;
        case 'pending':
        case 'approve': result = await this.#host(action, body, origin, now); break;
        default: return fail(404, 'NOT_FOUND');
      }
      return this.env.M4_B_DIRECT_STOP && !await this.#operating(this.now()) ? unavailable() : result;
    });
  }

  async #makeMember(row, seat, { key, proof, locator, origin, name, cat, banzuke }, now) {
    const id = randomId();
    const resumeSecret = await digest('resume-v1', proof, row.id, id);
    const ticket = await digest('first-ticket-v1', proof, row.id, id);
    return {
      id, seat, key, proofDigest: await digest('proof-v1', proof), locator, origin,
      resumeDigest: await digest('resume-check', resumeSecret), ticketDigest: await digest('ticket-check', ticket),
      ticketUntil: Math.min(now + TICKET_MS, row.expires_at), initialUntil: Math.min(now + PENDING_MS, row.expires_at),
      bound: false, ...(name ? { name } : {}), ...(cat ? { cat } : {}), ...(banzuke ? { banzuke: await banzukeId(banzuke) } : {}),
    };
  }

  async #memberReply(row, member, proof, now, extra = {}) {
    const resumeSecret = await digest('resume-v1', proof, row.id, member.id);
    const ticket = await digest('first-ticket-v1', proof, row.id, member.id);
    const valid = now < member.ticketUntil && member.ticketDigest === await digest('ticket-check', ticket);
    return reply(200, { roomId: row.id, seat: member.seat, expiresAt: row.expires_at, resumeSecret,
      ...(valid ? { ticket } : {}), ...extra });
  }

  /** Seats the player with someone already waiting, or opens a room that waits for the next one. */
  async #match(body, origin, now, client) {
    if (!this.passphrase) return fail(404, 'NOT_FOUND');
    const key = await digest('match', body.matchRequestId);
    const rows = this.#rooms().filter((row) => JSON.parse(row.body).random).sort((a, b) => a.created_at - b.created_at);
    // A repeated request gets its own seat again, in whichever room it was given.
    const own = rows.find((row) => JSON.parse(row.body).members.some((member) => member.key === key));
    if (own) {
      const member = (await this.#inspect(own, now))?.data.members.find((entry) => entry.key === key);
      if (!member || !await this.#sameRequest(member, body.requestProof, origin)) return badProof();
      return this.#memberReply(own, member, body.requestProof, now, { random: true });
    }
    if (this.#mode() !== 'open') return unavailable();
    for (const row of rows) {
      if (now >= row.created_at + LOBBY_MS - MATCH_MARGIN_MS) continue;
      const state = await this.#inspect(row, now);
      const seat = state && state.phase === 'LOBBY' && state.waiting && state.data.requests.length < 64 && this.#freeSeat(row, state.data);
      if (!seat) continue;
      const member = await this.#makeMember(row, seat, { key, proof: body.requestProof, locator: 'match', origin, name: body.name, cat: body.cat, banzuke: body.banzuke }, now);
      state.data.members.push(member);
      state.data.host ??= member.id;
      state.data.requests.push(key);
      this.#save(row, state.data);
      return this.#memberReply(row, member, body.requestProof, now, { random: true });
    }
    const today = this.sql.exec('SELECT rooms FROM daily WHERE day = ?', Math.floor(now / DAY_MS)).toArray()[0]?.rooms ?? 0;
    if (today >= ADMISSION_LIMITS.dailyRooms - ROOMS_KEPT_FOR_FRIENDS) return fail(429, 'DAILY_LIMIT');
    const { burst, refillPerSecond } = PUBLIC_LIMITS.match;
    if (client && !this.clientMatches.take(client, now, refillPerSecond, burst)) return fail(429, 'RATE_LIMIT');
    return this.#open({ key, proof: body.requestProof, origin, name: body.name, cat: body.cat, banzuke: body.banzuke, capacity: 2, locator: 'match', options: { orientation: 'upright', random: true } }, now);
  }

  async #create(body, origin, now) {
    const key = await digest('create', body.createRequestId);
    const old = this.sql.exec('SELECT room_id FROM creation WHERE request_id = ?', key).toArray()[0];
    const capacity = body.settings.capacity;
    if (this.headToHead && capacity !== 2) return fail(400, 'TRIAL_REQUIRES_TWO_SEATS');
    if (old) {
      const row = this.#roomById(old.room_id);
      if (!row) return invalidInvite();
      const state = await this.#inspect(row, now);
      if (!state) return invalidInvite();
      const member = state.data.members.find((entry) => entry.key === key);
      if (!member || row.capacity !== capacity || JSON.stringify(state.data.cpus ?? []) !== JSON.stringify(body.settings.cpus ?? []) ||
          state.data.pool !== body.settings.pool ||
          !await this.#sameRequest(member, body.requestProof, origin)) return badProof();
      const extra = state.phase === 'LOBBY' && now < row.created_at + LOBBY_MS
        ? { code: row.code, invitation: await digest('invite-v1', body.requestProof, row.id, state.data.inviteNonce) } : {};
      return this.#memberReply(row, member, body.requestProof, now, extra);
    }
    if (this.#mode() !== 'open') return unavailable();
    const { cpus, pool, orientation = 'upright' } = body.settings;
    return this.#open({ key, proof: body.requestProof, origin, name: body.name, cat: body.cat, capacity, locator: 'create',
      options: { orientation, ...(cpus ? { cpus } : {}), ...(pool ? { pool } : {}) } }, now);
  }

  /** Reserves a new room for its first member. */
  async #open({ key, proof, origin, name, cat, banzuke, capacity, locator, options }, now) {
    const expires = now + ADMISSION_LIMITS.ttlMs;
    const days = reservationDays(now, expires);
    const id = randomId();
    const codes = this.sql.exec('SELECT code FROM lease').toArray().map(({ code }) => code);
    let code;
    do code = shortCode(); while (codes.includes(code));
    const inviteNonce = randomId();
    const invitation = await digest('invite-v1', proof, id, inviteNonce);
    const invitationHash = await digest('invite-check', invitation);
    const row = { id, code, capacity, expires_at: expires };
    const member = await this.#makeMember(row, 1, { key, proof, locator, origin, name, cat, banzuke }, now);
    const data = { host: member.id, inviteNonce, members: [member], pending: [], requests: [], ...options };
    await this.#arm(now + LOBBY_MS);
    // All reservation dimensions, the lease and the retry index commit together.
    const rejected = this.storage.transactionSync(() => {
      if (this.env.M4_B_DIRECT_STOP && !this.#currentGrant()) return unavailable();
      const totals = this.sql.exec('SELECT count(*) AS rooms, coalesce(sum(capacity), 0) AS seats FROM lease').one();
      if (this.env.M4_B_TRIAL_ID && totals.rooms >= 1) return fail(503, 'SERVICE_BUSY');
      const limit = capacityError(totals, capacity);
      if (limit) return fail(503, limit);
      if (days.some((day) => (this.sql.exec('SELECT rooms FROM daily WHERE day = ?', day).toArray()[0]?.rooms ?? 0) >=
        ADMISSION_LIMITS.dailyRooms)) return fail(429, 'DAILY_LIMIT');
      // A UTC boundary, expiry, restart or retagging must not replenish this trial.
      if (this.env.M4_B_TRIAL_ID) {
        const used = this.sql.exec('SELECT used FROM trial_budget WHERE id = 1').toArray()[0]?.used ?? 0;
        if (used >= (this.headToHead ? 1 : 2)) return fail(429, 'TRIAL_LIMIT');
        this.sql.exec('INSERT INTO trial_budget VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET used = used + 1');
      }
      this.sql.exec('INSERT INTO lease VALUES (?, ?, ?, ?, ?, ?, ?)',
        id, code, invitationHash, now, expires, capacity, JSON.stringify(data));
      this.sql.exec('INSERT INTO creation VALUES (?, ?, ?)', key, id, expires);
      for (const day of days) {
        this.sql.exec('INSERT INTO daily VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET rooms = rooms + 1', day);
      }
    });
    return rejected ?? this.#memberReply(row, member, proof, now, options.random ? { random: true } : { code, invitation });
  }

  async #sameRequest(entry, proof, origin) {
    return entry.origin === origin && entry.proofDigest === await digest('proof-v1', proof);
  }

  async #join(body, origin, now, client) {
    const locator = await digest('locator', body.code ?? body.invitation);
    // A passphrase seats directly, so every wrong one spends from a budget shared by all rooms.
    const direct = !!body.code && this.passphrase;
    if (direct) {
      const { burst, refillPerSecond } = PASSPHRASE_MISSES;
      this.misses.tokens = Math.min(burst, this.misses.tokens + Math.max(0, now - this.misses.at) * refillPerSecond / 1000);
      this.misses.at = Math.max(this.misses.at, now);
      if (this.misses.tokens < 1) return fail(429, 'RATE_LIMIT');
      if (client && !this.clientMisses.available(client, now, PUBLIC_LIMITS.misses.refillPerSecond, PUBLIC_LIMITS.misses.burst)) {
        return fail(429, 'RATE_LIMIT');
      }
    }
    const miss = () => {
      this.misses.tokens--;
      if (client) this.clientMisses.take(client, now, PUBLIC_LIMITS.misses.refillPerSecond, PUBLIC_LIMITS.misses.burst);
      return invalidInvite();
    };
    const unknown = direct ? miss : body.code ? waitingApproval : invalidInvite;
    const key = await digest('join', body.joinRequestId);
    const [row] = body.code ? this.sql.exec('SELECT * FROM lease WHERE code = ?', body.code).toArray()
      : this.sql.exec('SELECT * FROM lease WHERE invitation = ?', await digest('invite-check', body.invitation)).toArray();
    if (!row) return unknown();
    const state = await this.#inspect(row, now);
    if (!state) return unknown();
    const { data, phase } = state;
    const old = data.requests.includes(key);
    if (old) {
      const member = data.members.find((entry) => entry.key === key);
      const pending = data.pending.find((entry) => entry.key === key);
      const entry = member ?? pending;
      if (!entry || entry.locator !== locator || !await this.#sameRequest(entry, body.requestProof, origin)) return unknown();
      if (member) return this.#memberReply(row, member, body.requestProof, now);
      if (phase !== 'LOBBY' || now >= row.created_at + LOBBY_MS) return unknown();
      if (!pending.seat) return waitingApproval();
      const admitted = await this.#makeMember(row, pending.seat, { key, proof: body.requestProof, locator, origin, name: body.name, cat: body.cat }, now);
      data.pending = data.pending.filter(({ id }) => id !== pending.id);
      data.members.push(admitted);
      data.host ??= admitted.id;
      this.#save(row, data);
      return this.#memberReply(row, admitted, body.requestProof, now);
    }
    if (this.#rooms().some((other) => other.id !== row.id && JSON.parse(other.body).requests.includes(key)) ||
        phase !== 'LOBBY' || now >= row.created_at + LOBBY_MS || data.requests.length >= 64) return unknown();
    const seat = this.#freeSeat(row, data);
    if (body.code && !direct) {
      // Short numbers neither reveal occupancy nor grant a seat by themselves.
      if (!seat || data.pending.length >= row.capacity - 1) return unknown();
      data.pending.push({ id: randomId(), key, locator, origin, proofDigest: await digest('proof-v1', body.requestProof),
        expiresAt: Math.min(now + PENDING_MS, row.created_at + LOBBY_MS) });
    } else {
      if (!seat) return fail(409, 'ROOM_FULL');
      const member = await this.#makeMember(row, seat, { key, proof: body.requestProof, locator, origin, name: body.name, cat: body.cat }, now);
      data.members.push(member);
      data.host ??= member.id;
    }
    data.requests.push(key);
    this.#save(row, data);
    return body.code && !direct ? waitingApproval()
      : this.#memberReply(row, data.members.at(-1), body.requestProof, now);
  }

  #freeSeat(row, data) {
    for (let seat = 1; seat <= row.capacity; seat++) {
      if (!data.members.some((entry) => entry.seat === seat) && !data.pending.some((entry) => entry.seat === seat)) return seat;
    }
    return null;
  }

  async #credential(body, origin, now) {
    const row = this.#roomById(body.roomId);
    if (!row) return null;
    const resumeDigest = await digest('resume-check', body.resumeSecret);
    // Reject foreign credentials before doing room work.
    if (!JSON.parse(row.body).members.some((entry) => entry.origin === origin && entry.resumeDigest === resumeDigest)) return null;
    const state = await this.#inspect(row, now);
    const member = state?.data.members.find((entry) => entry.resumeDigest === resumeDigest);
    return member && { row, ...state, member };
  }

  async #resume(body, origin, now) {
    const record = await this.#credential(body, origin, now);
    if (!record) return denied();
    const { row, data, member } = record;
    const ticket = randomId() + randomId();
    member.ticketDigest = await digest('ticket-check', ticket);
    member.ticketUntil = Math.min(now + TICKET_MS, row.expires_at);
    this.#save(row, data);
    return reply(200, { roomId: row.id, seat: member.seat, expiresAt: row.expires_at, ticket });
  }

  async #host(action, body, origin, now) {
    const record = await this.#credential(body, origin, now);
    if (!record || record.data.host !== record.member.id) return fail(403, 'NOT_HOST');
    const { row, data, phase } = record;
    if (phase !== 'LOBBY' || now >= row.created_at + LOBBY_MS) return fail(409, 'INVALID_PHASE');
    if (action === 'pending') {
      return reply(200, { pending: data.pending.filter((entry) => !entry.seat).map(({ id, expiresAt }) => ({ id, expiresAt })) });
    }
    const pending = data.pending.find(({ id }) => id === body.pendingId);
    if (!pending) return invalidInvite();
    if (pending.seat) return reply(200, { status: 'APPROVED' });
    const seat = this.#freeSeat(row, data);
    if (!seat) return fail(409, 'ROOM_FULL');
    pending.seat = seat;
    this.#save(row, data);
    return reply(200, { status: 'APPROVED' });
  }

  fetch(request) {
    return this.#serial(async () => {
      const now = this.now();
      this.#sweep(now);
      if (!await this.#operating(now)) return Response.json(unavailable().body, { status: 503 });
      const origin = request.headers.get('X-Origin');
      const ticketDigest = await digest('ticket-check', request.headers.get('X-Ticket'));
      const located = this.#rooms().find((row) => JSON.parse(row.body).members.some((entry) =>
        entry.origin === origin && entry.ticketDigest === ticketDigest && now < entry.ticketUntil));
      if (!this.#allowed('upgrade', located?.id ?? 'invalid', now)) return Response.json({ code: 'RATE_LIMIT' }, { status: 429 });
      const state = located && await this.#inspect(located, now);
      const member = state?.data.members.find((entry) => entry.ticketDigest === ticketDigest);
      if (!member || this.now() >= member.ticketUntil) return Response.json(denied().body, { status: 403 });
      // Spend before handing off. A failed delivery requires a newly authenticated resume.
      member.ticketDigest = null;
      member.ticketUntil = 0;
      // Keep uncertain deliveries reserved; inspect uses the actual RoomDO membership on the next request.
      this.#save(located, state.data);
      await this.storage.sync();
      const headers = { Upgrade: 'websocket', 'X-Room': located.id, 'X-Member': member.id,
        'X-Seat': String(member.seat), 'X-Created': String(located.created_at), 'X-Capacity': String(located.capacity),
        'X-Orientation': JSON.parse(located.body).orientation ?? 'upright',
        ...(JSON.parse(located.body).cpus ? { 'X-Cpus': JSON.stringify(JSON.parse(located.body).cpus) } : {}),
        ...(member.name ? { 'X-Name': member.name } : {}),
        ...(member.cat ? { 'X-Cat': String(member.cat) } : {}),
        ...(member.banzuke ? { 'X-Banzuke': member.banzuke } : {}),
        ...(JSON.parse(located.body).random ? { 'X-Random': '1' } : {}),
        ...(JSON.parse(located.body).pool ? { 'X-Pool': JSON.parse(located.body).pool } : {}) };
      if (this.env.M4_B_DIRECT_STOP && !this.#currentGrant()) {
        return Response.json(unavailable().body, { status: 503 });
      }
      const response = await this.#stub(located.id).fetch(new Request('http://room.internal/connect', { headers }));
      if (this.env.M4_B_DIRECT_STOP && !this.#currentGrant()) {
        return Response.json(unavailable().body, { status: 503 });
      }
      if (response.status === 101) {
        member.bound = true;
        this.#save(located, state.data);
        await this.storage.sync();
      }
      return response;
    });
  }

  #operatingUntil() {
    return this.sql.exec('SELECT until_ms FROM operating_lease WHERE id = 1').toArray()[0]?.until_ms;
  }

  #trialHorizon() {
    return this.headToHead ? this.sql.exec('SELECT until_ms FROM trial_horizon WHERE id = 1').toArray()[0]?.until_ms : undefined;
  }

  #currentGrant() {
    const until = this.#operatingUntil();
    return this.env.M4_B_DIRECT_STOP && this.#mode() === 'open' && this.now() < until ? until : null;
  }

  async operatingGrant() {
    await this.storage.sync();
    return this.#currentGrant();
  }

  async #operating(now) {
    if (this.#mode() === 'emergency') return false;
    if (!this.env.M4_B_DIRECT_STOP) return true;
    const expiry = this.#operatingUntil();
    if (expiry === undefined) return false;
    if (now < expiry) return true;
    await this.#persistEmergency();
    return false;
  }

  async armTrial() {
    const now = this.now();
    const previous = this.#operatingUntil();
    if (!this.env.M4_B_DIRECT_STOP || this.#mode() !== 'open') return null;
    if (previous !== undefined && now >= previous) {
      await this.#persistEmergency();
      return null;
    }
    const horizon = this.headToHead ? this.#trialHorizon() ?? now + HEAD_TO_HEAD_WINDOW_MS : undefined;
    const until = Math.min(now + TRIAL_LEASE_MS, horizon ?? Infinity);
    // Schedule before the grant; a failed alarm cannot leave a new grant behind.
    try {
      await this.#arm(until);
    } catch {
      await this.#persistEmergency();
      return null;
    }
    if (this.#mode() !== 'open' || previous !== this.#operatingUntil() ||
        (previous !== undefined && this.now() >= previous) || this.now() >= until) return null;
    this.storage.transactionSync(() => {
      if (horizon !== undefined) this.sql.exec('INSERT OR IGNORE INTO trial_horizon VALUES (1, ?)', horizon);
      this.sql.exec('INSERT INTO operating_lease VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET until_ms = excluded.until_ms', until);
    });
    await this.storage.sync();
    if (this.#currentGrant() !== until) return null;
    // A room receives only a committed grant and rechecks it over the private binding.
    const results = await Promise.all(this.#rooms().map(async ({ id }) => {
      try {
        const result = await withTrialRpcDeadline(this.#stub(id).renewOperatingLease(until));
        return result === 'closed' && !this.#roomById(id) ? 'inactive' : result;
      } catch {
        return null;
      }
    }));
    if (this.#currentGrant() !== until) return null;
    if (results.some((result) => !['renewed', 'inactive'].includes(result))) {
      await this.#persistEmergency();
      return null;
    }
    return horizon === undefined ? { until } : { until, trialEndsAt: horizon };
  }

  async stopStatus() {
    if (this.env.M4_B_DIRECT_STOP) {
      const expiry = this.#operatingUntil();
      if (expiry !== undefined && this.now() >= expiry) await this.#persistEmergency();
    }
    const mode = this.#mode();
    const rooms = mode === 'emergency' ? this.#rooms() : [];
    return { mode, until: this.#operatingUntil() ?? null, pendingRooms: mode === 'emergency' ? rooms.length : null,
      ...(this.headToHead ? { trialEndsAt: this.#trialHorizon() ?? null } : {}),
      ...(this.env.M4_B_DIRECT_STOP ? { unconfirmedRooms: rooms.filter(({ id }) => this.sql.exec(
        'SELECT attempts FROM stop_retry WHERE room_id = ? AND next_at IS NULL', id).toArray().length > 0).length } : {}) };
  }

  // Private binding RPC for the private service's operator. Counts only; no room IDs or codes.
  operatorStatus() {
    if (this.env.M4_B_DIRECT_STOP || this.env.M4_B_TRIAL_ID) throw new Error('Not available in a trial');
    return this.#serial(() => {
      const now = this.now();
      this.#sweep(now);
      const rooms = this.#rooms();
      const today = this.sql.exec('SELECT rooms FROM daily WHERE day = ?', Math.floor(now / DAY_MS)).toArray()[0]?.rooms ?? 0;
      return { mode: this.#mode(), activeRooms: rooms.length, activeSeats: rooms.reduce((sum, row) => sum + row.capacity, 0),
        roomsToday: today, limits: { rooms: ADMISSION_LIMITS.rooms, seats: ADMISSION_LIMITS.seats, dailyRooms: ADMISSION_LIMITS.dailyRooms } };
    });
  }

  async #persistEmergency(schedule = true) {
    if (this.#mode() !== 'emergency') {
      this.storage.transactionSync(() => {
        this.sql.exec("INSERT INTO mode VALUES (1, 'emergency') ON CONFLICT(id) DO UPDATE SET value = 'emergency'");
        for (const { id } of this.#rooms()) this.sql.exec('INSERT INTO stop_retry VALUES (?, 0, ?)', id, this.now());
      });
    }
    await this.storage.sync();
    // Arm the recovery loop even if the caller disconnects before the first delivery.
    if (schedule) await withTrialRpcDeadline(this.#scheduleRetries()).catch(() => {});
  }

  async #scheduleRetries() {
    const { next } = this.sql.exec('SELECT min(next_at) AS next FROM stop_retry').one();
    if (next !== null) await this.#arm(next);
  }

  async #deliverStop() {
    const now = this.now();
    const due = this.sql.exec('SELECT * FROM stop_retry WHERE next_at <= ?', now).toArray();
    for (const { room_id: id, attempts } of due) {
      const interval = STOP_RETRY_MS[attempts];
      // Spend an attempt durably before calling the room. Further stop requests cannot reset it.
      this.sql.exec('UPDATE stop_retry SET attempts = ?, next_at = ? WHERE room_id = ?',
        attempts + 1, interval === undefined ? null : now + interval, id);
    }
    await this.storage.sync();
    await withTrialRpcDeadline(this.#scheduleRetries()).catch(() => {});
    await Promise.all(due.map(async ({ room_id: id }) => {
      try {
        if ((await withTrialRpcDeadline(this.#stub(id).shutdown()))?.closed) this.#remove(id);
      } catch {
        // Recovery alarms or a positive room acknowledgement can settle this record.
      }
    }));
  }

  // Private binding RPC.
  setMode(mode) {
    if (!modes.includes(mode)) throw new RangeError('Invalid admission mode');
    if (this.env.M4_B_DIRECT_STOP) {
      if (mode !== 'emergency') throw new Error('Direct-stop trial cannot change admission mode');
      return this.#persistEmergency().then(() => this.#deliverStop());
    }
    return this.#serial(() => this.#applyMode(mode));
  }

  async stopTrial(command) {
    if (this.env.M4_B_DIRECT_STOP) {
      if (!validTrialStop(command, this.env.M4_B_TRIAL_ID, this.now()) || command.mode !== 'emergency') return null;
      await this.#persistEmergency();
      await this.#deliverStop();
      const { mode, pendingRooms } = await this.stopStatus();
      return { mode, pendingRooms };
    }
    return this.#serial(async () => {
      if (!validTrialStop(command, this.env.M4_B_TRIAL_ID, this.now())) return null;
      const mode = this.#mode() === 'emergency' ? 'emergency' : command.mode;
      if (mode !== this.#mode() || command.mode === 'emergency') await this.#applyMode(mode);
      return { mode, pendingRooms: mode === 'emergency' ? this.#rooms().length : 0 };
    });
  }

  async #applyMode(mode) {
    const previous = this.#mode();
    if (mode !== 'emergency' && previous === 'emergency' &&
        (this.env.M4_B_TRIAL_ID || this.#rooms().length)) throw new Error('Emergency shutdown cannot be reopened');
    if (mode === 'emergency' && !this.env.M4_B_DIRECT_STOP) await this.#arm(this.now() + 1_000);
    this.sql.exec('INSERT INTO mode VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value', mode);
    await this.storage.sync();
    if (mode === 'emergency') {
      await this.#shutdown();
    }
  }

  async #shutdown() {
    // Keep failed rooms on the retry list until shutdown or absolute expiry.
    for (const row of this.#rooms()) {
      try {
        const result = await this.#stub(row.id).shutdown();
        if (this.env.M4_B_DIRECT_STOP && !result?.closed) throw new Error('Room closure unconfirmed');
        this.#remove(row.id);
      } catch {
        await this.#arm(this.now() + 1_000).catch(error => {
          if (!this.env.M4_B_DIRECT_STOP) throw error;
        });
      }
    }
  }

  retire(id, closureConfirmed) {
    if (this.env.M4_B_DIRECT_STOP) {
      // Only the private room binding can report a durable close and drained sockets.
      if (closureConfirmed !== true) return false;
      this.#remove(id);
      return true;
    }
    return this.#serial(() => this.#remove(id));
  }

  async #directAlarm() {
    const now = this.now();
    this.#sweep(now);
    const until = this.#operatingUntil();
    if (until !== undefined && now >= until) await this.#persistEmergency(false);
    if (this.#mode() === 'emergency') await this.#deliverStop();
    else if (until !== undefined) await this.#arm(until);
    if (this.#mode() !== 'emergency') {
      // A reservation with no connected room has no RoomDO to notify us on closure.
      for (const row of this.#rooms()) {
        const lobbyEnds = row.created_at + LOBBY_MS;
        const next = now < lobbyEnds ? lobbyEnds : row.expires_at;
        if (now >= lobbyEnds) {
          try {
            const live = await withTrialRpcDeadline(this.#stub(row.id).admissionStatus());
            if (!live || live.phase === 'CLOSED') {
              if ((await withTrialRpcDeadline(this.#stub(row.id).shutdown()))?.closed) this.#remove(row.id);
            }
          } catch {
            // The room can confirm closure itself. Keep the reservation meanwhile.
          }
        }
        if (next > now && this.#roomById(row.id)) await this.#arm(next);
      }
    }
    await this.#scheduleCleanup();
  }

  async #scheduleCleanup() {
    const { due } = this.sql.exec('SELECT min(expires_at) AS due FROM creation').one();
    if (due !== null) await this.#arm(due);
    const { day } = this.sql.exec('SELECT min(day) AS day FROM daily').one();
    if (day !== null) await this.#arm((day + 1) * DAY_MS);
  }

  alarm() {
    if (this.env.M4_B_DIRECT_STOP) return this.#directAlarm();
    return this.#serial(async () => {
      const now = this.now();
      this.#sweep(now);
      if (this.#mode() === 'emergency') {
        await this.#shutdown();
      } else {
        for (const row of this.#rooms()) {
          const idleAt = row.created_at + LOBBY_MS;
          try {
            if (idleAt <= now) await this.#inspect(row, now);
            if (this.#roomById(row.id)) await this.#arm(idleAt > now ? idleAt : row.expires_at);
          } catch {
            await this.#arm(now + 5_000);
          }
        }
      }

      await this.#scheduleCleanup();
    });
  }
}
