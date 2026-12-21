import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PointLight } from 'three';
import { instanceOf } from '../src/maps.ts';
import { FROSTLINE_MAP, SQUARE_MAP, activateLayout, layoutOf } from '../src/survival/layout.ts';
import { mapMeshesOf } from '../src/mapkit/registry.ts';
import { geometryTris } from '../src/render/bvh.ts';
import { doorGeometry } from '../src/render/night/door.ts';
import { GLOW_GAIN } from '../src/render/night/kit.ts';
import { lampRigOf } from '../src/render/night/lights.ts';
import { exitVehicle } from '../src/render/night/vehicle.ts';
import { SurvivalView } from '../src/render/survivalview.ts';

const NIGHT = [FROSTLINE_MAP, SQUARE_MAP];
// Triangles per night map before the night kit rebuilt its surfaces; the kit may not draw more than a tenth beyond this.
const BEFORE: Record<number, number> = { [FROSTLINE_MAP]: 101496 + 11904 + 968, [SQUARE_MAP]: 96284 + 4616 + 5240 };
const GROWTH = 1.1;

const trisOf = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

for (const id of NIGHT) {
  test(`${layoutOf(id).name} draws no more than a tenth over what it drew before`, () => {
    const m = mapMeshesOf(instanceOf(id));
    const total = trisOf(m.dull) + trisOf(m.metal) + trisOf(m.glow);
    assert.ok(total <= BEFORE[id] * GROWTH, `${total} triangles against ${BEFORE[id]}`);
  });

  test(`${layoutOf(id).name} has no self-lit face big enough to read as a white square`, () => {
    const m = mapMeshesOf(instanceOf(id));
    const tris = geometryTris(m.glow);
    const area = (t: (typeof tris)[number]): number => {
      const e1 = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
      const e2 = [t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2]];
      return Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
    };
    const attr = m.glow.getAttribute('color');
    const blown: string[] = [];
    tris.forEach((t, i) => {
      const longest = Math.max(Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]), Math.hypot(t.c[0] - t.b[0], t.c[1] - t.b[1], t.c[2] - t.b[2]), Math.hypot(t.a[0] - t.c[0], t.a[1] - t.c[1], t.a[2] - t.c[2]));
      if (area(t) < 0.12 || area(t) / (longest * longest) < 0.06) return;
      const peak = Math.max(attr.getX(i * 3), attr.getY(i * 3), attr.getZ(i * 3)) * GLOW_GAIN;
      if (peak > 1.1) blown.push(`${[t.a, t.b, t.c].map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")} area ${area(t).toFixed(2)} peak ${peak.toFixed(2)}`);
    });
    assert.deepEqual(blown.slice(0, 3), [], `${blown.length} large faces are brighter than a lamp should be`);
  });

  test(`${layoutOf(id).name} lights its lamps inside the point-light budget`, () => {
    const rig = lampRigOf(id);
    assert.equal(rig.lamps.length, layoutOf(id).lamps.length, 'the budget cut a lamp the layout has');
    assert.equal(rig.scale, 1, 'the budget dimmed the lamps');
  });
}

test('a view made for one night map survives the layout switching to the other before it is replaced', () => {
  for (const [first, second] of [[SQUARE_MAP, FROSTLINE_MAP], [FROSTLINE_MAP, SQUARE_MAP]]) {
    activateLayout(first);
    const view = new SurvivalView(instanceOf(first));
    const lights = view.group.children.filter((c) => c instanceof PointLight);
    activateLayout(second);
    assert.doesNotThrow(() => {
      view.update([], 0.016);
      view.update([], 0.016);
    });
    assert.equal(lights.length, layoutOf(first).lamps.length, 'the view lit a lamp of the wrong map');
    for (const l of lights) assert.ok(Number.isFinite((l as PointLight).intensity), 'a light lost its power');
  }
});

for (const [sx, sz] of [[1.5, 0.3], [0.3, 4.5]]) {
  test(`a door for a ${sx} by ${sz} gap fills it and hardly leaves it`, () => {
    const g = doorGeometry(sx, 2.4, sz);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const size = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
    [sx, 2.4, sz].forEach((want, i) => assert.ok(size[i] >= want - 0.01 && size[i] <= want + 0.14, `side ${i}: ${size[i]} for ${want}`));
  });
}

test('the exit vehicle of each night map has a body and its own lamps', () => {
  for (const square of [false, true]) {
    const v = exitVehicle(square);
    assert.ok(trisOf(v.body) > 200, 'a vehicle with no body');
    assert.ok(trisOf(v.lamps) > 0, 'a vehicle with no lights');
  }
});
