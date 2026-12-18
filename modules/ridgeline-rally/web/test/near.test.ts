import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearCamera } from '../src/util.ts';

test('a kart right behind the camera is hidden, the chased kart is not', () => {
  const cam = { x: 0, y: 3, z: 0 };
  assert.equal(nearCamera({ x: 0, y: 0, z: -1 }, cam), true);
  assert.equal(nearCamera({ x: 0, y: 0, z: 7.6 }, cam), false);
});
