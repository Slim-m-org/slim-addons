import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripSteer } from '../src/touchsteer.ts';

const at = (frac: number): number => stripSteer(100 + 200 * frac, 100, 200);

test('the middle of the wheel is straight and the ends are full lock', () => {
  assert.equal(at(0.5), 0);
  assert.equal(at(0.5 + 0.02), 0);
  assert.equal(at(0.05), -1);
  assert.equal(at(0.95), 1);
  assert.equal(at(-1), -1);
});

test('a finger part way along steers part way, the same on both sides', () => {
  const half = at(0.5 + 0.4 / 2);
  assert.ok(half > 0.3 && half < 0.7, String(half));
  assert.ok(Math.abs(half + at(0.5 - 0.4 / 2)) < 1e-9);
  assert.ok(at(0.6) < at(0.65) && at(0.65) < at(0.7));
});

test('a zero width strip does not steer', () => {
  assert.equal(stripSteer(10, 0, 0), 0);
});

import { hintKind, WheelFinger } from '../src/touchsteer.ts';

test('a second finger or a palm cannot take the wheel or let it go', () => {
  const w = new WheelFinger();
  assert.equal(w.take(1), true);
  assert.equal(w.take(2), false);
  assert.equal(w.owns(2), false);
  assert.equal(w.release(2), false, 'the second finger lifting changes nothing');
  assert.equal(w.held, true);
  assert.equal(w.release(1), true);
  assert.equal(w.held, false);
  assert.equal(w.take(2), true, 'free again once the first has gone');
});

test('a cancelled or lost finger frees the wheel, and drop clears a stuck one', () => {
  const w = new WheelFinger();
  w.take(7);
  w.drop();
  assert.equal(w.held, false);
  assert.equal(w.release(7), false);
});

test('only a coarse pointer gets the touch hint, a touch screen laptop keeps the keyboard one', () => {
  assert.equal(hintKind(true, true, false), 'touch');
  assert.equal(hintKind(true, false, false), 'keys');
  assert.equal(hintKind(false, true, false), 'keys');
  assert.equal(hintKind(true, true, true), 'pad');
});
