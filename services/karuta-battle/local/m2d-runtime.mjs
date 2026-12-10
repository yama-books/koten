import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unstable_startWorker } from 'wrangler';

export async function startLocal(t, configPath) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'karuta-m2d-'));
  let worker;
  t.after(async () => {
    try {
      await worker?.dispose();
    } finally {
      const resolved = await realpath(root);
      assert.equal(dirname(resolved).toLowerCase(), parent.toLowerCase());
      await rm(resolved, { recursive: true, force: true, maxRetries: 5 });
    }
  });
  try {
    worker = await unstable_startWorker({
      config: fileURLToPath(configPath),
      dev: { remote: false, server: { hostname: '127.0.0.1', port: 0 }, persist: root, inspector: false, watch: false },
    });
    await worker.ready;
    const url = await worker.url;
    assert.equal(url.hostname, '127.0.0.1');
    return url.origin;
  } catch (error) {
    throw new Error('M2-D Wrangler startup failed', { cause: error });
  }
}

export const isSnapshot = (phase) => ({ type, payload }) => type === 'SNAPSHOT' && payload.phase === phase;

export function distribution(samples) {
  assert.ok(samples.length);
  const ordered = [...samples].sort((a, b) => a - b);
  const at = (p) => Number(ordered[Math.ceil(p * ordered.length) - 1].toFixed(2));
  return { n: samples.length, p50: at(0.5), p95: at(0.95), max: at(1) };
}

export function command(type, requestId, payload = {}, round) {
  const { matchId, roundId, epoch } = round ?? {};
  return { v: 1, type, requestId, payload, ...(round ? { matchId, roundId, epoch } : {}) };
}
