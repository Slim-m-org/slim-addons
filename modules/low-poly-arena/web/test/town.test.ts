import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EDGE_X, EDGE_Z, EXIT_PAD } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import type { Box } from '../src/world.ts';
import { foeReach, raisedByDesign, reachableSpots } from './townaudit.ts';

const spots = reachableSpots();
// With every gate open and every board gone, the only ground past the walls is the fenced yard where the night ends.
const past = (s: { x: number; z: number }): boolean => (Math.abs(s.x) > EDGE_X + 0.2 || Math.abs(s.z) > EDGE_Z + 0.2) && !(s.x > EDGE_X && s.x < EXIT_PAD.x + 3.7 && Math.abs(s.z - EXIT_PAD.z) < 3.7);

test('nobody can leave the town, climb a roof or stand anywhere that is not a floor by design', () => {
  assert.ok(spots.length > 2000, `${spots.length} spots found: the search should cover the whole town`);
  const bad = spots.filter((s) => !raisedByDesign(s) || past(s));
  assert.equal(bad.length, 0, `${bad.length} spots a player can reach that were not meant to be, first at ${JSON.stringify(bad[0])}`);
});

test('every spot a player can stand on is within reach of a foe', () => {
  const reach = foeReach();
  const cut = spots.filter((s) => !reach(s));
  assert.equal(cut.length, 0, `${cut.length} spots a foe cannot get to, first at ${JSON.stringify(cut[0])}`);
});

test('the search sees a ledge a player can climb', () => {
  assert.ok(spots.some((s) => s.y > 2), 'nobody reached a deck, so the search is not climbing');
  assert.ok(spots.some((s) => s.y > 1 && s.y < 1.4 && s.x > 20 && s.x < 30), 'nobody reached the pier');
});

// Three steps up against the quay fence, the way a stack of crates left by a careless designer would be.
test('the search finds a way out when one is built', () => {
  const w = buildStation({ open: true });
  const steps: Box[] = [
    { x0: 30.6, x1: 31.8, z0: -3, z1: 3, y0: 0, y1: 1.4, color: 1 },
    { x0: 31.8, x1: 33.2, z0: -3, z1: 3, y0: 0, y1: 2.9, color: 1 },
  ];
  const hit = (b: Box, x0: number, z0: number, x1: number, z1: number): boolean => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0;
  const planted = { ...w, query: (a: number, b: number, c: number, d: number) => [...w.query(a, b, c, d), ...steps.filter((s) => hit(s, a, b, c, d))] };
  const found = reachableSpots(planted, 3000, [[31, -8]]);
  assert.ok(found.some((s) => !raisedByDesign(s)), 'a stair up the fence goes unnoticed');
});
