import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instanceOf, MAP_COUNT } from '../src/maps.ts';
import { buildMap } from '../src/render/mapmesh.ts';
import { buildYardMesh } from '../src/render/yardmesh.ts';

const YARD = 2;

// Triangles per merged mesh at the time the budgets were set, with 3% headroom; raise one on purpose, never by accident.
const CEILING: Array<{ dull: number; metal: number; glow: number }> = [
  { dull: 71000, metal: 21900, glow: 2900 },
  { dull: 37700, metal: 1100, glow: 0 },
  { dull: 89000, metal: 163000, glow: 800 },
  { dull: 104600, metal: 12300, glow: 1100 },
  { dull: 99200, metal: 4800, glow: 5400 },
  { dull: 51300, metal: 14700, glow: 2600 },
];

const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

test('every map has a triangle budget', () => assert.equal(CEILING.length, MAP_COUNT));

for (let id = 0; id < MAP_COUNT; id++) {
  test(`map ${id} stays inside its triangle budget`, () => {
    const world = instanceOf(id);
    const built = id === YARD ? buildYardMesh(world) : buildMap(world);
    const got = { dull: tris(built.dull), metal: tris(built.metal), glow: tris(built.glow) };
    for (const k of ['dull', 'metal', 'glow'] as const) assert.ok(got[k] <= CEILING[id][k], `${world.name} ${k}: ${got[k]} > ${CEILING[id][k]}`);
    assert.ok(got.dull > 1000, 'a map with no walls is a broken build');
  });
}
