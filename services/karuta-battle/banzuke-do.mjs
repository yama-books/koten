import { DurableObject } from 'cloudflare:workers';
import { Buckets, digest, longCapability } from './admission-policy.mjs';
import { countedBouts, MIN_PEOPLE, ranked, standings, validTitles, WEEK_MS, weekOf, weekStart } from './banzuke.mjs';
import { playerName, validCat } from './player-names.mjs';

export const BANZUKE_NAME = 'banzuke-v1';
/** A device keeps the token; the service stores only this digest of it. */
export const banzukeId = (token) => digest('banzuke-v1', token);
const MAX_ENTRIES = 5_000;
/** The operator page looks back over these days; older counts are erased. */
const TALLY_DAYS = 90;
/** Sister apps whose visits are counted, with the prefix of their counts in `tally`. */
export const VISIT_APPS = Object.freeze({ 'vintage-kana': 'kana', conj: 'conj' });
/** What else an app counts one at a time: event → the rest of its name in `tally`. */
export const VISIT_EVENTS = Object.freeze({ 'vintage-kana': Object.freeze({ convert: 'Conversions', image: 'Images' }) });
const dateInJapan = (now) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
const RESULTS = new Set(['W', 'L', 'D']);

/**
 * The weekly banzuke, apart from admission and the rooms: when it fails, matches go on without it.
 * It keeps this week and the last one, and holds no address, room or poem.
 */
