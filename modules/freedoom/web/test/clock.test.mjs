// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { TIC_MS, TIC_RATE, createClock, engineTimeOf } from '../src/clock.js';

const run = (clock, from, to, frame) => {
  let n = 0;
  for (let t = from; t <= to; t += frame) n += clock.due(t).length;
  return n;
};

test('one second of 60 Hz frames is 35 tics, and so is one second of 144 Hz frames', () => {
  for (const frame of [1000 / 60, 1000 / 144, 1000 / 30]) {
    const c = createClock();
    c.restart(0);
    const n = run(c, frame, 10000, frame);
    assert.ok(Math.abs(n - 350) <= 2, `${frame}: ${n}`);
  }
});

test('the engine clock turns into exactly one more tic for each tic we ran', () => {
  for (let n = 1; n < 5000; n++) {
    const ms = engineTimeOf(n) - 1000;
    assert.equal(Math.floor((ms * TIC_RATE) / 1000), n);
  }
});

test('a hidden tab does not come back as a burst or as slow motion', () => {
  const c = createClock();
  c.restart(0);
  run(c, 16, 1000, 16);
  const before = c.tics;
  const gap = c.due(1000 + 5 * 60 * 1000);
  assert.ok(gap.length <= 4);
  assert.equal(c.tics - before, gap.length);
  const after = run(c, 1000 + 5 * 60 * 1000 + 16, 1000 + 5 * 60 * 1000 + 1016, 16);
  assert.ok(Math.abs(after - 35) <= 1, `after: ${after}`);
});

test('restart after a pause drops the time spent paused', () => {
  const c = createClock();
  c.restart(0);
  c.due(100);
  c.restart(60000);
  assert.equal(c.due(60000 + TIC_MS / 2).length, 0);
  assert.equal(c.due(60000 + TIC_MS + 1).length, 1);
});

test('a slow stretch runs a few extra tics and then gives up the rest', () => {
  const c = createClock({ maxBurst: 3 });
  c.restart(0);
  assert.equal(c.due(200).length, 3);
  assert.ok(c.due(216).length <= 1);
});
