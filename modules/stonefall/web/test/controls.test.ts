import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Repeater, SLIDE_ALL } from '../src/controls.ts';

const run = (r: Repeater, secs: number, dt = 1 / 60): number => {
  let n = 0;
  for (let t = 0; t < secs * 60; t++) n += r.update(dt);
  return n;
};

test('nothing repeats before the delay, then it repeats at the rate', () => {
  const r = new Repeater({ das: 0.15, arr: 0.05, sdf: 20, tdas: 0.22 });
  r.press(1);
  assert.equal(run(r, 0.13), 0);
  const n = run(r, 0.55);
  assert.ok(n >= 9 && n <= 12, `moved ${n}`);
});

test('a rate of zero slides all the way', () => {
  const r = new Repeater({ das: 0.1, arr: 0, sdf: 20, tdas: 0.22 });
  r.press(-1);
  assert.equal(run(r, 0.08), 0);
  assert.ok(run(r, 0.05) >= SLIDE_ALL);
});

test('the last direction pressed wins, and letting go of it hands back to the other', () => {
  const r = new Repeater();
  r.press(-1);
  r.press(1);
  assert.equal(r.dir, 1);
  r.release(1);
  assert.equal(r.dir, -1);
  r.release(-1);
  assert.equal(r.dir, 0);
  assert.equal(run(r, 1), 0);
});

test('a new press starts the delay again', () => {
  const r = new Repeater({ das: 0.2, arr: 0.03, sdf: 20, tdas: 0.22 });
  r.press(1);
  run(r, 0.3);
  r.release(1);
  r.press(1);
  assert.equal(run(r, 0.15), 0);
});

test('a touch hold of 200 ms moves one cell, and the repeat starts after the touch delay', () => {
  const h = { das: 0.1, arr: 0.03, sdf: 20, tdas: 0.22 };
  const touch = new Repeater(h);
  touch.press(1, true);
  let cells = 0;
  for (let t = 0; t < 12; t++) cells += touch.update(1 / 60);
  assert.equal(cells, 0, 'a 200 ms hold only has the first cell, which press already cost');
  for (let t = 0; t < 12; t++) cells += touch.update(1 / 60);
  assert.ok(cells >= 1, 'past the delay it repeats');
  const key = new Repeater(h);
  key.press(1);
  let k = 0;
  for (let t = 0; t < 12; t++) k += key.update(1 / 60);
  assert.ok(k >= 2, 'a key repeats sooner');
});
