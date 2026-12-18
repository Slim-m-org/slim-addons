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
