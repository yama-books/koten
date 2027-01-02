import { trialObjectStub } from './trial-do-stub.mjs';
import { ROOM_ORIENTATIONS } from './layout.mjs';
import { playerName, validCat } from './player-names.mjs';
import { validBots } from '../../tools/karuta-battle/room.mjs';
import { AdmissionDO } from './admission-do.mjs';
import { RoomDO } from './room-do.mjs';
import { BANZUKE_NAME, BanzukeDO, VISIT_APPS, VISIT_EVENTS } from './banzuke-do.mjs';
import { validTitles } from './banzuke.mjs';
import { capability, longCapability, DATASET } from './admission-policy.mjs';
import { MAX_INPUT_BYTES, PROTOCOL_VERSION } from './protocol.mjs';

import { LOCAL_HYAKUNIN_VERSION } from './hyakunin-local.mjs';
import { admissionName, decodePool, HYAKUNIN_VERSION } from './hyakunin-deck.mjs';
export { admissionName };

export { AdmissionDO, BanzukeDO, RoomDO };

const actions = new Map([
  ['/v1/rooms', 'create'], ['/v1/join', 'join'], ['/v1/resume', 'resume'],
  ['/v1/pending', 'pending'], ['/v1/approve', 'approve'], ['/v1/ws', 'upgrade'],
  ['/v1/match', 'match'], ['/v1/banzuke', 'banzuke'], ['/v1/banzuke/leave', 'banzuke-leave'], ['/v1/banzuke/cpu', 'banzuke-cpu'], ['/v1/visit', 'visit'],
]);
// The host may choose how the cards lie and add one or two CPUs; older clients send the capacity alone.
// The capacity counts people; CPU seats come on top, up to four seats in all.
// A pool narrows the poems a room draws from.
const validSettings = (settings) => {
  if (strict(settings, ['capacity'])) return [2, 3, 4].includes(settings.capacity);
  const extra = ['cpus', 'pool'].filter((key) => Object.hasOwn(settings ?? {}, key));
  return strict(settings, ['capacity', 'orientation', ...extra]) && [2, 3, 4].includes(settings.capacity) &&
    ROOM_ORIENTATIONS.includes(settings.orientation) &&
    (!extra.includes('cpus') || (validBots(settings.cpus) && settings.cpus.length > 0 && settings.capacity + settings.cpus.length <= 4)) &&
    (!extra.includes('pool') || decodePool(settings.pool) !== null);
};
const strict = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every((key) => Object.hasOwn(value, key));

function validate(action, body, datasetVersion) {
  if (['create', 'join', 'match'].includes(action)) {
    const common = ['protocolVersion', 'datasetVersion', 'requestProof'];
    // Older clients send no name.
    if (Object.hasOwn(body ?? {}, 'name')) {
      if (!playerName(body.name)) return 'INVALID_REQUEST';
      common.push('name');
    }
    // The same goes for the number of the player's cat.
    if (Object.hasOwn(body ?? {}, 'cat')) {
      if (!validCat(body.cat)) return 'INVALID_REQUEST';
      common.push('cat');
    }
    // Someone who is on the banzuke sends their token with a random match, and only there.
    if (action === 'match' && Object.hasOwn(body ?? {}, 'banzuke')) {
      if (!longCapability(body.banzuke)) return 'INVALID_REQUEST';
      common.push('banzuke');
    }
    if (action === 'create') {
      if (!strict(body, [...common, 'createRequestId', 'settings']) || !capability(body.createRequestId) ||
          !validSettings(body.settings)) return 'INVALID_REQUEST';
    } else if (action === 'match') {
      if (!strict(body, [...common, 'matchRequestId']) || !capability(body.matchRequestId)) return 'INVALID_REQUEST';
    } else {
      const lookup = Object.hasOwn(body ?? {}, 'code') ? 'code' : 'invitation';
      if (!strict(body, [...common, 'joinRequestId', lookup]) || !capability(body.joinRequestId) ||
          (lookup === 'code' ? typeof body.code !== 'string' || !/^\d{6}$/.test(body.code) :
            !longCapability(body.invitation))) return 'INVALID_REQUEST';
    }
    if (!longCapability(body.requestProof)) return 'INVALID_REQUEST';
    if (body.protocolVersion !== PROTOCOL_VERSION || body.datasetVersion !== datasetVersion) return 'VERSION_MISMATCH';
    return null;
  }
  // Counts for the operator page from a sister app: no token, name or number comes with them.
  if (action === 'visit') {
    return typeof body?.app === 'string' && Object.hasOwn(VISIT_APPS, body.app) && (
      (strict(body, ['app', 'event', 'first']) && body.event === 'open' && typeof body.first === 'boolean') ||
      (strict(body, ['app', 'event', 'count']) && body.event === 'answer' && Number.isInteger(body.count) && body.count >= 1 && body.count <= 5) ||
      (strict(body, ['app', 'event']) && typeof body.event === 'string' && Object.hasOwn(VISIT_EVENTS, body.app) && Object.hasOwn(VISIT_EVENTS[body.app], body.event))
    ) ? null : 'INVALID_REQUEST';
  }
  if (action === 'banzuke' && strict(body, [])) return null;
  // A device on the banzuke may send its learning titles with a look at it.
  if (action === 'banzuke' && Object.hasOwn(body ?? {}, 'titles')) {
    return strict(body, ['token', 'titles']) && longCapability(body.token) && validTitles(body.titles) ? null : 'INVALID_REQUEST';
  }
  if (action === 'banzuke-cpu') {
    const level = Object.hasOwn(body ?? {}, 'level') ? ['level'] : [];
    return strict(body, ['token', 'matchId', 'name', 'cat', 'result', ...level]) &&
      (!level.length || (Number.isInteger(body.level) && body.level >= 1 && body.level <= 10)) && longCapability(body.token) && capability(body.matchId) &&
      playerName(body.name) && validCat(body.cat) && ['W', 'L', 'D'].includes(body.result) ? null : 'INVALID_REQUEST';
  }
  if (action.startsWith('banzuke')) return strict(body, ['token']) && longCapability(body.token) ? null : 'INVALID_REQUEST';
  const fields = ['roomId', 'resumeSecret'];
  if (action === 'approve') fields.push('pendingId');
  if (!strict(body, fields) || !capability(body.roomId) || !longCapability(body.resumeSecret) ||
      (action === 'approve' && !capability(body.pendingId))) return 'INVALID_REQUEST';
  return null;
}

