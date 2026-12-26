import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeForGrading, shouldGrade } from '../../../packages/kanazukai/src/domain/normalization.ts';

test('§7.3: NFC, katakana, and surrounding half/full-width spaces are normalized', () => {
  assert.equal(normalizeForGrading('  か\u3099  '), 'が');
  assert.equal(normalizeForGrading('　チョウズ　'), 'ちょうず');
});

test('§7.3: inner spaces and a long-vowel mark are not silently corrected', () => {
  assert.equal(normalizeForGrading('ちょ うず'), 'ちょ うず');
  assert.notEqual(normalizeForGrading('ちょーず'), 'ちょうず');
});

test('§7.3: neither the button nor Enter grades while composing, and both do afterwards', () => {
  assert.equal(shouldGrade(true, 'button'), false);
  assert.equal(shouldGrade(true, 'enter'), false);
  assert.equal(shouldGrade(false, 'enter'), true);
  assert.equal(shouldGrade(false, 'button'), true);
});
