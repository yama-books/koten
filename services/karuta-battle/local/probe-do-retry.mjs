import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire('D:/dev/worktrees/koten-app007-multi/services/karuta-battle/package.json');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const mf = new Miniflare(convertV4MiniflareOptions({
  host: '127.0.0.1',
  workers: [{
  modules: true,
  compatibilityDate: '2026-12-01',
  durableObjects: { PROBE: { className: 'Probe', useSQLite: true } },
  script: `
    import { DurableObject } from 'cloudflare:workers';
    export class Probe extends DurableObject { value() { return 'ok'; } }
    export default {
      async fetch(_, { PROBE }) {
        const retry = maxRetries => ({ retry: { maxRetries } });
        const rejects = (operation) => {
          try { operation(); return false; } catch (error) { return error instanceof RangeError; }
        };
        const id = PROBE.idFromName('p');
        const defaultValue = await PROBE.getByName('p').value();
        const without = await PROBE.getByName('p', retry(0)).value();
        const once = await PROBE.get(id, retry(1)).value();
        return Response.json({
          defaultValue, without, once,
          byNameRejects: rejects(() => PROBE.getByName('p', retry(-1))),
          byIDRejects: rejects(() => PROBE.get(id, retry(11))),
        });
      }
    };
  `,
  }],
}));
try {
  const result = await (await mf.dispatchFetch('http://127.0.0.1/probe')).json();
  assert.deepEqual(result, { defaultValue: 'ok', without: 'ok', once: 'ok', byNameRejects: true, byIDRejects: true });
  console.log(JSON.stringify({
    miniflare: require('miniflare/package.json').version,
    workerd: require('workerd/package.json').version,
    wrangler: require('wrangler/package.json').version,
    compatibilityDate: '2026-12-01',
    ...result,
  }, null, 2));
} finally {
  await mf.dispose();
}
