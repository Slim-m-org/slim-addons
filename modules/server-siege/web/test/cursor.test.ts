import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARROW_KEYS, CONFIRM_KEYS, stepCursor } from '../src/cursor.ts';
import { COLS, ROWS } from '../src/consts.ts';

test('the first arrow press shows the cursor in the middle without moving it', () => {
  assert.deepEqual(stepCursor(null, 'left', false), [7, 4]);
});

test('arrows move one cell and stop at the edge of the map', () => {
  assert.deepEqual(stepCursor([3, 3], 'right', false), [4, 3]);
  assert.deepEqual(stepCursor([3, 3], 'up', false), [3, 2]);
  assert.deepEqual(stepCursor([0, 0], 'left', false), [0, 0]);
  assert.deepEqual(stepCursor([0, 0], 'up', false), [0, 0]);
  assert.deepEqual(stepCursor([COLS - 1, ROWS - 1], 'right', false), [COLS - 1, ROWS - 1]);
  assert.deepEqual(stepCursor([COLS - 1, ROWS - 1], 'down', false), [COLS - 1, ROWS - 1]);
});

test('on a turned map the arrows follow the screen', () => {
  assert.deepEqual(stepCursor([5, 4], 'right', true), [5, 3]);
  assert.deepEqual(stepCursor([5, 4], 'left', true), [5, 5]);
  assert.deepEqual(stepCursor([5, 4], 'down', true), [6, 4]);
  assert.deepEqual(stepCursor([5, 4], 'up', true), [4, 4]);
});

test('the cursor keys leave the shop, upgrade, ready, speed and cancel keys alone', () => {
  const taken = ['Escape', 'KeyF', 'KeyQ', 'KeyW', 'KeyT', ...Array.from({ length: 8 }, (_, i) => `Digit${i + 1}`)];
  for (const k of [...Object.keys(ARROW_KEYS), ...CONFIRM_KEYS.filter((c) => c !== 'Space')]) assert.ok(!taken.includes(k), k);
});
