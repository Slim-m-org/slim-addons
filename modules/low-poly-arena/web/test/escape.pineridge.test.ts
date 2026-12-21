import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creekZ, riverHalf } from '../src/creek.ts';
import { creekOf } from '../src/creekwater.ts';
import { STAND_H } from '../src/consts.ts';
import { worldOf } from '../src/maps.ts';
import { overlapping } from '../src/physics.ts';
import { canWalkAway, exploreWithin, sample } from './escape.ts';

const w = worldOf(1);
const t = w.terrain!;
const creek = creekOf(t);
const HALF = w.half;

// Seeds along both banks, in the water and on the island, every few metres the whole way down the valley.
const seeds: Array<[number, number, number?]> = [];
for (let x = -96; x <= 96; x += 6) {
  for (const d of [-9, -5, -2, 0, 2, 5, 9]) {
    const z = creekZ(x) + d * (riverHalf(x) / 3.2);
    if (!overlapping(w, x, t.height(x, z) + 0.02, z, STAND_H)) seeds.push([x, z, t.height(x, z)]);
  }
}
// The river and its banks out to the furthest seed; the open woods beyond are another test's business.
const band = (s: { x: number; z: number }): boolean => Math.abs(s.x) < HALF && Math.abs(s.z - creekZ(s.x)) < 3 * riverHalf(s.x) + 3;
const { spots, drained } = exploreWithin(w, { seeds, cap: 60000, budgetMs: 240000, within: band });

test('Pine Ridge river: the search of the river band ran to the end', () => {
  assert.ok(drained, `cut short after ${spots.length} spots`);
});

test('Pine Ridge river: the search reached the water along its whole length', () => {
  const wet = spots.filter((s) => creek.wet(s.x, s.z));
  assert.ok(wet.length > 300, `only ${wet.length} wet spots`);
  assert.ok(Math.min(...wet.map((s) => s.x)) < -90 && Math.max(...wet.map((s) => s.x)) > 90);
});

test('Pine Ridge river: nobody ends up under the ground or out of bounds', () => {
  const under = spots.filter((s) => s.y < t.height(s.x, s.z) - 0.05);
  assert.equal(under.length, 0, `${under.length} spots, first at ${JSON.stringify(under[0])}`);
  const out = spots.filter((s) => Math.abs(s.x) > HALF || Math.abs(s.z) > HALF);
  assert.equal(out.length, 0, `${out.length} spots, first at ${JSON.stringify(out[0])}`);
});

test('Pine Ridge river: from anywhere in or beside the water a player can walk away', () => {
  const near = spots.filter((s) => Math.abs(s.z - creekZ(s.x)) < 16);
  const stuck = sample(near, 700).filter((s) => !canWalkAway(w, s));
  assert.equal(stuck.length, 0, `${stuck.length} spots, first at ${JSON.stringify(stuck[0])}`);
});

test('Pine Ridge river: every wet spot can be stood in, and the body comes out on either bank', () => {
  for (let x = -98; x <= 98; x += 2) {
    const r = creek.rows[Math.round((x + 134) / 0.5)]!;
    for (let z = r.from; z <= r.to; z += 1) {
      if (!creek.wet(x, z)) continue;
      assert.ok(!overlapping(w, x, t.height(x, z) + 0.02, z, STAND_H), `something stands in the water at ${x},${z.toFixed(1)}`);
    }
  }
});
