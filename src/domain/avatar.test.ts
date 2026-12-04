import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_PRESETS,
  getDrawnAvatarSpec,
  isImageBanner,
  validateBannerValue,
  validateProfileName,
} from './avatar';

test('getDrawnAvatarSpec produces deterministic doodle traits per seed', () => {
  const a = getDrawnAvatarSpec('Operator-A1B2');
  const b = getDrawnAvatarSpec('Operator-A1B2');
  assert.deepEqual(a, b);
  assert.ok(a.bg.startsWith('#'));
  assert.ok(a.stroke.startsWith('#'));
});

test('validateProfileName enforces 2..32 character length bounds', () => {
  assert.equal(validateProfileName(' ').ok, false);
  assert.equal(validateProfileName('A').ok, false);
  assert.equal(validateProfileName('X'.repeat(33)).ok, false);
  assert.deepEqual(validateProfileName('  Nova  '), { ok: true, value: 'Nova' });
});

test('validateBannerValue permits safe gradients, hex colors, and bounded image data URLs while rejecting unsafe inputs', () => {
  assert.ok(BANNER_PRESETS.length >= 4);
  assert.equal(validateBannerValue(BANNER_PRESETS[0].value), BANNER_PRESETS[0].value);
  assert.equal(validateBannerValue('#4F6DF5'), '#4F6DF5');
  assert.equal(validateBannerValue('data:image/webp;base64,AAAA'), 'data:image/webp;base64,AAAA');
  assert.equal(isImageBanner('data:image/webp;base64,AAAA'), true);
  assert.equal(isImageBanner('#4F6DF5'), false);
  assert.equal(validateBannerValue('javascript:alert(1)'), undefined);
  assert.equal(validateBannerValue('linear-gradient(red, blue); background: url(evil)'), undefined);
});

