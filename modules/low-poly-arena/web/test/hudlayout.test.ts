import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearZones, declutter } from '../src/survival/hudlayout.ts';

test('a label that would cover another label, the crosshair or the prompt is left out', () => {
  const zones = clearZones(1280, 720);
  const shown = declutter([{ x: 200, y: 200 }, { x: 230, y: 210 }, { x: 640, y: 380 }, { x: 640, y: 470 }, { x: 900, y: 200 }], zones);
  assert.deepEqual(shown, [true, false, false, false, true]);
});

test('labels far apart all stay and a missing one stays out', () => {
  assert.deepEqual(declutter([{ x: 100, y: 100 }, null, { x: 400, y: 100 }], clearZones(1280, 720)), [true, false, true]);
});
