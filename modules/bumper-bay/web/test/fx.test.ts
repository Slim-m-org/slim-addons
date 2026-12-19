import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fx } from '../src/fx.ts';
import { EV_SINK } from '../src/sim.ts';

const names = ['Ada', 'Bea'];
const sink = (slot: number, by: number) => [EV_SINK, slot, 0, 0, by] as never;

test('two boats that sink within a second read as one fell together line', () => {
  const fx = new Fx({ sound() {} }, (s) => names[s]);
  fx.events([sink(1, 0)]);
  fx.update(0.8);
  fx.events([sink(0, 1)]);
  assert.deepEqual(fx.feed.map((f) => f.text), ['Bea and Ada fell together']);
});

test('sinks further apart stay separate lines', () => {
  const fx = new Fx({ sound() {} }, (s) => names[s]);
  fx.events([sink(1, 0)]);
  fx.update(1.5);
  fx.events([sink(0, 1)]);
  assert.equal(fx.feed.length, 2);
});

const bump = (power: number, nx = 100, ny = 0): never => [1, 50, 0, power, 0, 1, 0, nx, ny] as never;
const quiet = () => new Fx({ sound() {} }, (s) => names[s] ?? '');

test('a hard bump shoves the camera along the hit and pulls it in, then settles', () => {
  const fx = quiet();
  fx.me = 0;
  fx.events([bump(90)]);
  assert.ok(fx.punchX > 8 && Math.abs(fx.punchY) < 1);
  assert.ok(fx.zoom > 0.5);
  for (let i = 0; i < 30; i++) fx.update(1 / 60);
  assert.ok(Math.abs(fx.punchX) < 0.3 && fx.zoom === 0);
});

test('a hit to someone else is felt less than a hit to you', () => {
  const mine = quiet();
  mine.me = 0;
  mine.events([bump(80)]);
  const other = quiet();
  other.me = 5;
  other.events([bump(80)]);
  assert.ok(other.punchX < mine.punchX * 0.6);
});

test('a harder bump is louder in sound and bigger on screen than a soft one', () => {
  const heard: number[] = [];
  const fx = new Fx({ sound: (n, p) => { if (n === 'bump') heard.push(p); } }, () => '');
  fx.events([bump(20)]);
  const soft = fx.particles.length;
  fx.clear();
  fx.events([bump(95)]);
  assert.deepEqual(heard, [0.2, 0.95]);
  assert.ok(fx.particles.length > soft * 1.5);
});

test('a bump throws water, not only sparks', () => {
  const fx = quiet();
  fx.events([bump(80)]);
  assert.ok(fx.particles.some((p) => p.kind === 'drop') && fx.particles.some((p) => p.kind === 'foam'));
});

test('with screen shake off the camera and the flash stay still', () => {
  const fx = quiet();
  fx.shakeScale = 0;
  fx.me = 0;
  fx.events([bump(100), sink(1, 0)]);
  assert.equal(fx.punchX, 0);
  assert.equal(fx.zoom, 0);
  assert.equal(fx.flash, 0);
  assert.deepEqual(fx.shakeOffset(1), [0, 0]);
});

test('hops, landings, blasts and saves each have their own sound', () => {
  const heard = new Set<string>();
  const fx = new Fx({ sound: (n) => heard.add(n) }, () => '');
  fx.events([[7, 0, 10, 10], [8, 0, 10, 10, 55], [9, 0, 10, 10], [10, 0, 10, 10], [12, 0, 10, 10], [11, 10, 10, 60, 0]] as never);
  assert.deepEqual([...heard].sort(), ['anchor', 'blast', 'buoy', 'hop', 'land', 'rock']);
});
