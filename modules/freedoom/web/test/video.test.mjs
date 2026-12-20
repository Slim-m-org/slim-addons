// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { fitBox, prescale } from '../src/video.js';

test('the picture box is 4:3 and fits inside any window', () => {
  for (const [w, h] of [[1920, 1080], [390, 844], [844, 390], [300, 300], [2560, 1440], [1, 1]]) {
    const b = fitBox(w, h);
    assert.ok(b.width <= w && b.height <= h + 1, `${w}x${h}`);
    assert.ok(Math.abs(b.width / b.height - 4 / 3) < 0.02 || b.width < 4);
  }
  assert.deepEqual(fitBox(1920, 1080), { width: 1440, height: 1080 });
  assert.deepEqual(fitBox(390, 844), { width: 390, height: 293 });
});

test('the picture is enlarged by whole numbers with a limit', () => {
  assert.deepEqual(prescale(320, 200), { x: 1, y: 1 });
  assert.deepEqual(prescale(1440, 1080), { x: 5, y: 6 });
  assert.deepEqual(prescale(8000, 8000), { x: 6, y: 6 });
});
