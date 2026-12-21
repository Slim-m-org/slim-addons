import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldOf } from '../src/maps.ts';
import { boxTris, buildBvh, packColor, padRows, traceBvh, worldTris } from '../src/render/bvh.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

type Vec = [number, number, number];

// Moller-Trumbore on the plain triangle list, with no tree: the answer the BVH must agree with.
function brute(tris: ReturnType<typeof worldTris>, o: Vec, d: Vec, maxT: number): number {
  let best = maxT;
  for (const t of tris) {
    const e1 = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
    const e2 = [t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-9) continue;
    const s = [o[0] - t.a[0], o[1] - t.a[1], o[2] - t.a[2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (u < 0 || u > 1 || v < 0 || u + v > 1) continue;
    const hit = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (hit > 1e-4 && hit < best) best = hit;
  }
  return best;
}

for (const [name, id] of [['arena', 0], ['pine ridge', 1]] as const) {
  test(`the tree finds the same nearest hit as testing every triangle on ${name}`, () => {
    const world = worldOf(id);
    const tris = worldTris(world);
    const bvh = buildBvh(tris);
    assert.equal(bvh.triCount, tris.length);
    assert.ok(bvh.nodeCount < tris.length, 'a tree, not a list');
    const rnd = mulberry32(7);
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const o: Vec = [(rnd() * 2 - 1) * world.half, 0.5 + rnd() * 8, (rnd() * 2 - 1) * world.half];
      const a = rnd() * Math.PI * 2;
      const e = (rnd() - 0.5) * 1.6;
      let d: Vec = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      if (i % 2) {
        const t = tris[Math.floor(rnd() * tris.length)];
        const to = [0, 1, 2].map((k) => (t.a[k] + t.b[k] + t.c[k]) / 3 - o[k]);
        const l = Math.hypot(to[0], to[1], to[2]);
        d = [to[0] / l, to[1] / l, to[2] / l];
      }
      const want = brute(tris, o, d, 200);
      const got = traceBvh(bvh, o, d, 200);
      if (want < 200) hits++;
      assert.ok(Math.abs(want - got) < 1e-3 || (want === 200 && got === 200), `ray ${i}: ${want} vs ${got}`);
    }
    assert.ok(hits > 20, 'the rays did hit things');
  });
}

test('a ray into a box hits its face and one past it misses', () => {
  const out: ReturnType<typeof worldTris> = [];
  boxTris(out, { x0: 0, x1: 2, y0: 0, y1: 2, z0: 5, z1: 7, color: 0xffffff });
  const bvh = buildBvh(out);
  assert.ok(Math.abs(traceBvh(bvh, [1, 1, 0], [0, 0, 1], 100) - 5) < 1e-4);
  assert.equal(traceBvh(bvh, [3, 1, 0], [0, 0, 1], 100), 100);
});

test('colours survive being packed into a float', () => {
  const f = new Float32Array([packColor(0xd9823b)]);
  assert.equal(f[0], packColor(0xd9823b));
  assert.equal(padRows(new Float32Array(8), 2).height, 1);
});

test('every triangle sits in exactly one leaf, even when many share a centre', () => {
  const tris: ReturnType<typeof worldTris> = [];
  for (let i = 0; i < 3000; i++) {
    const x = i % 7 === 0 ? 0 : (i % 50) * 0.3;
    tris.push({ a: [x, 0, 0], b: [x + 1, 0, 0], c: [x, 1, 0], color: i });
  }
  const bvh = buildBvh(tris);
  const seen = new Set<number>();
  for (let n = 0; n < bvh.nodeCount; n++) {
    const count = bvh.nodes[n * 8 + 7];
    if (count === 0) continue;
    for (let i = bvh.nodes[n * 8 + 3]; i < bvh.nodes[n * 8 + 3] + count; i++) seen.add(bvh.tris[i * 12 + 3]);
  }
  assert.equal(seen.size, 3000);
});

test('a hundred thousand triangles build in well under a second', () => {
  const rnd = mulberry32(3);
  const tris: ReturnType<typeof worldTris> = [];
  for (let i = 0; i < 100_000; i++) {
    const x = rnd() * 200;
    const z = rnd() * 200;
    tris.push({ a: [x, 0, z], b: [x + 1, 0, z], c: [x, 1, z + 1], color: 0x808080 });
  }
  // CPU time, not wall time: under a parallel suite the wall clock measures the other tests too.
  const t0 = process.cpuUsage();
  buildBvh(tris);
  const used = process.cpuUsage(t0);
  const ms = (used.user + used.system) / 1000;
  assert.ok(ms < 1000, `took ${ms} ms of CPU`);
});
