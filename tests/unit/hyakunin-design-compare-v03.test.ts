import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDesignCompareV03 } from '../../packages/hyakunin/src/ui/design-compare-v03.ts';

test('design candidates: defaults, URL choice, remembered choice and reset', () => {
  assert.deepEqual(parseDesignCompareV03('', null), { resume: 'current', route: 'legacy', dialog: 'scale', timer: 'both', confirm: 'close' });
  assert.deepEqual(parseDesignCompareV03('?resume=line&route=20&dialog=fade&timer=bar', null), { resume: 'line', route: '20%', dialog: 'fade', timer: 'bar', confirm: 'close' });
  assert.deepEqual(parseDesignCompareV03('?route=30', { resume: 'outline', route: '10%', dialog: 'fade' }), { resume: 'outline', route: '30%', dialog: 'fade', timer: 'both', confirm: 'close' });
  assert.deepEqual(parseDesignCompareV03('?resume=bogus&route=99', { resume: 'x' }), { resume: 'current', route: 'legacy', dialog: 'scale', timer: 'both', confirm: 'close' });
  assert.deepEqual(parseDesignCompareV03('?design=reset', { resume: 'line' }), { resume: 'current', route: 'legacy', dialog: 'scale', timer: 'both', confirm: 'close' });
  assert.equal(parseDesignCompareV03('?confirm=instant', null).confirm, 'instant');
});
