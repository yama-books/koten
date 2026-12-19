// Cloudflare Access rotates its signing keys. The deployed configuration pins the keys known at
// deploy time; a token signed by any other key makes this isolate re-read the team's public
// certificate list (at most once per REFRESH_MS), so a rotation does not lock players out.
export const REFRESH_MS = 5 * 60_000;
const FETCH_MS = 3_000;
const team = /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/;
let cache = { issuer: '', keys: [], fetchedAt: -Infinity };

export function resetAccessKeys() { cache = { issuer: '', keys: [], fetchedAt: -Infinity }; }

function tokenKid(assertion) {
  try {
    const header = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(
      assertion.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    return typeof header?.kid === 'string' ? header.kid : '';
  } catch { return ''; }
}

const rsa = (key) => key && typeof key === 'object' && key.kty === 'RSA' && typeof key.kid === 'string' &&
  typeof key.n === 'string' && typeof key.e === 'string';

/** The env to verify this assertion with: pinned keys, plus recently fetched ones when needed. */
export async function withAccessKeys(env, assertion, { fetcher = fetch, now = Date.now() } = {}) {
  const pinned = env.M4_B_ACCESS_JWKS?.keys ?? [];
  const kid = typeof assertion === 'string' && assertion.length <= 8192 ? tokenKid(assertion) : '';
  const issuer = env.M4_B_ACCESS_ISSUER;
  if (!kid || pinned.some((key) => key?.kid === kid) || !team.test(issuer ?? '')) return env;
  if (cache.issuer !== issuer || (!cache.keys.some((key) => key.kid === kid) && now - cache.fetchedAt >= REFRESH_MS)) {
    cache = { issuer, keys: cache.issuer === issuer ? cache.keys : [], fetchedAt: now };
    try {
      const response = await fetcher(issuer + '/cdn-cgi/access/certs', { signal: AbortSignal.timeout(FETCH_MS), redirect: 'error' });
      const body = response.ok ? await response.json() : null;
      const keys = Array.isArray(body?.keys) ? body.keys.filter(rsa).slice(0, 8) : [];
      if (keys.length) cache.keys = keys;
    } catch { /* Keep the last good keys; unknown keys stay rejected. */ }
  }
  return { ...env, M4_B_ACCESS_JWKS: { keys: [...pinned, ...cache.keys] } };
}
