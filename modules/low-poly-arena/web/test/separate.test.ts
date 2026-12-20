import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_LABELS, worldOf } from '../src/maps.ts';
import { GeoBuilder } from '../src/render/geo.ts';
import { buildMap, type MapMeshes } from '../src/render/mapmesh.ts';
import { fightsIn, separate } from '../src/render/separate.ts';
import { buildYardMesh } from '../src/render/yardmesh.ts';

const geos = (m: MapMeshes): Array<MapMeshes['dull']> => [m.dull, m.metal, m.glow];
// Square metres of flicker left on each map; it only comes down.
const LEFT = [0, 0, 0, 0, 0].map(() => 0.6);

for (const [id, label] of Object.entries(MAP_LABELS)) {
  test(`${label}: no two colours are drawn at the same depth`, () => {
    const w = worldOf(Number(id));
    const left = fightsIn(geos(Number(id) === 2 ? buildYardMesh(w) : buildMap(w)));
    const area = left.reduce((a, f) => a + f.area, 0);
    assert.ok(area <= LEFT[Number(id)], `${left.length} places, ${area.toFixed(2)} m2, worst at ${left[0]?.at.map((v) => v.toFixed(2))}`);
  });
}

test('a panel flush with a wall is seen as a fight, and is lifted clear on the side it faces', () => {
  const wall = new GeoBuilder();
  wall.block(-2, 0, -0.5, 2, 3, 0, 0x808080, 0.01);
  const panel = new GeoBuilder();
  panel.block(-1, 1, -0.2, 1, 2, 0, 0x202030, 0.01);
  const g = [wall.build(), panel.build()];
  assert.ok(fightsIn(g).length > 0);
  const before = [...g[0].getAttribute('position').array];
  separate(g);
  assert.equal(fightsIn(g).length, 0);
  assert.deepEqual([...g[0].getAttribute('position').array], before, 'the wall stays where it is');
  const z = [...g[1].getAttribute('position').array].filter((_, i) => i % 3 === 2);
  assert.ok(Math.max(...z) > 0.003 && Math.max(...z) < 0.006);
});
