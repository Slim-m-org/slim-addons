import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AdditiveBlending, Mesh, Sprite, type Material } from 'three';
import { SLICK_R } from '../src/kart.ts';

// A canvas that takes every drawing call and keeps none, enough to build the textures.
const anything: unknown = new Proxy(function () {}, { get: () => anything, apply: () => anything, set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => anything }) } });

const signs: Sprite[] = [];

async function layer(): Promise<Mesh[]> {
  const { SlickLayer } = await import('../src/render/slicks.ts');
  const l = new SlickLayer((x, z, out) => Object.assign(out, { y: 1, yaw: 0, pitch: 0 }));
  l.set([{ id: 1, x: 0, z: 0 }]);
  l.tick(1);
  const meshes: Mesh[] = [];
  l.group.traverse((o) => { if (o instanceof Mesh) meshes.push(o); else if (o instanceof Sprite) signs.push(o); });
  return meshes;
}

test('a slick is a wide puddle with nothing that blooms to white', async () => {
  const meshes = await layer();
  const mats = meshes.map((m) => m.material as Material & { opacity: number; blending: number });
  assert.ok(mats.every((m) => m.blending !== AdditiveBlending), 'additive light piles up to white');
  const widest = Math.max(...meshes.map((m) => {
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox!;
    return (b.max.x - b.min.x) * m.scale.x;
  }));
  assert.ok(widest >= SLICK_R * 3.2, `${widest} m across`);
});

test('what stands over the oil is a faint see-through haze, not a pillar', async () => {
  const meshes = await layer();
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox!;
    const mat = m.material as Material & { opacity: number };
    if (b.max.y - b.min.y > 0.3) {
      assert.ok(b.max.y - b.min.y <= 1.5, 'low');
      assert.ok(mat.opacity <= 1 && mat.transparent, 'see-through');
    }
  }
  assert.ok(meshes.every((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.y <= 1.5; }), 'nothing tall stands on the road');
});

test('the one marker over a slick is a small warning sign, not a light', async () => {
  signs.length = 0;
  await layer();
  assert.equal(signs.length, 1);
  assert.ok(signs[0].scale.x <= 2 && signs[0].material.blending !== AdditiveBlending);
});
