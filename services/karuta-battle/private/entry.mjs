import { accessAllowed } from '../m4b-ingress.mjs';
import { admissionName, battleAction, battleResponse, dispatchBattle } from '../gateway.mjs';
import { trialObjectStub } from '../trial-do-stub.mjs';
import { publicPlay } from '../hyakunin-deck.mjs';
import { BANZUKE_NAME } from '../banzuke-do.mjs';
import { withAccessKeys } from './access-keys.mjs';
import { aYearAgo, adminPage } from './admin-page.mjs';
import { appStats } from './app-stats.mjs';

export { AdmissionDO, BanzukeDO, RoomDO } from '../gateway.mjs';

// The private service: the full Hyakunin app and the battle API on one HTTPS origin, both behind
// Cloudflare Access (named players). Operator controls sit on a separate Access application whose
// AUD and subject are pinned here as well.
// These are the paths the existing operator Access application protects; arm reopens admission.
const operations = new Map([['/_trial/status', null], ['/_trial/stop', 'emergency'], ['/_trial/arm', 'open']]);
const assetPath = /^\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*)?$/;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, '0')).join('');

/** A short digest naming the network client: the IPv4 address, or the /64 network of an IPv6 address. */
export async function clientKey(address) {
  if (typeof address !== 'string' || !address || address.length > 64) return null;
  let network = address.toLowerCase();
  if (network.includes(':')) {
    const [head, tail = ''] = network.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const groups = network.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
    network = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':') + '::/64';
  }
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('karuta-client-v1:' + network))).slice(0, 32);
}

const text = (value) => typeof value === 'string' && value.length > 0 && value.trim() === value;
const httpsOrigin = (value) => /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(value);
/** Other HTTPS sites that serve the app (the public Pages site) and may call the battle API in public play. */
const clientOrigins = (env) => env.KARUTA_CLIENT_ORIGINS === undefined ? [] : String(env.KARUTA_CLIENT_ORIGINS).split(',');

export function privateConfigured(env) {
  return typeof env.ASSETS?.fetch === 'function' && env.HYAKUNIN_DECK === 'full' &&
    // A trial or loopback switch in this configuration means it was assembled by mistake.
    [env.M4_B_TRIAL_ID, env.M4_B_DIRECT_STOP, env.M4_B_TRIAL_PROFILE, env.LOCAL_HYAKUNIN_DECK, env.LOCAL_CLIENT_ORIGIN]
      .every((value) => value === undefined) &&
    [env.M4_B_ORIGIN, env.M4_B_ACCESS_ISSUER, env.M4_B_ACCESS_AUDIENCE, env.M4_B_OPERATOR_AUDIENCE, env.M4_B_OPERATOR_SUBJECT]
      .every(text) && env.M4_B_ACCESS_AUDIENCE !== env.M4_B_OPERATOR_AUDIENCE &&
    Array.isArray(env.M4_B_ACCESS_JWKS?.keys) && env.M4_B_ACCESS_JWKS.keys.length > 0 &&
    httpsOrigin(env.M4_B_ORIGIN) && clientOrigins(env).every(httpsOrigin);
}

/** The operator page shares the path of the status call, which the operator Access application already protects. */
async function operatorPage(env, admission) {
  const now = Date.now();
  const [status, battle, app] = await Promise.all([admission.operatorStatus(), trialObjectStub(env, 'BANZUKE', BANZUKE_NAME).operatorCounts(),
    appStats(env, aYearAgo(now), now).catch(() => 'failed')]);
  return new Response(adminPage({ status, battle, app, now }), { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  } });
}

async function operate(request, env, url) {
  const page = request.method === 'GET' && url.pathname === '/_trial/status';
  if (url.search || (!page && (request.method !== 'POST' || request.headers.get('Origin') !== url.origin))) {
    return battleResponse(404, { code: 'NOT_FOUND' });
  }
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!await accessAllowed(assertion, { ...await withAccessKeys(env, assertion), M4_B_ACCESS_AUDIENCE: env.M4_B_OPERATOR_AUDIENCE },
    env.M4_B_OPERATOR_SUBJECT)) {
    return battleResponse(403, { code: 'OPERATOR_REQUIRED' });
  }
  const admission = trialObjectStub(env, 'ADMISSION', admissionName(env));
  if (page) return operatorPage(env, admission).catch(() => battleResponse(503, { code: 'OPERATION_NOT_CONFIRMED' }));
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
    // Another site's page reaches only the battle API, and only while play is open to everyone.
    const allowed = origin === url.origin || (publicPlay(env) && clientOrigins(env).includes(origin));
    if (action && !allowed) return battleResponse(403, { code: 'INVALID_ORIGIN' });
    // In public play anyone may open the app and play; the operator paths above keep their own Access check.
    if (publicPlay(env)) {
      if (action) {
        const client = await clientKey(request.headers.get('CF-Connecting-IP'));
        if (!client) return battleResponse(400, { code: 'INVALID_REQUEST' }, origin);
        return dispatchBattle(request, env, action, origin, client);
      }
    } else {
      const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
      if (!await accessAllowed(assertion, await withAccessKeys(env, assertion))) {
        return battleResponse(401, { code: 'ACCESS_REQUIRED' }, action ? origin : undefined);
      }
      if (action) return dispatchBattle(request, env, action, origin);
    }
    // The query string never reaches the asset store; the app reads it from the page URL.
    const response = await env.ASSETS.fetch(new Request(url.origin + url.pathname, { method: request.method }));
    const headers = new Headers(response.headers);
    // Hashed build files may stay in this browser's cache; everything else is revalidated.
    // Card pictures and fonts change only with a new release and may stay a week.
    headers.set('Cache-Control', !response.ok ? 'no-store'
      : /^\/assets\/[A-Za-z0-9_.-]+$/.test(url.pathname) ? 'private, max-age=31536000, immutable'
        : /^\/(?:karuta|fonts)\/[A-Za-z0-9_.-]+$/.test(url.pathname) ? 'private, max-age=604800' : 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    return new Response(response.body, { status: response.status, headers });
  },
};
