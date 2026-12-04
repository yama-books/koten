import assert from 'node:assert/strict';
import test from 'node:test';
import { dealTimings } from '../../packages/hyakunin/src/ui/motion/motion-layout.ts';

test('stack entrance never exceeds existing dealing deadline', () => {
  for (let count = 1; count <= 100; count++) {
    for (const ms of [100, 150, 220, 420, 500, 1170, 5170]) {
      const result = dealTimings(count, ms);
      assert.equal(result.length, count);
      for (const [i, timing] of result.entries()) {
        assert.ok(timing.duration > 0);
        assert.ok(timing.delay >= 0);
        assert.ok(timing.delay + timing.duration <= Math.floor(ms) - 32);
        if (i) assert.ok(timing.delay >= result[i - 1].delay);
      }
    }
  }
});
test('invalid and expired dealing windows use the final layout', () => {
  for (const [count, ms] of [[0, 500], [1.5, 500], [5, NaN], [5, 0], [5, 99]]) {
    assert.deepEqual(dealTimings(count, ms), []);
  }
});
