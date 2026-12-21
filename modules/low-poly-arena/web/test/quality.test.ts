import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY, TRACED_LEVEL } from '../src/render/scene3d.ts';

test('ray traced light is the top level, labelled plainly, and the one below it is Ultra', () => {
  assert.equal(QUALITY[TRACED_LEVEL].label, 'Ray traced');
  assert.equal(QUALITY[TRACED_LEVEL].traced, true);
  assert.equal(QUALITY[TRACED_LEVEL - 1].label, 'Ultra');
  assert.ok(QUALITY.slice(0, TRACED_LEVEL).every((q) => !q.traced));
});

test('water gets cheaper at every step down', () => {
  const d = QUALITY.map((q) => q.water.detail);
  assert.deepEqual(d, [...d].sort());
  assert.equal(QUALITY[0].water.steps, 0);
});

test('the shader detail is left out at Low only', () => {
  assert.equal(QUALITY[0].detail, false);
  assert.ok(QUALITY.slice(1).every((q) => q.detail));
  assert.deepEqual(QUALITY.map((q) => q.camo), [0, 1, 2, 2, 2], 'a camo is per pixel from Medium, with its grain from High');
});
