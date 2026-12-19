import assert from 'node:assert/strict';
import test from 'node:test';
import { hueOf, setSeatOrder } from '../src/ui/dom.ts';

test('a full table of twelve gets twelve different colours', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `id-${i}`);
  setSeatOrder(ids);
  assert.equal(new Set(ids.map(hueOf)).size, 12);
});

test('the same table order gives the same colours on every page', () => {
  const ids = ['a', 'b', 'c', 'd'];
  setSeatOrder(ids);
  const first = ids.map(hueOf);
  setSeatOrder(ids.slice());
  assert.deepEqual(ids.map(hueOf), first);
});

test('four players are never given neighbouring colours', () => {
  setSeatOrder(['a', 'b', 'c', 'd']);
  const hues = ['a', 'b', 'c', 'd'].map(hueOf);
  for (let i = 0; i < hues.length; i++) for (let j = i + 1; j < hues.length; j++) {
    const gap = Math.abs(hues[i] - hues[j]);
    assert.ok(Math.min(gap, 360 - gap) >= 60, `${hues[i]} and ${hues[j]} are too close`);
  }
});

test('someone not at the table yet still gets a colour', () => {
  setSeatOrder([]);
  assert.equal(typeof hueOf('stranger'), 'number');
});
