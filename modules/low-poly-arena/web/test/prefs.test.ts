import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings } from '../src/prefs.ts';

test('what comes back is checked field by field', () => {
  assert.deepEqual(cleanSettings({ sens: 99, zoomSens: -1, fov: '90', volume: null, quality: 2.5, extra: 1 }), { sens: 8, zoomSens: 0.2 });
  for (const junk of [null, 5, 'x', [], { quality: 9 }, { sens: NaN }]) assert.deepEqual(cleanSettings(junk), {});
});

test('the ray traced quality level is kept, one past it is not', () => {
  assert.deepEqual(cleanSettings({ quality: 4 }), { quality: 4 });
  assert.deepEqual(cleanSettings({ quality: 5 }), {});
});

test('the adaptive resolution setting is kept, and an older save without it still loads', () => {
  assert.deepEqual(cleanSettings({ sens: 2, adaptive: false }), { sens: 2, adaptive: false });
  assert.deepEqual(cleanSettings({ sens: 2 }), { sens: 2 });
  assert.deepEqual(cleanSettings({ adaptive: 'no' }), {});
});

test('the damage numbers setting is kept, and an older save without it still loads', () => {
  assert.deepEqual(cleanSettings({ sens: 2, damageNumbers: true }), { sens: 2, damageNumbers: true });
  assert.deepEqual(cleanSettings({ sens: 2 }), { sens: 2 });
  assert.deepEqual(cleanSettings({ damageNumbers: 1 }), {});
});