async function smallJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') ?? '') || !request.body) {
    return { error: 'INVALID_REQUEST' };
  }
  if (Number(request.headers.get('Content-Length')) > MAX_INPUT_BYTES) return { error: 'MESSAGE_TOO_LARGE' };
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_INPUT_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        void reader.cancel().catch(() => {});
        return { error: 'MESSAGE_TOO_LARGE' };
      }
      bytes.set(value, length);
      length += value.length;
    }
    return { body: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))) };
  } catch {
    return { error: 'INVALID_REQUEST' };
  } finally {
    reader.releaseLock();
  }
}

export function battleResponse(status, body, origin, extra) {
  return Response.json(body, { status, headers: {
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Vary: 'Origin',
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}), ...extra,
  } });
}

export function datasetFor(env) {
  return env.HYAKUNIN_DECK === 'full' ? HYAKUNIN_VERSION : env.LOCAL_HYAKUNIN_DECK === '1' ? LOCAL_HYAKUNIN_VERSION : DATASET;
}

export function battleAction(url) {
  return url.search ? undefined : actions.get(url.pathname);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const action = battleAction(url);
    if (url.hostname !== '127.0.0.1' || !action) {
      return battleResponse(404, { code: 'NOT_FOUND' });
    }
    const origin = request.headers.get('Origin');
    if (!origin || ![url.origin, env.LOCAL_CLIENT_ORIGIN].includes(origin)) {
      return battleResponse(403, { code: 'INVALID_ORIGIN' });
    }
    return dispatchBattle(request, env, action, origin);
  },
};

export async function dispatchBattle(request, env, action, origin, client) {
  if (request.method === 'OPTIONS' && action !== 'upgrade') {
    return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin', 'Cache-Control': 'no-store',
    } });
  }
  try {
    const admission = trialObjectStub(env, 'ADMISSION', admissionName(env));
    if (action === 'upgrade') {
      const match = /^karuta-v1,\s*ticket\.([0-9a-f]{64})$/.exec(request.headers.get('Sec-WebSocket-Protocol') ?? '');
      if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || !match) {
        return battleResponse(400, { code: 'INVALID_REQUEST' }, origin);
      }
      // Rebuild the internal request. No caller-supplied path, headers, or query reach a RoomDO.
      const result = await admission.fetch(new Request('http://admission.internal/upgrade', {
        headers: { Upgrade: 'websocket', 'X-Ticket': match[1], 'X-Origin': origin },
      }));
      if (result.status === 101) return result;
      return battleResponse(result.status, await result.json(), origin);
    }
    if (request.method !== 'POST') return battleResponse(405, { code: 'INVALID_REQUEST' }, origin);
    const parsed = await smallJson(request);
    const code = parsed.error ?? validate(action, parsed.body, datasetFor(env));
    if (code) return battleResponse(code === 'MESSAGE_TOO_LARGE' ? 413 : 400, { code }, origin);
    if (action.startsWith('banzuke') || action === 'visit') {
      if (!env.BANZUKE) return battleResponse(404, { code: 'NOT_FOUND' }, origin);
      const banzuke = trialObjectStub(env, 'BANZUKE', BANZUKE_NAME);
      const { status, body } = await (action === 'visit' ? banzuke.visit(parsed.body, client) : action === 'banzuke' ? banzuke.view(parsed.body.token, client, parsed.body.titles) :
        action === 'banzuke-cpu' ? banzuke.recordCpu(parsed.body, client) : banzuke.withdraw(parsed.body.token, client));
      return battleResponse(status, body, origin);
    }
    const { status, body } = await admission.dispatch(action, parsed.body, origin, client);
    return battleResponse(status, body, origin);
  } catch {
    return battleResponse(503, { code: 'SERVICE_UNAVAILABLE' }, origin);
  }
}
