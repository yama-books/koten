// The app's own anonymous statistics, read from Firestore for the operator page. The key can only read
// (Cloud Datastore Viewer) and lives in the Worker secret KOTEN_STATS_KEY; without it this part stays empty.
const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const COLLECTIONS = ['stats_days_test', 'stats_days_official'];
const FIELDS = ['clientNumber', 'localDate', 'product', 'pageViews', 'attemptCount'];
const KEEP_MS = 600_000;
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));

async function accessToken(account, now, fetcher) {
  const pem = account.private_key.replace(/-----[A-Z ]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (byte) => byte.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const at = Math.floor(now / 1000);
  const body = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({ iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore', aud: TOKEN_URI, iat: at, exp: at + 600 });
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body));
  const response = await fetcher(TOKEN_URI, { method: 'POST', signal: AbortSignal.timeout(8000), body: new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: body + '.' + base64url(new Uint8Array(signature)) }) });
  if (!response.ok) throw new Error('TOKEN_' + response.status);
  return (await response.json()).access_token;
}

/** Adds up the daily documents of one product: devices, page views and answers a day, and the devices of the whole period. */
export function sumDays(documents, product) {
  const days = new Map();
  const devices = new Set();
  for (const fields of documents) {
    if (fields?.product?.stringValue !== product) continue;
    const date = fields.localDate?.stringValue;
    const device = fields.clientNumber?.stringValue;
    if (!date || !device) continue;
    const day = days.get(date) ?? { devices: new Set(), views: 0, answers: 0 };
    day.devices.add(device);
    day.views += Number(fields.pageViews?.integerValue ?? 0);
    day.answers += Number(fields.attemptCount?.integerValue ?? 0);
    days.set(date, day);
    devices.add(device);
  }
  return { devices: devices.size, days: Object.fromEntries([...days].map(([date, day]) => [date, { ...day, devices: day.devices.size }])) };
}

let kept;
/** null without a key; throws when Firestore cannot be read, so an outage never looks like an empty day. */
export async function appStats(env, since, now = Date.now(), fetcher = fetch) {
  if (!env.KOTEN_STATS_KEY) return null;
  if (kept?.since === since && now - kept.at < KEEP_MS) return kept.stats;
  const account = JSON.parse(env.KOTEN_STATS_KEY);
  if (!/^[a-z0-9-]+$/.test(account.project_id)) throw new Error('KEY');
  const token = await accessToken(account, now, fetcher);
  const documents = (await Promise.all(COLLECTIONS.map(async (collectionId) => {
    const response = await fetcher(`https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/documents:runQuery`, {
      method: 'POST', signal: AbortSignal.timeout(8000), headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], select: { fields: FIELDS.map((fieldPath) => ({ fieldPath })) },
        where: { fieldFilter: { field: { fieldPath: 'localDate' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: since } } } } }) });
    if (!response.ok) throw new Error('READ_' + response.status);
    return (await response.json()).map(({ document }) => document?.fields);
  }))).flat();
  kept = { since, at: now, stats: sumDays(documents, 'hyakunin') };
  return kept.stats;
}
