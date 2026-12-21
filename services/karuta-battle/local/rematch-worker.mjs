import gateway, { AdmissionDO as Admission, RoomDO as Room } from '../gateway.mjs';
import { DATASET, randomId } from '../admission-policy.mjs';
import { createRoomState } from '../room.mjs';

const cards = Array.from({ length: 20 }, (_, i) => ({
  id: String(i + 1), label: 'card-' + (i + 1), prompt: 'fiction-' + (i + 1),
}));

export class RoomDO extends Room {
  now() { return this.fixedNow ??= this.room?.observedAt ?? Date.now(); }
  alarmTime(due) { return due + 900_000; }

  initialRoom({ roomId, createdAt, capacity }) {
    return createRoomState({ roomId, datasetVersion: DATASET, createdAt, capacity, cards,
      order: cards.map(({ id }) => id), matchId: randomId(), requireRoundAck: true });
  }

  advanceForTest(target) {
    return this.enqueue(async () => {
      if (!this.room || target <= this.now() || target > this.room.expiresAt) throw new RangeError('Invalid test deadline');
      this.fixedNow = target;
      await this.step(target);
    });
  }

  async metricsForTest() {
    const restored = this.store.load();
    return { ...this.store.metrics(), matchId: restored?.game.matchId,
      order: restored?.game.phase === 'RESULTS' ? restored.game.order : null,
      perSeat: this.store.sql.exec('SELECT seat, count(*) AS count FROM receipt GROUP BY seat ORDER BY seat').toArray(),
      alarm: await this.ctx.storage.getAlarm() };
  }
}

export class AdmissionDO extends Admission {
  leaseForTest(id) {
    return {
      lease: this.sql.exec('SELECT id, capacity, created_at, expires_at FROM lease WHERE id = ?', id).toArray()[0] ?? null,
      daily: this.sql.exec('SELECT day, rooms FROM daily ORDER BY day').toArray(),
    };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const test = /^\/test\/rooms\/([0-9a-f]{32})\/(advance|metrics)$/.exec(url.pathname);
    if (!test || url.hostname !== '127.0.0.1') return gateway.fetch(request, env);
    const [, id, action] = test;
    const room = env.ROOM.getByName(id);
    if (action === 'advance' && request.method === 'POST') {
      await room.advanceForTest(await request.json());
      return new Response(null, { status: 204 });
    }
    if (action === 'metrics' && request.method === 'GET') {
      const metrics = await room.metricsForTest();
      const admission = await env.ADMISSION.getByName('admission-v1').leaseForTest(id);
      return Response.json({ ...metrics, ...admission });
    }
    return new Response(null, { status: 404 });
  },
};
