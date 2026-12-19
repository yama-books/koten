import { accessAllowed } from '../m4b-ingress.mjs';
import { admissionName, battleAction, battleResponse, dispatchBattle } from '../gateway.mjs';
import { trialObjectStub } from '../trial-do-stub.mjs';
import { withAccessKeys } from './access-keys.mjs';

export { AdmissionDO, RoomDO } from '../gateway.mjs';

// The private service: the full Hyakunin app and the battle API on one HTTPS origin, both behind
// Cloudflare Access (named players). Operator controls sit on a separate Access application whose
// AUD and subject are pinned here as well.
// These are the paths the existing operator Access application protects; arm reopens admission.
const operations = new Map([['/_trial/status', null], ['/_trial/stop', 'emergency'], ['/_trial/arm', 'open']]);
const assetPath = /^\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*)?$/;
const text = (value) => typeof value === 'string' && value.length > 0 && value.trim() === value;

export function privateConfigured(env) {
  return typeof env.ASSETS?.fetch === 'function' && env.HYAKUNIN_DECK === 'full' &&
    // A trial or loopback switch in this configuration means it was assembled by mistake.
    [env.M4_B_TRIAL_ID, env.M4_B_DIRECT_STOP, env.M4_B_TRIAL_PROFILE, env.LOCAL_HYAKUNIN_DECK, env.LOCAL_CLIENT_ORIGIN]
      .every((value) => value === undefined) &&
    [env.M4_B_ORIGIN, env.M4_B_ACCESS_ISSUER, env.M4_B_ACCESS_AUDIENCE, env.M4_B_OPERATOR_AUDIENCE, env.M4_B_OPERATOR_SUBJECT]
      .every(text) && env.M4_B_ACCESS_AUDIENCE !== env.M4_B_OPERATOR_AUDIENCE &&
    Array.isArray(env.M4_B_ACCESS_JWKS?.keys) && env.M4_B_ACCESS_JWKS.keys.length > 0 &&
    /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(env.M4_B_ORIGIN);
}

async function operate(request, env, url) {
  if (request.method !== 'POST' || url.search || request.headers.get('Origin') !== url.origin) {
    return battleResponse(404, { code: 'NOT_FOUND' });
  }
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!await accessAllowed(assertion, { ...await withAccessKeys(env, assertion), M4_B_ACCESS_AUDIENCE: env.M4_B_OPERATOR_AUDIENCE },
    env.M4_B_OPERATOR_SUBJECT)) {
    return battleResponse(403, { code: 'OPERATOR_REQUIRED' });
  }
  const admission = trialObjectStub(env, 'ADMISSION', admissionName(env));
  const mode = operations.get(url.pathname);
  try {
    if (mode) await admission.setMode(mode);
  } catch {
    // Reopening is refused while an emergency stop still has rooms to close.
    return battleResponse(409, { code: 'MODE_NOT_CHANGED', ...await admission.operatorStatus().catch(() => ({})) });
  }
  try {
    return battleResponse(mode ? 202 : 200, await admission.operatorStatus());
  } catch {
    return battleResponse(503, { code: 'OPERATION_NOT_CONFIRMED' });
  }
}

export default {
  async fetch(request, env) {
    if (!privateConfigured(env)) return battleResponse(503, { code: 'SERVICE_UNAVAILABLE' });
    const url = new URL(request.url);
    if (url.protocol !== 'https:' || url.origin !== env.M4_B_ORIGIN || request.headers.get('Host') !== url.host) {
      return battleResponse(404, { code: 'NOT_FOUND' });
    }
    if (operations.has(url.pathname)) return operate(request, env, url);
    const action = battleAction(url);
    const asset = !action && ['GET', 'HEAD'].includes(request.method) && assetPath.test(url.pathname) &&
      !url.pathname.split('/').some((part) => part === '.' || part === '..');
    if (!action && !asset) return battleResponse(404, { code: 'NOT_FOUND' });
    const origin = request.headers.get('Origin');
    if (action && origin !== url.origin) return battleResponse(403, { code: 'INVALID_ORIGIN' });
    const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!await accessAllowed(assertion, await withAccessKeys(env, assertion))) {
      return battleResponse(401, { code: 'ACCESS_REQUIRED' }, action ? origin : undefined);
    }
    if (action) return dispatchBattle(request, env, action, origin);
    // The query string never reaches the asset store; the app reads it from the page URL.
    const response = await env.ASSETS.fetch(new Request(url.origin + url.pathname, { method: request.method }));
    const headers = new Headers(response.headers);
    // Hashed build files may stay in this browser's cache; everything else is revalidated.
    headers.set('Cache-Control', /^\/assets\/[A-Za-z0-9_.-]+$/.test(url.pathname) && response.ok
      ? 'private, max-age=31536000, immutable' : 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    return new Response(response.body, { status: response.status, headers });
  },
};
