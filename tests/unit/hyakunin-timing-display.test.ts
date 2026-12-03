import test from 'node:test';
import assert from 'node:assert/strict';
import { countdownDisplay, formatAcquisitionTime } from '../../packages/hyakunin/src/karuta/timing-display.ts';

test('countdown keeps the fractional meter moving even while the integer remains unchanged', () => {
  assert.deepEqual(countdownDisplay(11000,10000,1000), { seconds:10, fraction:1 });
  assert.deepEqual(countdownDisplay(11000,10000,1250), { seconds:10, fraction:.975 });
  assert.deepEqual(countdownDisplay(11000,10000,2000), { seconds:9, fraction:.9 });
  assert.deepEqual(countdownDisplay(11000,10000,12000), { seconds:0, fraction:0 });
});
test('extension changes both deadline and denominator; the progress never overflows', () => {
  assert.deepEqual(countdownDisplay(21000,20000,6000), { seconds:15, fraction:.75 });
  assert.equal(countdownDisplay(21000,10000,1000).fraction,1);
});
test('elapsed display truncates to hundredths without counting ahead', () => {
  for (const [ms,expected] of [[0,'00.00'],[9,'00.00'],[10,'00.01'],[999,'00.99'],[1000,'01.00'],[12349,'12.34'],[100000,'100.00']] as const)
    assert.equal(formatAcquisitionTime(ms),expected);
});
