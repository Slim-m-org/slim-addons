import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StuckHint } from '../src/stuck.ts';

test('a kart still for three seconds with the gas on is told once, and again after it moves', () => {
  const h = new StuckHint();
  const run = (s: number, kmh: number, gas = true): boolean => {
    let told = false;
    for (let t = 0; t < s; t += 0.1) told = h.update(0.1, kmh, gas, true) || told;
    return told;
  };
  assert.equal(run(2.5, 0), false, 'not yet');
  assert.equal(run(1, 0), true, 'after three seconds');
  assert.equal(run(5, 0), false, 'only once');
  run(1, 60);
  assert.equal(run(3.5, 2), true, 'told again after it moved');
});

test('no hint without the gas, while not racing, or when rolling', () => {
  const h = new StuckHint();
  let told = false;
  for (let i = 0; i < 100; i++) told = h.update(0.1, 0, false, true) || told;
  for (let i = 0; i < 100; i++) told = h.update(0.1, 0, true, false) || told;
  for (let i = 0; i < 100; i++) told = h.update(0.1, 20, true, true) || told;
  assert.equal(told, false);
});
