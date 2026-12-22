import { byteLength, PROTOCOL_VERSION } from './protocol.mjs';
import { encodeRoomState, restoreRoomState } from './room.mjs';

// Five matches of twenty cards take about 210: a tap and an acknowledgement for each card, and the ready calls.
export const LOCAL_RECEIPTS_PER_SEAT = 240;

function compactReply({ type, revision, serverNow, roundId, epoch, payload, matchId }, firstMatchId) {
  const fields = [type, revision, roundId, epoch, payload.code ?? payload.outcome];
  if (matchId !== firstMatchId) fields.push(matchId);
  return { serverNow, body: JSON.stringify(fields) };
}

function inflateReply(row, matchId, requestId) {
  const [type, revision, roundId, epoch, value, replyMatchId = matchId] = JSON.parse(row.body);
  const payload = {
    ERROR: { code: value }, TAP_RESULT: { outcome: value },
    PLAYER_STATE: { ready: true }, PHASE: { acknowledged: true },
  }[type];
  if (!payload) throw new TypeError('Unknown stored reply');
  return { v: PROTOCOL_VERSION, type, revision, serverNow: row.received_at, matchId: replyMatchId,
    ...(roundId === null ? {} : { roundId, epoch }), requestId, payload };
}

function splitDeck({ game, ...room }) {
  const { slots, order, ...progress } = game;
  // The deck stays immutable. A rematch stores its private order as compact slot indexes.
  const orderIndexes = room.lifecycle?.firstMatchId
    ? order.map((id) => slots.findIndex((slot) => slot.id === id)) : undefined;
  return {
    deck: { order, cards: slots.map(({ id, label, prompt }) => ({ id, label, prompt })) },
    progress: { ...room, game: { ...progress, orderIndexes, slots: slots.map(({ owner, missed }) => [owner, missed]) } },
  };
}

export class RoomStore {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS room_state (
      id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT,
      snapshot_writes INTEGER NOT NULL DEFAULT 0, snapshot_bytes INTEGER NOT NULL DEFAULT 0,
      deleted_rows INTEGER NOT NULL DEFAULT 0, deleted_receipts INTEGER NOT NULL DEFAULT 0
    )`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS room_deck (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS receipt (
      seat INTEGER NOT NULL, member INTEGER NOT NULL, request_id TEXT NOT NULL,
      command TEXT NOT NULL, body TEXT NOT NULL, received_at INTEGER NOT NULL,
      PRIMARY KEY (seat, member, request_id)
    ) WITHOUT ROWID`);
  }

  load() {
    const [row] = this.sql.exec('SELECT body FROM room_state WHERE id = 1').toArray();
    if (!row) return undefined;
    if (row.body === null) return null;
    const { order, cards } = JSON.parse(this.sql.exec('SELECT body FROM room_deck WHERE id = 1').one().body);
    const progress = JSON.parse(row.body);
    const { orderIndexes, ...game } = progress.game;
    const slots = cards.map((card, index) => {
      const [owner, missed] = game.slots[index];
      return { ...card, owner, missed };
    });
    const restoredOrder = orderIndexes === undefined ? order : orderIndexes.map((index) => cards[index].id);
    const state = restoreRoomState(JSON.stringify({ ...progress, game: { ...game, order: restoredOrder, slots } }));
    const { latest } = this.sql.exec('SELECT max(received_at) AS latest FROM receipt').one();
    return { ...state, observedAt: Math.max(state.observedAt, latest ?? 0) };
  }

  receipts(state) {
    return {
      find: (seat, requestId) => {
        const [row] = this.sql.exec('SELECT command, body, received_at FROM receipt WHERE seat = ? AND member = ? AND request_id = ?',
          seat, state.connections[seat - 1].member, requestId).toArray();
        return row && { command: row.command, reply: inflateReply(row, state.lifecycle?.firstMatchId ?? state.game.matchId, requestId) };
      },
      full: (seat) => this.sql.exec('SELECT count(*) AS count FROM receipt WHERE seat = ?', seat).one().count >= LOCAL_RECEIPTS_PER_SEAT,
    };
  }

  commit(previous, state, receipt, beforeCommit) {
    this.storage.transactionSync(() => {
      if (state.game.phase === 'CLOSED') {
        const receipts = this.sql.exec('DELETE FROM receipt WHERE seat >= 1').rowsWritten;
        const deck = this.sql.exec('DELETE FROM room_deck WHERE id = 1').rowsWritten;
        this.sql.exec('UPDATE room_state SET body = NULL, deleted_rows = ?, deleted_receipts = ? WHERE id = 1',
          receipts + deck + 1, receipts);
        beforeCommit?.();
        return;
      }
      if (!previous || previous.game !== state.game || previous.connections !== state.connections ||
          previous.lifecycle !== state.lifecycle) {
        const { progress, deck } = splitDeck(state);
        if (!previous) {
          this.sql.exec('INSERT INTO room_deck (id, body) VALUES (1, ?)', JSON.stringify(deck));
        }
        const body = encodeRoomState(progress);
        this.sql.exec(`INSERT INTO room_state (id, body, snapshot_writes, snapshot_bytes) VALUES (1, ?, 1, ?)
          ON CONFLICT(id) DO UPDATE SET body = excluded.body, snapshot_writes = snapshot_writes + 1,
            snapshot_bytes = snapshot_bytes + excluded.snapshot_bytes`, body, byteLength(body));
      }
      if (receipt) {
        const { seat, id, command, reply } = receipt;
        const { body, serverNow } = compactReply(reply, state.lifecycle?.firstMatchId ?? state.game.matchId);
        this.sql.exec(`INSERT INTO receipt (seat, member, request_id, command, body, received_at)
          VALUES (?, ?, ?, ?, ?, ?)`, seat, state.connections[seat - 1].member, id, command, body, serverNow);
      }
      beforeCommit?.();
    });
  }

  metrics() {
    const [stored] = this.sql.exec(`SELECT coalesce(length(cast(body AS blob)), 0) AS stateBytes,
      snapshot_writes AS snapshotRows, snapshot_bytes AS snapshotBytes,
      deleted_rows AS cleanupRows, deleted_receipts AS deletedReceipts FROM room_state WHERE id = 1`).toArray();
    const { stateBytes = 0, snapshotRows = 0, snapshotBytes = 0, cleanupRows = 0, deletedReceipts = 0 } = stored ?? {};
    const { deckBytes } = this.sql.exec('SELECT coalesce(sum(length(cast(body AS blob))), 0) AS deckBytes FROM room_deck').one();
    const { receipts, receiptBytes } = this.sql.exec(`SELECT count(*) AS receipts,
      coalesce(sum(length(cast(request_id AS blob)) + length(cast(command AS blob)) + length(cast(body AS blob))), 0) AS receiptBytes
      FROM receipt`).one();
    return { stateBytes, deckBytes, receipts, receiptBytes, allocatedBytes: this.sql.databaseSize,
      writes: { deckRows: Number(!!stored), snapshotRows, snapshotBytes, receiptRows: receipts + deletedReceipts, cleanupRows } };
  }
}
