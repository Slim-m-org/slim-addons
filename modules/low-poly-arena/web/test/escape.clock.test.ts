import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldOf } from '../src/maps.ts';
import { explore, type Spot } from './escape.ts';

const w = worldOf(0);
const seeds: Array<[number, number, number?]> = w.spawns.map((s) => [s.x, s.z, s.y]);
const search = (): Spot[] => explore(w, { seeds, cap: 400 });

test('a search ends on its cap alone, however slow the machine or its clock', () => {
  const steady = search();
  const real = Date.now;
  let now = real();
  Date.now = () => (now += 3600000);
  try {
    assert.deepEqual(search(), steady);
  } finally {
    Date.now = real;
  }
  assert.ok(steady.length >= 400, `${steady.length} spots`);
});