export class BanzukeDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.storage = ctx.storage;
    this.clients = new Buckets(4096);
    this.all = new Buckets(1);
    // A whole class behind one address may finish at the same time; a script may not fill the table.
    this.cpu = new Buckets(4096, 600_000);
    // Visits to a sister app have buckets of their own, so they never hold up the banzuke.
    this.visits = new Buckets(4096);
    this.allVisits = new Buckets(1);
    this.weeks = new Map();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS entry (
      week INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, cat INTEGER NOT NULL, record TEXT NOT NULL, PRIMARY KEY (week, id)
    ) WITHOUT ROWID`);
    // Whom each entry has met this week, so one opponent counts once.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS met (
      week INTEGER NOT NULL, id TEXT NOT NULL, opponent TEXT NOT NULL, PRIMARY KEY (week, id, opponent)
    ) WITHOUT ROWID`);
    // Whom each result was against, for the strength: [[opponent digest or null for a CPU, result, CPU step, match id], …], oldest first.
    // A table of its own, so the version before it can still run on this storage.
    this.sql.exec('CREATE TABLE IF NOT EXISTS bouts (week INTEGER NOT NULL, id TEXT NOT NULL, list TEXT NOT NULL, PRIMARY KEY (week, id)) WITHOUT ROWID');
    // The learning titles a device sent with its latest look at the banzuke: [[title id, step], …]. No count or score.
    this.sql.exec('CREATE TABLE IF NOT EXISTS titles (id TEXT PRIMARY KEY, week INTEGER NOT NULL, list TEXT NOT NULL) WITHOUT ROWID');
    // Someone who withdrew stays out even if a match they were in ends later.
    this.sql.exec('CREATE TABLE IF NOT EXISTS withdrawn (id TEXT PRIMARY KEY, week INTEGER NOT NULL) WITHOUT ROWID');
    // For the operator page: how many devices and matches a day, and the digests of today's devices so one counts once.
    this.sql.exec('CREATE TABLE IF NOT EXISTS tally (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS today (day TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (day, id)) WITHOUT ROWID');
  }

  now() { return Date.now(); }

  #tally(kind, ids) {
    const now = this.now();
    const day = dateInJapan(now);
    const count = (name) => this.sql.exec('INSERT INTO tally VALUES (?, ?, 1) ON CONFLICT(day, kind) DO UPDATE SET n = n + 1', day, name);
    this.sql.exec('DELETE FROM tally WHERE day < ?', dateInJapan(now - TALLY_DAYS * 86_400_000));
    this.sql.exec('DELETE FROM today WHERE day < ?', day);
    count(kind);
    for (const id of ids) {
      if (this.sql.exec('SELECT id FROM today WHERE day = ? AND id = ?', day, id).toArray().length) continue;
      this.sql.exec('INSERT INTO today VALUES (?, ?)', day, id);
      count('people');
    }
  }

  /** Adds a visit to a sister app to the day's counts. Nothing about the caller is stored; `first` is the device's own word. */
  visit({ app, event, first, count }, client) {
    const now = this.now();
    if (!this.visits.take(client ?? 'all', now, 1, 60) || !this.allVisits.take('all', now, 20, 200)) return { status: 429, body: { code: 'RATE_LIMIT' } };
    const day = dateInJapan(now);
    const add = (kind, n) => this.sql.exec('INSERT INTO tally VALUES (?, ?, ?) ON CONFLICT(day, kind) DO UPDATE SET n = n + excluded.n', day, kind, n);
    this.sql.exec('DELETE FROM tally WHERE day < ?', dateInJapan(now - TALLY_DAYS * 86_400_000));
    if (event === 'open') {
      add(`${VISIT_APPS[app]}Views`, 1);
      if (first) add(`${VISIT_APPS[app]}Devices`, 1);
    } else if (event === 'answer') add(`${VISIT_APPS[app]}Answers`, count);
    else add(VISIT_APPS[app] + VISIT_EVENTS[app][event], 1);
    return { status: 200, body: { counted: true } };
  }

  /** Private binding RPC for the operator page. Counts only; no name, token or digest. */
  operatorCounts() {
    const week = weekOf(this.now());
    this.#sweep(week);
    const days = {};
    for (const { day, kind, n } of this.sql.exec('SELECT day, kind, n FROM tally').toArray()) (days[day] ??= {})[kind] = n;
    return { week: this.#entries(week).length, lastWeek: this.#entries(week - 1).length, needed: MIN_PEOPLE, days };
  }

  #sweep(week) {
    for (const table of ['entry', 'met', 'bouts', 'withdrawn', 'titles']) this.sql.exec(`DELETE FROM ${table} WHERE week < ?`, week - 1);
    for (const kept of this.weeks.keys()) if (kept < week - 1) this.weeks.delete(kept);
  }

  #entries(week) {
    let entries = this.weeks.get(week);
    if (!entries) {
      const lists = new Map(this.sql.exec('SELECT id, list FROM bouts WHERE week = ?', week).toArray().map(({ id, list }) => [id, JSON.parse(list)]));
      const titles = new Map(this.sql.exec('SELECT id, list FROM titles').toArray().map(({ id, list }) => [id, JSON.parse(list)]));
      entries = ranked(this.sql.exec('SELECT id, name, cat, record FROM entry WHERE week = ?', week).toArray()
        .map((entry) => ({ ...entry, titles: titles.get(entry.id) ?? [], bouts: lists.get(entry.id) ?? [] })));
      this.weeks.set(week, entries);
    }
    return entries;
  }

  async #arm(week) {
    if (await this.storage.getAlarm() === null) await this.storage.setAlarm(weekStart(week + 1));
  }

  // Private binding RPC from a room. Each player: { id?, name, cat, result }.
  async record(players) {
    const alias = await Promise.all(players.map(({ id, name, cat }) => id ?? digest('banzuke-guest', name ?? null, cat ?? null)));
    const week = weekOf(this.now());
    this.#sweep(week);
    this.storage.transactionSync(() => {
      const present = players.map(({ id }) => id).filter((id) => longCapability(id) && !this.#left(id));
      if (present.length) this.#tally('random', present);
      players.forEach(({ id, name, cat, result }, index) => {
        const opponent = alias[1 - index];
        if (players.length !== 2 || !longCapability(id) || !playerName(name) || !validCat(cat) || !RESULTS.has(result) || opponent === id) return;
        this.#add(week, id, name, cat, result, opponent, [opponent, result]);
      });
    });
    this.weeks.delete(week);
    await this.#arm(week);
  }

  #left(id) { return this.sql.exec('SELECT id FROM withdrawn WHERE id = ?', id).toArray().length > 0; }

  /** Adds one result unless the person withdrew or met this opponent already; past a hundred against the CPU the oldest makes room. */
  #add(week, id, name, cat, result, opponent, bout) {
    if (this.#left(id)) return;
    if (this.sql.exec('SELECT id FROM met WHERE week = ? AND id = ? AND opponent = ?', week, id, opponent).toArray().length) return;
    const record = this.sql.exec('SELECT record FROM entry WHERE week = ? AND id = ?', week, id).toArray()[0]?.record;
    if (record === undefined && this.sql.exec('SELECT count(*) AS n FROM entry WHERE week = ?', week).one().n >= MAX_ENTRIES) return;
    this.sql.exec('INSERT INTO met VALUES (?, ?, ?)', week, id, opponent);
    const list = this.#bouts(week, id);
    // Results kept before the opponent was weigh as much as a CPU's, so they make room like one.
    const before = Array.from((record ?? '').slice(0, Math.max(0, (record ?? '').length - list.length)), (old) => [null, old, null]);
    const all = [...before, ...list, bout];
    const kept = countedBouts(all, ([other]) => other === null);
    // What is no longer kept leaves nothing behind, so the table stays small.
    for (const [, , , matchId] of all.filter((one) => !kept.includes(one))) if (matchId) this.sql.exec('DELETE FROM met WHERE week = ? AND id = ? AND opponent = ?', week, id, 'cpu:' + matchId);
    this.sql.exec(`INSERT INTO entry VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(week, id) DO UPDATE SET name = excluded.name, cat = excluded.cat, record = excluded.record`, week, id, name, cat, kept.map(([, one]) => one).join(''));
    this.#keep(week, id, kept);
  }

  #bouts(week, id) {
    const kept = this.sql.exec('SELECT list FROM bouts WHERE week = ? AND id = ?', week, id).toArray()[0];
    return kept ? JSON.parse(kept.list) : [];
  }

  #keep(week, id, list) { this.sql.exec('INSERT OR REPLACE INTO bouts VALUES (?, ?, ?)', week, id, JSON.stringify(list)); }

  /**
   * A finished match against the CPU, as the device tells it: the service did not see the match and cannot check it.
   * The match id stands in for the opponent, so sending it again changes nothing.
   * `level` is the strongest CPU at the table; apps before 0.15.0 do not send it.
   */
  async recordCpu({ token, matchId, name, cat, result, level }, client) {
    if (!this.cpu.take(client ?? 'all', this.now(), 0.1, 60)) return { status: 429, body: { code: 'RATE_LIMIT' } };
    const id = await banzukeId(token);
    const week = weekOf(this.now());
    this.#sweep(week);
    const opponent = 'cpu:' + matchId;
    this.storage.transactionSync(() => {
      const sentBefore = this.sql.exec('SELECT id FROM met WHERE week = ? AND id = ? AND opponent = ?', week, id, opponent).toArray().length;
      if (!sentBefore && !this.#left(id)) this.#tally('cpu', [id]);
      this.#add(week, id, name, cat, result, opponent, [null, result, level ?? null, matchId]);
    });
    this.weeks.delete(week);
    await this.#arm(week);
    return { status: 200, body: { recorded: true } };
  }

  /**
   * This week's table and the last one's, with the caller's own line when they take part.
   * A device on the banzuke may send its learning titles along; they replace what it sent before.
   */
  async view(token, client, titles) {
    const now = this.now();
    if (!this.#allowed(client, now)) return { status: 429, body: { code: 'RATE_LIMIT' } };
    const id = token === undefined ? undefined : await banzukeId(token);
    const week = weekOf(now);
    this.#sweep(week);
    if (id !== undefined && validTitles(titles) && !this.#left(id) &&
        (this.sql.exec('SELECT id FROM titles WHERE id = ?', id).toArray().length || this.sql.exec('SELECT count(*) AS n FROM titles').one().n < MAX_ENTRIES)) {
      this.sql.exec('INSERT OR REPLACE INTO titles VALUES (?, ?, ?)', id, week, JSON.stringify(titles));
      this.weeks.clear();
    }
    return { status: 200, body: { week, now: standings(this.#entries(week), id), last: standings(this.#entries(week - 1), id) } };
  }

  /** Takes a person off the banzuke and erases what was kept about them. */
  async withdraw(token, client) {
    const now = this.now();
    if (!this.#allowed(client, now)) return { status: 429, body: { code: 'RATE_LIMIT' } };
    const id = await banzukeId(token);
    const week = weekOf(now);
    this.storage.transactionSync(() => {
      // Their opponents keep the result, against nobody in particular.
      const gone = 'gone:' + crypto.randomUUID();
      for (const { week: when, id: other } of this.sql.exec('SELECT week, id FROM met WHERE opponent = ?', id).toArray()) {
        this.#keep(when, other, this.#bouts(when, other).map((bout) => bout[0] === id ? [gone, ...bout.slice(1)] : bout));
      }
      this.sql.exec('DELETE FROM bouts WHERE id = ?', id);
      this.sql.exec('DELETE FROM entry WHERE id = ?', id);
      this.sql.exec('DELETE FROM titles WHERE id = ?', id);
      this.sql.exec('DELETE FROM met WHERE id = ? OR opponent = ?', id, id);
      this.sql.exec('DELETE FROM today WHERE id = ?', id);
      this.sql.exec('INSERT OR REPLACE INTO withdrawn VALUES (?, ?)', id, week);
    });
    this.weeks.clear();
    await this.#arm(week);
    return { status: 200, body: { withdrawn: true } };
  }

  #allowed(client, now) {
    return this.clients.take(client ?? 'all', now, 1, 20) && this.all.take('all', now, 30, 120);
  }

  async alarm() {
    const week = weekOf(this.now());
    this.#sweep(week);
    const left = ['entry', 'met', 'withdrawn', 'titles'].some((table) => this.sql.exec(`SELECT week FROM ${table} LIMIT 1`).toArray().length);
    if (left) await this.storage.setAlarm(weekStart(week) + WEEK_MS);
  }
}
