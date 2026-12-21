import { consumeTrialStop } from './m4b-stop.mjs';
import { battleAction, battleResponse, dispatchBattle } from './gateway.mjs';

export { AdmissionDO, RoomDO } from './gateway.mjs';

function decode(part) {
  return Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), (byte) => byte.charCodeAt(0));
}

function readJson(part) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(part)));
}

export async function accessAllowed(assertion, { M4_B_ACCESS_ISSUER: issuer, M4_B_ACCESS_AUDIENCE: audience, M4_B_ACCESS_JWKS: jwks }, subject) {
  if (!issuer || !audience || !Array.isArray(jwks?.keys) || !assertion || assertion.length > 8192 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(assertion)) return false;
  try {
    const [headerPart, claimsPart, signature] = assertion.split('.');
    const { alg, kid } = readJson(headerPart);
    if (alg !== 'RS256' || typeof kid !== 'string' || !kid) return false;
    const jwk = jwks.keys.find((key) => key?.kid === kid);
    if (jwk?.kty !== 'RSA') return false;
    const { iss, aud, exp, nbf, sub } = readJson(claimsPart);
    if (subject !== undefined && sub !== subject) return false;
    const now = Math.floor(Date.now() / 1000);
    // Cloudflare Access puts the AUD of every app the user has a session for on this hostname into one
    // CF_Authorization JWT (observed 2026-12-19: game and operator apps). Accept a bounded list of
    // strings that includes the expected AUD; operator ingress still pins its own AUD and sub.
    const audiences = typeof aud === 'string' ? [aud] : aud;
    if (iss !== issuer || !Array.isArray(audiences) || audiences.length < 1 || audiences.length > 8 ||
        !audiences.every((value) => typeof value === 'string') || !audiences.includes(audience) ||
        !Number.isSafeInteger(exp) || exp <= now || (nbf !== undefined && (!Number.isSafeInteger(nbf) || nbf > now))) return false;
    // Only keys pinned by the operator are trusted. JWT headers cannot supply a key or URL.
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(signature),
      new TextEncoder().encode(headerPart + '.' + claimsPart));
  } catch {
    return false;
  }
}

export default {
  queue: consumeTrialStop,
  async fetch(request, env) {
    const url = new URL(request.url);
    const action = battleAction(url);
    const asset = env.ASSETS && ['GET', 'HEAD'].includes(request.method) && !url.search &&
      (url.pathname === '/' || /^\/assets\/[A-Za-z0-9_.-]+$/.test(url.pathname));
    if ((!action && !asset) || url.protocol !== 'https:' || url.origin !== env.M4_B_ORIGIN ||
        request.headers.get('Host') !== url.host) return battleResponse(404, { code: 'NOT_FOUND' });
    const origin = request.headers.get('Origin');
    if (action && origin !== url.origin) return battleResponse(403, { code: 'INVALID_ORIGIN' });
    if (!await accessAllowed(request.headers.get('Cf-Access-Jwt-Assertion'), env)) {
      return battleResponse(401, { code: 'ACCESS_REQUIRED' }, origin);
    }
    if (action) return dispatchBattle(request, env, action, origin);
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(response.body, { status: response.status, headers });
  },
};
