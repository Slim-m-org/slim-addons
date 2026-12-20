// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { stickKeys, turnSteps } from '../src/input.js';
import { KEY } from '../src/keys.js';

test('a stick held up walks forward, and a corner walks and strafes', () => {
  assert.deepEqual([...stickKeys(0, -0.6)], [KEY.UP]);
  assert.deepEqual([...stickKeys(0.5, 0.5)].sort(), [KEY.DOWN, KEY.STRAFE_R].sort());
});

test('a stick near the middle holds nothing, and one pushed to the rim runs', () => {
  assert.equal(stickKeys(0.1, -0.1).size, 0);
  assert.ok(stickKeys(0, -1).has(KEY.RSHIFT));
  assert.ok(!stickKeys(0, -0.5).has(KEY.RSHIFT));
});

test('slow mouse movement is carried over instead of lost', () => {
  let carry = 0;
  let total = 0;
  for (let i = 0; i < 100; i++) {
    const s = turnSteps(carry, 1, 0.3);
    carry = s.carry;
    total += s.whole;
  }
  assert.equal(Math.round(total + carry), 30);
  assert.deepEqual(turnSteps(0, -4, 3), { whole: -12, carry: 0 });
});
