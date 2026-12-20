import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activateLayout, EDGE_X, EDGE_Z, LAMPS, EXIT_PAD, HALL_SPAWNS } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import { PEN_SIDE } from '../src/survival/planks.ts';
import { SQUARE } from '../src/survival/square.ts';
<<<<<<< HEAD
import { LOFTS, LOFT_Y, RAMPS_SQ, TERRACE, TERRACE_H } from '../src/survival/squaremap.ts';
=======
import { LOFTS, LOFT_Y, RAMPS_SQ, SHELF, SHELF_H, TERRACE, TERRACE_H } from '../src/survival/squaremap.ts';
>>>>>>> origin/main
import { canWalkAway, explore, outline, paneGaps, sample, type Spot } from './escape.ts';
import { raisedByDesign } from './townaudit.ts';

const inside = (r: number[], x: number, z: number, pad = 0.5): boolean => x > r[0] - pad && x < r[1] + pad && z > r[2] - pad && z < r[3] + pad;
const CAP = 9000;

function squareByDesign(s: Spot): boolean {
  const bowl = LAMPS.some((l) => l.fire && l.y < 1.2 && inside([l.x - 0.2, l.x + 0.2, l.z - 0.2, l.z + 0.2], s.x, s.z, 0.6)) && s.y < 1.2;
<<<<<<< HEAD
  return s.y < 0.65 || (inside(TERRACE, s.x, s.z) && s.y < TERRACE_H + 0.2) || (LOFTS.some((l) => inside(l, s.x, s.z)) && s.y < LOFT_Y + 0.2) || bowl || RAMPS_SQ.some((r) => inside([r.x0, r.x1, r.z0, r.z1], s.x, s.z) && s.y < r.yHi + 0.2);
=======
  const shelf = inside(SHELF, s.x, s.z) && s.y < SHELF_H + 0.2;
  return s.y < 0.65 || shelf || (inside(TERRACE, s.x, s.z) && s.y < TERRACE_H + 0.2) || (LOFTS.some((l) => inside(l, s.x, s.z)) && s.y < LOFT_Y + 0.2) || bowl || RAMPS_SQ.some((r) => inside([r.x0, r.x1, r.z0, r.z1], s.x, s.z) && s.y < r.yHi + 0.2);
>>>>>>> origin/main
}

const MAPS = [
  { name: 'Frostline Station', id: 3, meant: raisedByDesign, past: (s: Spot): boolean => (Math.abs(s.x) > EDGE_X + 0.2 || Math.abs(s.z) > EDGE_Z + 0.2) && !(s.x > EDGE_X && s.x < EXIT_PAD.x + 3.7 && Math.abs(s.z - EXIT_PAD.z) < 3.7) },
  { name: 'Tramway Square', id: SQUARE.id, meant: squareByDesign, past: (s: Spot): boolean => (Math.abs(s.x) > EDGE_X + 0.2 || Math.abs(s.z) > EDGE_Z + 0.2) && !(s.x > EDGE_X && s.x < EXIT_PAD.x + PEN_SIDE && Math.abs(s.z - EXIT_PAD.z) < PEN_SIDE) },
];

for (const m of MAPS.filter((x) => x.id !== 3)) {
  activateLayout(m.id);
  const w = buildStation({ open: true, id: m.id });
  const spots = explore(w, { seeds: HALL_SPAWNS.map(([x, z]) => [x, z] as [number, number]), cap: CAP, budgetMs: 150000 });

  test(`${m.name}: with every gate open nobody leaves, climbs a roof or stands where it was not meant`, () => {
    activateLayout(m.id);
    assert.ok(spots.length > 2000, `${spots.length} spots found`);
    const bad = spots.filter((s) => !m.meant(s) || m.past(s));
    assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
  });

  test(`${m.name}: a pane 14 m up runs the whole way along the outer wall`, () => {
    activateLayout(m.id);
    const gaps = paneGaps(w, outline(EDGE_X, EDGE_Z));
    assert.equal(gaps.length, 0, `${gaps.length} gaps, first at ${JSON.stringify(gaps[0])}`);
  });

  test(`${m.name}: wherever somebody stands there is a way to walk off`, () => {
    activateLayout(m.id);
    const stuck = sample(spots, 600).filter((s) => !canWalkAway(w, s));
    assert.equal(stuck.length, 0, `${stuck.length} stuck, first at ${JSON.stringify(stuck[0])}`);
  });
}

