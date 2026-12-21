import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATTACK_SPAWNS, DEFEND_SPAWNS, isOpen, JUNCTION_HALF, JUNCTION_LAYOUT as L, JUNCTION_MAP, SITES, UP } from '../src/bomb/junction.ts';
import { worldOf } from '../src/maps.ts';
import { canWalkAway, explore, exploreRaised, sample } from './escape.ts';

// The highest place meant to be stood on is a barrier on the embankment.
const LEGIT_MAX = UP + 1.2;

const w = worldOf(JUNCTION_MAP);
const seeds: Array<[number, number, number?]> = [...ATTACK_SPAWNS, ...DEFEND_SPAWNS].map((s) => [s.x, s.z]);
for (const s of SITES) seeds.push([s.at.x, s.at.z]);
for (const h of L.holds) seeds.push([h.at.x, h.at.z, h.at.y]);
seeds.push([0, -24], [-61, 4], [24, 8], [0, 20], [-22, -12, UP], [44, -12, UP], [0, 0, UP]);
const spots = explore(w, { seeds, cap: 6000, budgetMs: 150000 });
// Every 4 m across the town at the embankment level, settling onto whatever is below, so a perch reached from an odd corner is still found.
const grid: Array<[number, number, number?]> = [...seeds];
for (let x = -JUNCTION_HALF + 2; x < JUNCTION_HALF; x += 4) {
  for (let z = -JUNCTION_HALF + 2; z < JUNCTION_HALF; z += 4) if (isOpen(x, z)) grid.push([x, z, UP]);
}
const raised = exploreRaised(w, { seeds: grid, cap: 60000, budgetMs: 150000 });

test('Kestrel Junction: nobody stands on a wall top, a railing or a roof', () => {
  assert.ok(raised.drained, `the raised search was cut short at ${raised.spots.length} spots`);
  const high = [...spots, ...raised.spots].filter((s) => s.y > LEGIT_MAX);
  assert.equal(high.length, 0, `${high.length} spots, first at ${JSON.stringify(high[0])}`);
});

test('Kestrel Junction: nobody leaves the map or gets inside a town block', () => {
  const bad = spots.filter((s) => Math.abs(s.x) > JUNCTION_HALF || Math.abs(s.z) > JUNCTION_HALF || !isOpen(s.x, s.z));
  assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
});

test('Kestrel Junction: from anywhere reachable a player can walk away', () => {
  const stuck = sample(spots, 600).filter((s) => !canWalkAway(w, s));
  assert.equal(stuck.length, 0, `${stuck.length} spots, first at ${JSON.stringify(stuck[0])}`);
});
