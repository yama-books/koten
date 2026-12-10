// Deterministic admission model for local simulation. IDs are fixture identifiers.
const DAY_MS = 86_400_000;

export const ADMISSION_LIMITS = Object.freeze({
  rooms: 10,
  seats: 40,
  dailyRooms: 40,
  ttlMs: 15 * 60 * 1000,
});

const isId = (id) => typeof id === "string" && id.length > 0;
const rejected = (reason) => ({ ok: false, reason });

export class AdmissionSimulation {
  #mode = "open";
  #now = 0;
  #active = new Map();
  #usedRoomIds = new Set();
  #requests = new Map();
  #daily = new Map();
  #reservedSeats = 0;

  reserve({ requestId, roomId, seats }, now) {
    this.sweep(now);
    if (!isId(requestId) || !isId(roomId) || !Number.isInteger(seats) || seats < 2 || seats > 4) {
      return rejected("invalid-request");
    }

    const previous = this.#requests.get(requestId);
    if (previous) {
      if (previous.roomId !== roomId || previous.seats !== seats) return rejected("request-conflict");
      return this.#active.has(roomId) ? { ok: true, lease: previous } : rejected("room-closed");
    }
    if (this.#mode !== "open") return rejected(this.#mode);
    if (this.#usedRoomIds.has(roomId)) return rejected("room-id-used");
    if (this.#reservedSeats + seats > ADMISSION_LIMITS.seats) return rejected("seat-limit");
    if (this.#active.size >= ADMISSION_LIMITS.rooms) return rejected("room-limit");

    const expiresAt = now + ADMISSION_LIMITS.ttlMs;
    const firstDay = Math.floor(now / DAY_MS);
    // A lease ends at expiresAt, so midnight itself belongs to no outgoing lease.
    const lastDay = Math.floor((expiresAt - 1) / DAY_MS);
    const days = firstDay === lastDay ? [firstDay] : [firstDay, lastDay];
    if (days.some((day) => this.#daily.get(day) >= ADMISSION_LIMITS.dailyRooms)) {
      return rejected("daily-limit");
    }

    const lease = Object.freeze({ roomId, seats, expiresAt });
    for (const day of days) this.#daily.set(day, (this.#daily.get(day) ?? 0) + 1);
    this.#active.set(roomId, lease);
    this.#usedRoomIds.add(roomId);
    this.#requests.set(requestId, lease);
    this.#reservedSeats += seats;
    return { ok: true, lease };
  }

  room(roomId, now) {
    this.sweep(now);
    return this.#active.get(roomId) ?? null;
  }

  close(roomId, now) {
    this.sweep(now);
    return this.#release(roomId);
  }

  setMode(mode, now) {
    if (!["open", "drain", "emergency"].includes(mode)) throw new RangeError("Invalid admission mode");
    this.sweep(now);
    this.#mode = mode;
    if (mode === "emergency") {
      for (const roomId of this.#active.keys()) this.#release(roomId);
    }
  }

  sweep(now) {
    if (!Number.isSafeInteger(now) || now < this.#now || now > Number.MAX_SAFE_INTEGER - ADMISSION_LIMITS.ttlMs) {
      throw new RangeError("Expected nondecreasing UTC milliseconds");
    }
    this.#now = now;
    for (const [roomId, lease] of this.#active) {
      if (now >= lease.expiresAt) this.#release(roomId);
    }
    for (const [requestId, lease] of this.#requests) {
      if (now >= lease.expiresAt) this.#requests.delete(requestId);
    }
    const today = Math.floor(now / DAY_MS);
    for (const day of this.#daily.keys()) {
      if (day < today) this.#daily.delete(day);
    }
  }

  inspect(now) {
    this.sweep(now);
    const today = Math.floor(now / DAY_MS);
    return {
      mode: this.#mode,
      rooms: this.#active.size,
      seats: this.#reservedSeats,
      utcDay: today,
      dailyRooms: this.#daily.get(today) ?? 0,
      nextDayRooms: this.#daily.get(today + 1) ?? 0,
    };
  }

  #release(roomId) {
    const lease = this.#active.get(roomId);
    if (!lease) return false;
    this.#active.delete(roomId);
    this.#reservedSeats -= lease.seats;
    return true;
  }
}
