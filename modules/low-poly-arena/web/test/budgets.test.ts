import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instanceOf, MAP_COUNT } from '../src/maps.ts';
import { LOOKS, finishOf } from '../src/render/looks.ts';
import { MapMaterials } from '../src/render/materials.ts';
import { buildMap } from '../src/render/mapmesh.ts';
import { paintGeometry } from '../src/render/paint.ts';
import { buildYardMesh } from '../src/render/yardmesh.ts';
import { LIGHT_BUDGET } from '../src/render/night/lights.ts';
import { FROSTLINE_MAP as FROSTLINE, SQUARE_MAP as SQUARE, layoutOf } from '../src/survival/layout.ts';

const YARD = 2;

// Triangles per merged mesh once painted, with 3% headroom; raise one on purpose, never by accident.
const CEILING: Array<{ dull: number; metal: number; glow: number }> = [
  { dull: 74000, metal: 22000, glow: 2900 },
  { dull: 37800, metal: 1100, glow: 0 },
  { dull: 89000, metal: 163000, glow: 800 },
  { dull: 105000, metal: 12400, glow: 1100 },
  { dull: 99400, metal: 4800, glow: 5400 },
  { dull: 55000, metal: 15000, glow: 2600 },
];

// Painting may add this share of triangles, and may take this long a map under a loaded test run; the real cost is about 50 ms.
const MAX_GROWTH = 0.15;
const MAX_PAINT_MS = 1500;

const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

test('every map has a triangle budget', () => assert.equal(CEILING.length, MAP_COUNT));

for (let id = 0; id < MAP_COUNT; id++) {
  test(`map ${id} stays inside its triangle budget`, () => {
    const world = instanceOf(id);
    const raw = id === YARD ? buildYardMesh(world) : buildMap(world);
    const start = performance.now();
    const finish = finishOf(LOOKS[id]);
    const dull = paintGeometry(raw.dull, world, finish, id);
    const metal = paintGeometry(raw.metal, world, finish, id + 50);
    const ms = performance.now() - start;
    const got = { dull: tris(dull.geometry), metal: tris(metal.geometry), glow: tris(raw.glow) };
    for (const k of ['dull', 'metal', 'glow'] as const) assert.ok(got[k] <= CEILING[id][k], `${world.name} ${k}: ${got[k]} > ${CEILING[id][k]}`);
    assert.ok(got.dull > 1000, 'a map with no walls is a broken build');
    const grew = (dull.added + metal.added) / 3 / (tris(raw.dull) + tris(raw.metal));
    assert.ok(grew <= MAX_GROWTH, `painting added ${(grew * 100).toFixed(1)}% triangles`);
    assert.ok(ms < MAX_PAINT_MS, `painting took ${ms.toFixed(0)} ms`);
  });
}

test('a map is three materials, and the detail switch does not add any', () => {
  const mats = new MapMaterials({ terrain: false, finish: finishOf(LOOKS[0]), detail: false });
  assert.equal(mats.all.length, 3);
  mats.setDetail(true);
  mats.setDetail(false);
  assert.equal(mats.all.length, 3);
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
