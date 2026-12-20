import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldOf } from '../src/maps.ts';
import { YARD_HALF } from '../src/yard.ts';
import { canWalkAway, explore, outline, paneGaps, sample, type Spot } from './escape.ts';

// Where the playable floor ends, and the line the middle of the outer wall runs on.
const MAPS = [
  { id: 0, name: 'Arena', edge: 32.1, wall: 32.75, cap: 9000, unmeant: (s: Spot): boolean => s.y > 7 },
  { id: 1, name: 'Pine Ridge', edge: 100.1, wall: 101, cap: 9000, unmeant: (): boolean => false },
  { id: 2, name: 'Brine Works', edge: YARD_HALF - 0.3, wall: YARD_HALF + 0.8, cap: 9000, unmeant: (s: Spot): boolean => s.y > 9.5 && Math.abs(s.x) < 2.7 && Math.abs(s.z) < 2.7 },
];

for (const m of MAPS) {
  const w = worldOf(m.id);
  const seeds: Array<[number, number, number?]> = w.spawns.map((s) => [s.x, s.z, s.y]);
  const spots = explore(w, { seeds: seeds.length ? seeds : [[0, 0]], cap: m.cap, budgetMs: 150000 });
  const out = (s: Spot): boolean => Math.abs(s.x) > m.edge || Math.abs(s.z) > m.edge;

  test(`${m.name}: nobody gets out over the wall or onto what is not meant to be stood on`, () => {
    assert.ok(spots.length > 3000, `${spots.length} spots found`);
    const bad = spots.filter((s) => out(s) || m.unmeant(s));
    assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
  });

  test(`${m.name}: a pane 14 m up runs the whole way round the wall`, () => {
    const gaps = paneGaps(w, outline(m.wall, m.wall));
    assert.equal(gaps.length, 0, `${gaps.length} gaps, first at ${JSON.stringify(gaps[0])}`);
  });

  test(`${m.name}: wherever somebody stands there is a way to walk off`, () => {
    const stuck = sample(spots, 500).filter((s) => !canWalkAway(w, s));
    assert.equal(stuck.length, 0, `${stuck.length} stuck, first at ${JSON.stringify(stuck[0])}`);
  });
}
