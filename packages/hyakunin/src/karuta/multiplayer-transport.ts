import type { Orientation } from './engine.ts';
import { useEffect, useRef, useState } from 'preact/hooks';
import { myNameCode } from './player-name.ts';
import { myCat } from './player-cat.ts';
import { estimateClock } from '../../../../services/karuta-battle/clock.mjs';
import { LOCAL_HYAKUNIN_VERSION } from '../../../../services/karuta-battle/hyakunin-local.mjs';

export type Player = { seat: number; ready: boolean; score: number; attempted: boolean };
export type Slot = { id: string; owner: number | null; missed: boolean };
/** A CPU seat the server plays; the character comes from the app's own list. */
export type Bot = { seat: number; id: string; level: number };
export type RoomCpu = { id: string; level: number };
type Phase = 'LOBBY' | 'COUNTDOWN' | 'ROUND_OPEN' | 'ROUND_REVIEW' | 'PAUSED' | 'RESULTS' | 'CLOSED';
export type Snapshot = {
  type: 'SNAPSHOT'; matchId: string; roundId?: string; epoch?: number; revision: number;
  payload: { phase: Phase; capacity: number; bots?: Bot[];
    /** Name codes by seat, from people whose app sends one. */ names?: Record<string, string>;
    /** Cat numbers by seat, likewise. */ cats?: Record<string, number>; players: Player[]; slots: Slot[]; connectedSeats: number[];
    rematchReadySeats?: number[]; /** The winning seats of each earlier match in this room. */ series?: number[][]; layout?: { orientation: Orientation; angles: Record<string, number> }; prompt: string | null; startAt: number | null; deadlineAt: number | null;
    datasetVersion: string; expiresAt: number };
};
type Seat = { roomId: string; seat: number; resumeSecret: string; expiresAt: number;
  /** The other player is whoever was looking for a match, not a friend with the passphrase. */ random?: true };
type Grant = Seat & { ticket?: string; invitation?: string; code?: string };
type Pending = { id: string; expiresAt: number };
type Sample = { c0: number; c1: number; s0: number; s1: number };
const localStorageKey = 'hyakunin-karuta-local-seat-v1';

function savedSeat(storageKey: string): Seat | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (stored && /^[0-9a-f]{32}$/.test(stored.roomId) && /^[0-9a-f]{64}$/.test(stored.resumeSecret) &&
        [1, 2, 3, 4].includes(stored.seat) && Number.isSafeInteger(stored.expiresAt) && Date.now() < stored.expiresAt) return stored;
    sessionStorage.removeItem(storageKey);
  } catch { /* A session can still play with credentials in memory. */ }
  return null;
}

const requestId = () => crypto.randomUUID();
const proof = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
const admissionId = () => crypto.randomUUID().replaceAll('-', '');

export function roundKey(snapshot: Snapshot): string {
  return [snapshot.matchId, snapshot.roundId, snapshot.epoch].join(':');
}

