import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instanceOf, MAP_COUNT } from '../src/maps.ts';
import { mapMeshesOf } from '../src/mapkit/registry.ts';
import { LOOKS, finishOf } from '../src/render/looks.ts';
import { MapMaterials } from '../src/render/materials.ts';
import { contactDecal, paintGeometry } from '../src/render/paint.ts';
import { LIGHT_BUDGET } from '../src/render/night/lights.ts';
import { FROSTLINE_MAP as FROSTLINE, SQUARE_MAP as SQUARE, layoutOf } from '../src/survival/layout.ts';

// Triangles per merged mesh once painted, with 3% headroom; raise one on purpose, never by accident.
const CEILING: Array<{ dull: number; metal: number; glow: number }> = [
  { dull: 74000, metal: 22000, glow: 3027 },
  { dull: 37800, metal: 1100, glow: 0 },
  { dull: 89000, metal: 163000, glow: 800 },
  { dull: 105000, metal: 12400, glow: 1100 },
  { dull: 99400, metal: 4800, glow: 5400 },
  { dull: 55000, metal: 15000, glow: 2763 },
  { dull: 80900, metal: 13350, glow: 1450 },
];

// Painting may add this share of triangles, and may take this long a map under a loaded test run; the real cost is about 50 ms.
const MAX_GROWTH = 0.15;
const MAX_PAINT_MS = 1500;
// The contact decal is its own mesh, so it counts separately, as a share of the map's triangles.
const MAX_BAND = 0.1;

const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

test('every map has a triangle budget', () => assert.equal(CEILING.length, MAP_COUNT));

for (let id = 0; id < MAP_COUNT; id++) {
  test(`map ${id} stays inside its triangle budget`, () => {
    const world = instanceOf(id);
    const raw = mapMeshesOf(world);
    // CPU time, not wall time: under a parallel suite the wall clock measures the other tests too.
    const start = process.cpuUsage();
    const finish = finishOf(LOOKS[id]);
    const dull = paintGeometry(raw.dull, world, finish, id);
    const metal = paintGeometry(raw.metal, world, finish, id + 50);
    const used = process.cpuUsage(start);
    const ms = (used.user + used.system) / 1000;
    const got = { dull: tris(dull.geometry), metal: tris(metal.geometry), glow: tris(raw.glow) };
    for (const k of ['dull', 'metal', 'glow'] as const) assert.ok(got[k] <= CEILING[id][k], `${world.name} ${k}: ${got[k]} > ${CEILING[id][k]}`);
    assert.ok(got.dull > 1000, 'a map with no walls is a broken build');
    const grew = (dull.added + metal.added) / 3 / (tris(raw.dull) + tris(raw.metal));
    assert.ok(grew <= MAX_GROWTH, `painting added ${(grew * 100).toFixed(1)}% triangles`);
    const decal = contactDecal(world, finish);
    const bandTris = decal ? tris(decal) : 0;
    assert.ok(bandTris / (tris(raw.dull) + tris(raw.metal)) <= MAX_BAND, `the contact decal is ${bandTris} triangles`);
    assert.ok(ms < MAX_PAINT_MS, `painting took ${ms.toFixed(0)} ms of CPU`);
  });
}

test('a map is three materials plus the contact decal, and the detail switch does not add any', () => {
  const mats = new MapMaterials({ terrain: false, finish: finishOf(LOOKS[0]), detail: false });
  assert.equal(mats.all.length, 4);
  mats.setDetail(true);
  mats.setDetail(false);
  assert.equal(mats.all.length, 4);
});

// Point lights per night map: every one is paid for by every lit pixel, so the count and the sum of their intensities have a ceiling.
for (const id of [FROSTLINE, SQUARE]) {
  test(`map ${id} stays inside its point-light budget`, () => {
    const budget = LIGHT_BUDGET[id];
    const lamps = layoutOf(id).lamps;
    assert.ok(lamps.length <= budget.count, `${lamps.length} lamps against ${budget.count}`);
    const power = lamps.reduce((sum, l) => sum + l.power, 0);
    assert.ok(power <= budget.power, `${power} intensity against ${budget.power}`);
  });
}

for (let id = 0; id < MAP_COUNT; id++) {
  test(`map ${id}: the contact decal only darkens and never lies inside a solid box`, () => {
    const world = instanceOf(id);
    const decal = contactDecal(world, finishOf(LOOKS[id]));
    if (!decal) return;
    const pos = decal.getAttribute('position').array;
    const col = decal.getAttribute('color').array;
    assert.ok(col.every((v) => v > 0 && v <= 1), 'a decal may only darken');
    const solid = world.boxes.filter((b) => !b.hidden && !b.open && !b.pane && !b.people && b.y0 < 0.012 && b.y1 > 0.05);
    for (let i = 0; i < pos.length; i += 9) {
      const xs = [pos[i], pos[i + 3], pos[i + 6]];
      const zs = [pos[i + 2], pos[i + 5], pos[i + 8]];
      const points = [[(xs[0] + xs[1] + xs[2]) / 3, (zs[0] + zs[1] + zs[2]) / 3], ...xs.map((x, k) => [x, zs[k]])];
      for (const [x, z] of points) {
        const hit = solid.find((b) => x > b.x0 + 0.02 && x < b.x1 - 0.02 && z > b.z0 + 0.02 && z < b.z1 - 0.02);
        assert.ok(!hit, `a band triangle at ${x.toFixed(2)}, ${z.toFixed(2)} lies inside box ${JSON.stringify(hit)}`);
      }
    }
  });
}
