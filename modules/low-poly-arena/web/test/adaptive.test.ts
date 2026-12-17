import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Adaptive, Perf, SCALE_STEPS } from '../src/perf.ts';

// Runs frames of `dt` milliseconds for `seconds`, and returns every change the scale made with when.
function run(a: Adaptive, from: number, seconds: number, dt: number, cpu: number, gpu: number | null, stopAtFirst = false): { at: number; dir: number }[] {
  const out: { at: number; dir: number }[] = [];
  let t = from;
  for (; t < from + seconds * 1000; t += dt) {
    a.push(dt, cpu, gpu);
    const d = a.update(t);
    if (d !== 0) out.push({ at: t, dir: d });
    if (d !== 0 && stopAtFirst) break;
  }
  return out;
}

test('slow frames lower the scale one step at a time, with a pause after each', () => {
  const a = new Adaptive();
  a.reset(0);
  const moves = run(a, 0, 20, 30, 5, 25);
  assert.ok(moves.length >= 2 && moves.every((m) => m.dir === 1));
  assert.ok(moves[1].at - moves[0].at >= 3000, 'a step is followed by a pause');
  assert.equal(a.step, moves.length);
});

test('one long frame is not a reason to lower anything', () => {
  const a = new Adaptive();
  a.reset(0);
  const moves = run(a, 0, 5, 16, 4, 6);
  a.push(900, 4, 6);
  assert.deepEqual(moves.concat(run(a, 5000, 5, 16, 4, 6)), []);
  assert.equal(a.step, 0);
});

test('a frame that waits on the page, not the card, is left alone and says so', () => {
  const a = new Adaptive();
  a.reset(0);
  assert.deepEqual(run(a, 0, 15, 30, 28, 4), []);
  assert.equal(a.exhausted, true);
});

test('at the smallest size the quality level is next', () => {
  const a = new Adaptive();
  a.reset(0);
  run(a, 0, 60, 40, 5, 35);
  assert.equal(a.step, SCALE_STEPS.length - 1);
  assert.equal(a.exhausted, true);
});

// Slow frames until the scale has dropped once, then the time that happened.
function dropOnce(a: Adaptive): number {
  const first = run(a, 0, 20, 30, 5, 25, true)[0];
  assert.ok(first, 'it dropped');
  return first.at;
}

test('the scale comes back only after a hold, and only where it is predicted to fit', () => {
  const a = new Adaptive();
  a.reset(0);
  const downAt = dropOnce(a);
  const stepNow = a.step;
  assert.equal(stepNow, 1);
  assert.deepEqual(run(a, downAt + 100, 10, 16.7, 3, 3), [], 'not while the pause is on');
  const up = run(a, downAt + 10100, 20, 16.7, 3, 3);
  assert.equal(up.length, 1, 'then the step back');
  assert.ok(up[0].at - downAt >= 15000);
  const tight = new Adaptive();
  tight.reset(0);
  dropOnce(tight);
  const held = tight.step;
  assert.deepEqual(run(tight, 20000, 90, 16.7, 5, 14), [], 'a card that would run out of room does not get a bigger picture');
  assert.equal(tight.step, held);
});

test('a raise that has to be undone makes the next one wait longer', () => {
  const a = new Adaptive();
  a.reset(0);
  dropOnce(a);
  const first = run(a, 20000, 60, 16.7, 3, 3, true)[0];
  assert.ok(first, 'it came back');
  const down = run(a, first.at + 20, 15, 30, 5, 25, true)[0];
  assert.ok(down.at - first.at < 12000, 'the bigger picture was too much');
  const second = run(a, down.at + 20, 150, 16.7, 3, 3, true)[0];
  assert.ok(second.at - down.at >= 30000, `waited ${second.at - down.at} ms`);
});

test('the quality step-down ignores a single long frame', () => {
  const p = new Perf();
  p.reset(0);
  for (let i = 0; i < 200; i++) p.push(16);
  for (let i = 0; i < 6; i++) p.push(100);
  assert.equal(p.shouldStepDown(9000), false);
  for (let i = 0; i < 200; i++) p.push(40);
  assert.equal(p.shouldStepDown(9001), true);
});