export function useBattle(endpoint: string, trialVersion?: string, roomCapacity: 2 | 4 = 4) {
  const datasetVersion = trialVersion ?? LOCAL_HYAKUNIN_VERSION;
  const storageKey = trialVersion ? 'hyakunin-karuta-trial-seat-v1' : localStorageKey;
  const [seat, setSeat] = useState<Seat | null>(() => savedSeat(storageKey));
  const [host, setHost] = useState<{ code: string; invitation: string } | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'offline'>('idle');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [clockChecking, setClockChecking] = useState(false);
  const [clock, setClock] = useState<number | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const active = useRef(true);
  const requestBusy = useRef(false);
  const attempt = useRef<{ input: string; id: string; proof: string }>();
  const version = useRef(-1);
  const samples = useRef<Sample[]>([]);
  const expectedProbe = useRef<string>();
  const clockTimeout = useRef(0);
  const socketTimeout = useRef(0);

  function stop() {
    clearTimeout(clockTimeout.current);
    clearTimeout(socketTimeout.current);
    const existing = socket.current;
    socket.current = null;
    expectedProbe.current = undefined;
    if (existing && existing.readyState < WebSocket.CLOSING) existing.close();
  }
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; stop(); };
  }, []);

  async function post<T>(route: string, body: object): Promise<T> {
    const response = await fetch(endpoint + '/v1/' + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      credentials: trialVersion ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6500),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.code === 'string' ? result.code : 'SERVICE_UNAVAILABLE');
    return result;
  }

  function send(type: string, payload: object = {}, match?: Snapshot, id = requestId()): boolean {
    const ws = socket.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    if (type !== 'CLOCK_PING') setError('');
    const round = match && type !== 'REMATCH_READY' ? { roundId: match.roundId, epoch: match.epoch } : {};
    ws.send(JSON.stringify({ v: 1, type, requestId: id, payload, ...(match ? { matchId: match.matchId, ...round } : {}) }));
    return true;
  }

  function probe() {
    const id = requestId();
    expectedProbe.current = id;
    const c0 = performance.now();
    if (!send('CLOCK_PING', { clientStamp: c0, seq: samples.current.length }, undefined, id)) return;
    clearTimeout(clockTimeout.current);
    clockTimeout.current = window.setTimeout(() => {
      expectedProbe.current = undefined;
      setClockChecking(false);
      setError('CLOCK_UNSTABLE');
    }, 3500);
  }
  function syncClock() {
    if (socket.current?.readyState !== WebSocket.OPEN || expectedProbe.current) return;
    setClockChecking(true);
    samples.current = [];
    setClock(null);
    setError('');
    probe();
  }

  function connect(ticket: string) {
    stop();
    version.current = -1;
    setSnapshot(null);
    setClock(null);
    setStatus('connecting');
    const ws = new WebSocket(endpoint.replace(/^http:/, 'ws:') + '/v1/ws', ['karuta-v1', 'ticket.' + ticket]);
    socket.current = ws;
    const offline = () => {
      if (socket.current !== ws || !active.current) return;
      stop();
      setStatus('offline');
      setClockChecking(false);
      setClock(null);
    };
    socketTimeout.current = window.setTimeout(offline, 6500);
    ws.onopen = () => {
      if (socket.current !== ws) return;
      clearTimeout(socketTimeout.current);
      setStatus('live');
      syncClock();
    };
    ws.onerror = offline;
    ws.onclose = offline;
    ws.onmessage = ({ data }) => {
      if (socket.current !== ws || typeof data !== 'string' || data.length > 16_384) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (!message || message.v !== 1) return;
      if (message.type === 'SNAPSHOT' && Number.isSafeInteger(message.revision) && message.revision >= version.current) {
        const payload = message.payload;
        if (!payload || payload.datasetVersion !== datasetVersion || !Array.isArray(payload.slots) ||
            !Array.isArray(payload.players) || !Array.isArray(payload.connectedSeats)) {
          setError('VERSION_MISMATCH');
          offline();
          return;
        }
        version.current = message.revision;
        setSnapshot(message as Snapshot);
      } else if (message.type === 'CLOCK_PONG' && expectedProbe.current === message.requestId) {
        const { clientStamp: c0, serverReceiveAt: s0, serverSendAt: s1 } = message.payload;
        const c1 = performance.now();
        // The integer wall clock can round a sub-millisecond interval up by one tick.
        const sample = { c0, c1, s0, s1: s1 - s0 <= c1 - c0 + 1 ? Math.min(s1, s0 + c1 - c0) : s1 };
        samples.current.push(sample);
        clearTimeout(clockTimeout.current);
        expectedProbe.current = undefined;
        if (samples.current.length < 5) { probe(); return; }
        setClockChecking(false);
        try {
          const estimate = estimateClock(samples.current);
          if (estimate.stable) { setClock(estimate.offset); return; }
        } catch { /* The user can run another clock check. */ }
        setError('CLOCK_UNSTABLE');
      } else if (message.type === 'ERROR') {
        setError(message.payload?.code ?? 'SERVICE_UNAVAILABLE');
      }
    };
  }

  function remember(grant: Grant) {
    const { roomId, seat: number, resumeSecret, expiresAt } = grant;
    const accepted: Seat = { roomId, seat: number, resumeSecret, expiresAt, ...(grant.random && { random: true as const }) };
    setSeat(accepted);
    try { sessionStorage.setItem(storageKey, JSON.stringify(accepted)); } catch { /* In-memory resume remains available. */ }
    return accepted;
  }

  async function run(operation: () => Promise<void>) {
    if (requestBusy.current) return;
    requestBusy.current = true;
    setError('');
    setBusy(true);
    try { await operation(); }
    catch (failure) {
      if (active.current) setError(failure instanceof Error ? failure.message : 'SERVICE_UNAVAILABLE');
    } finally {
      requestBusy.current = false;
      if (active.current) setBusy(false);
    }
  }

  function identity(input: string) {
    if (attempt.current?.input !== input) attempt.current = { input, id: admissionId(), proof: proof() };
    return { protocolVersion: 1, datasetVersion, requestProof: attempt.current.proof, name: myNameCode(), cat: myCat(), id: attempt.current.id };
  }
  // capacity counts people, the creator included; CPU seats come on top.
  const create = (orientation: Orientation | 'random' = 'upright', cpus: readonly RoomCpu[] = [], capacity: number = roomCapacity, pool?: string) => run(async () => {
    const { id, ...input } = identity('create:' + capacity + ':' + JSON.stringify(cpus) + ':' + (pool ?? ''));
    const grant = await post<Grant>('rooms', { ...input, createRequestId: id,
      settings: { capacity, orientation, ...(cpus.length ? { cpus } : {}), ...(pool ? { pool } : {}) } });
    if (!active.current) return;
    remember(grant);
    if (grant.code && grant.invitation) setHost({ code: grant.code, invitation: grant.invitation });
    if (grant.ticket) connect(grant.ticket);
  });
  /** Sits down with someone who is waiting for a match, or waits for the next one. */
  const match = (/** Sent only by those who chose to be on the banzuke. */ banzuke?: string) => run(async () => {
    const { id, ...input } = identity('match');
    let grant: Grant;
    const request = { ...input, matchRequestId: id };
    try {
      grant = await post<Grant>('match', { ...request, ...(banzuke && { banzuke }) }).catch((failure) => {
        // A service without the banzuke refuses the extra field; the match itself still works.
        if (banzuke && failure instanceof Error && failure.message === 'INVALID_REQUEST') return post<Grant>('match', request);
        throw failure;
      });
    }
    catch (failure) {
      // The seat this request once got is gone; the next press asks for a new one.
      if (failure instanceof Error && failure.message === 'REQUEST_CONFLICT') attempt.current = undefined;
      throw failure;
    }
    attempt.current = undefined;
    if (!active.current) return;
    remember(grant);
    if (grant.ticket) connect(grant.ticket);
  });
  const join = (input: string) => run(async () => {
    const code = input.trim();
    const locator = /^\d{6}$/.test(code) ? { code } : /^[0-9a-f]{64}$/.test(code) ? { invitation: code } : null;
    if (!locator) throw new Error('BAD_INVITE');
    const { id, ...credentials } = identity(code);
    const grant = await post<Grant | { status: 'PENDING_APPROVAL' }>('join', { ...credentials, ...locator, joinRequestId: id });
    if (!active.current) return;
    if ('status' in grant) { setError(grant.status); return; }
    remember(grant);
    if (grant.ticket) connect(grant.ticket);
  });
  const resume = () => run(async () => {
    if (!seat) return;
    const { roomId, resumeSecret } = seat;
    const grant = await post<{ ticket: string }>('resume', { roomId, resumeSecret });
    if (active.current) connect(grant.ticket);
  });
  const reviewRequests = () => run(async () => {
    if (!seat) return;
    const { roomId, resumeSecret } = seat;
    const result = await post<{ pending: Pending[] }>('pending', { roomId, resumeSecret });
    if (active.current) setPending(result.pending);
  });
  const approve = (pendingId: string) => run(async () => {
    if (!seat) return;
    const { roomId, resumeSecret } = seat;
    await post('approve', { roomId, resumeSecret, pendingId });
    if (active.current) setPending((items) => items.filter(({ id }) => id !== pendingId));
  });

  function leave() {
    active.current = false;
    stop();
    try { sessionStorage.removeItem(storageKey); } catch { /* No persistent copy. */ }
  }
  /** Forget a seat the room no longer holds, so the setup screen can make or join another room. */
  function restart() {
    stop();
    try { sessionStorage.removeItem(storageKey); } catch { /* No persistent copy. */ }
    attempt.current = undefined;
    version.current = -1;
    samples.current = [];
    setSeat(null); setHost(null); setPending([]); setSnapshot(null);
    setStatus('idle'); setError(''); setClock(null);
  }
  return { seat, host, pending, snapshot, status, clock, clockChecking, busy, error, send,
    create, match, join, resume, reviewRequests, approve, leave, restart, syncClock };
}
