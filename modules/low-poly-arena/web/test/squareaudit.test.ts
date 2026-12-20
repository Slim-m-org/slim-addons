import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overlapping } from '../src/physics.ts';
import { activateLayout, areaAt, areaOpen, EDGE_X, EDGE_Z, EXIT_PAD, LAMPS, OPENINGS, insideOf, spawnSpots } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import { SQUARE } from '../src/survival/square.ts';
import { CART, CART_H, LOFTS, LOFT_Y, RAMPS_SQ, SHELF, SHELF_H, TERRACE, TERRACE_H } from '../src/survival/squaremap.ts';
import { foeReach, reachableSpots, type Spot } from './townaudit.ts';

activateLayout(SQUARE.id);
const world = buildStation({ open: true, id: SQUARE.id });
const spots = reachableSpots(world, 40000, SQUARE.hallSpawns);
const inside = (r: number[], x: number, z: number, pad = 0.5): boolean => x > r[0] - pad && x < r[1] + pad && z > r[2] - pad && z < r[3] + pad;

// Floor, the terrace, the inn's first floor, the landslip shelf and the ramps up to them; nothing else may be stood on.
// The cart and the fire bowls are solid props a player may climb onto.
const propTop = (s: Spot): boolean => (inside(CART, s.x, s.z, 0.4) && s.y < CART_H + 0.2) || (LAMPS.some((l) => l.fire && l.y < 1.2 && inside([l.x - 0.2, l.x + 0.2, l.z - 0.2, l.z + 0.2], s.x, s.z, 0.6)) && s.y < 1.2);
const byDesign = (s: Spot): boolean => s.y < 0.65 || (inside(TERRACE, s.x, s.z) && s.y < TERRACE_H + 0.2) || (inside(SHELF, s.x, s.z) && s.y < SHELF_H + 0.2) || (LOFTS.some((l) => inside(l, s.x, s.z)) && s.y < LOFT_Y + 0.2) || propTop(s) || RAMPS_SQ.some((r) => inside([r.x0, r.x1, r.z0, r.z1], s.x, s.z) && s.y < r.yHi + 0.2);

// With every gate open and every board gone, the only ground past the walls is the fenced yard where the night ends.
const past = (s: { x: number; z: number }): boolean => (Math.abs(s.x) > EDGE_X + 0.2 || Math.abs(s.z) > EDGE_Z + 0.2) && !(s.x > EDGE_X && s.x < EXIT_PAD.x + 3.7 && Math.abs(s.z - EXIT_PAD.z) < 3.7);

test('nobody can leave the square, climb a wall or stand where it was not meant', () => {
  assert.ok(spots.length > 2000, `${spots.length} spots found`);
  const bad = spots.filter((s) => !byDesign(s) || past(s));
  assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
});

// Seven doors, of which one opens its pair; each set is what a team may have paid for.
for (const [name, doors] of [['none', 0], ['the west', 3], ['the depot', 12], ['the terrace', 48]] as const) {
  test(`with ${name} of the gates paid for, nobody climbs into a part that is still shut`, () => {
    const shut = buildStation({ id: SQUARE.id });
    shut.live!.apply(doors, shut.live!.boards.map(() => 4));
    const bad = reachableSpots(shut, 40000, SQUARE.hallSpawns).filter((s) => Math.abs(s.x) > 30.9 || Math.abs(s.z) > 18.9 || !areaOpen(areaAt(s.x, s.z), doors));
    assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
  });
}

test('every spot a player can stand on is within reach of a foe', () => {
  const reach = foeReach(SQUARE.hallSpawns[0]);
  const cut = spots.filter((s) => !reach(s));
  assert.equal(cut.length, 0, `${cut.length} spots, first at ${JSON.stringify(cut[0])}`);
});

test('the search climbs the terrace', () => {
  assert.ok(spots.some((s) => s.y > 1.5 && inside(TERRACE, s.x, s.z)), 'nobody reached the terrace');
});

test('every opening lets a foe in onto clear floor, and none starts inside a wall', () => {
  assert.equal(OPENINGS.length, 21);
  for (const o of OPENINGS) {
    const [x, z] = insideOf(o, 1.35);
    assert.equal(overlapping(world, x, 0.01, z, 1.8), false, `opening ${o.id} lands inside something`);
    for (const [sx, sz] of spawnSpots(o)) assert.equal(overlapping(world, sx, 0.01, sz, 1.8), false, `opening ${o.id} starts inside something`);
  }
});

test('every roof hatch drops onto open floor', () => {
  for (const v of SQUARE.vents) {
    assert.equal(overlapping(world, v.hatch[0], 0.01, v.hatch[1], 1.8), false, `vent ${v.id} lands inside something`);
    assert.equal(overlapping(world, v.base[0], 0.01, v.base[1], 1.8), false, `vent ${v.id} starts inside something`);
  }
});

test('the search climbs to the inn gallery and out onto its balcony, and the shelf above the landslip', () => {
  assert.ok(spots.some((s) => s.y > 2.2 && inside(LOFTS[1], s.x, s.z)), 'nobody reached the gallery');
  assert.ok(spots.some((s) => s.y > 2.2 && inside(LOFTS[2], s.x, s.z, 0)), 'nobody reached the balcony');
  assert.ok(spots.some((s) => s.y > 1 && inside(SHELF, s.x, s.z)), 'nobody reached the shelf');
});
