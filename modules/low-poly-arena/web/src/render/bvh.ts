import { Color, LinearSRGBColorSpace, type BufferGeometry } from 'three';
import type { Terrain } from '../terrain.ts';
import type { Box, Ramp, World } from '../world.ts';

// Textures are this many texels wide, so a texel index is (i & 2047, i >> 11) in the shader as well.
export const TEX_WIDTH = 2048;
const LEAF_TRIS = 4;

export interface Bvh {
  // Two texels per node: bounds min and the first child or triangle, bounds max and the triangle count (0 for an inner node).
  nodes: Float32Array;
  nodeCount: number;
  // Three texels per triangle: a corner, and the two edges from it; the corner's w holds the colour packed as 0xRRGGBB.
  tris: Float32Array;
  triCount: number;
}

type Vec = [number, number, number];
interface Tri { a: Vec; b: Vec; c: Vec; color: number }

const quad = (out: Tri[], a: Vec, b: Vec, c: Vec, d: Vec, color: number): void => {
  out.push({ a, b, c, color }, { a, b: c, c: d, color });
};

export function boxTris(out: Tri[], b: Box): void {
  const { x0, y0, z0, x1, y1, z1, color } = b;
  const p = (x: number, y: number, z: number): Vec => [x, y, z];
  quad(out, p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), color);
  quad(out, p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), color);
  quad(out, p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), color);
  quad(out, p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color);
  quad(out, p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), color);
  quad(out, p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1), p(x1, y1, z0), color);
}

// A ramp is a wedge: the slope, the tall end, two three-cornered sides and the underside.
export function rampTris(out: Tri[], r: Ramp): void {
  const { x0, x1, z0, z1, yHi, yLo } = r;
  const base = r.yLo === 0 ? 0 : r.yLo - 1;
  const p = (x: number, y: number, z: number): Vec => [x, y, z];
  if (r.axis === 'z') {
    const hz = r.hiAt;
    const lz = hz === z0 ? z1 : z0;
    quad(out, p(x0, yHi, hz), p(x1, yHi, hz), p(x1, yLo, lz), p(x0, yLo, lz), r.color);
    quad(out, p(x0, base, hz), p(x1, base, hz), p(x1, yHi, hz), p(x0, yHi, hz), r.color);
    quad(out, p(x0, base, lz), p(x1, base, lz), p(x1, yLo, lz), p(x0, yLo, lz), r.color);
    quad(out, p(x0, base, hz), p(x1, base, hz), p(x1, base, lz), p(x0, base, lz), r.color);
    for (const x of [x0, x1]) quad(out, p(x, base, hz), p(x, yHi, hz), p(x, yLo, lz), p(x, base, lz), r.color);
  } else {
    const hx = r.hiAt;
    const lx = hx === x0 ? x1 : x0;
    quad(out, p(hx, yHi, z0), p(hx, yHi, z1), p(lx, yLo, z1), p(lx, yLo, z0), r.color);
    quad(out, p(hx, base, z0), p(hx, base, z1), p(hx, yHi, z1), p(hx, yHi, z0), r.color);
    quad(out, p(lx, base, z0), p(lx, base, z1), p(lx, yLo, z1), p(lx, yLo, z0), r.color);
    quad(out, p(hx, base, z0), p(hx, base, z1), p(lx, base, z1), p(lx, base, z0), r.color);
    for (const z of [z0, z1]) quad(out, p(hx, base, z), p(hx, yHi, z), p(lx, yLo, z), p(lx, base, z), r.color);
  }
}

// What the map draws that a ray can meet: its boxes without the invisible ones, its ramps as wedges, and the arena floor.
export function worldTris(world: World): Tri[] {
  const out: Tri[] = [];
  for (const b of world.boxes) if (!b.ramp && !b.hidden) boxTris(out, b);
  for (const r of world.ramps) rampTris(out, r);
  if (!world.terrain) {
    const h = world.half;
    quad(out, [-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h], 0x8d8777);
  }
  return out;
}

// What the map really draws, as the ray tracer must see it: each face with the colour of its first corner.
export function geometryTris(geo: BufferGeometry): Tri[] {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  const out: Tri[] = [];
  const tmp = new Color();
  const at = (i: number): Vec => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const color = col ? tmp.setRGB(col.getX(i), col.getY(i), col.getZ(i), LinearSRGBColorSpace).getHex() : 0x808080;
    out.push({ a: at(i), b: at(i + 1), c: at(i + 2), color });
  }
  return out;
}

const centre = (t: Tri, axis: number): number => (t.a[axis] + t.b[axis] + t.c[axis]) / 3;

// Median split along the widest spread of triangle centres; children of a node sit side by side so one index finds both.
export function buildBvh(tris: Tri[]): Bvh {
  const order = tris.map((_, i) => i);
  const nodes: number[] = [];
  const bounds = (from: number, to: number): { lo: Vec; hi: Vec } => {
    const lo: Vec = [Infinity, Infinity, Infinity];
    const hi: Vec = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      const t = tris[order[i]];
      for (const v of [t.a, t.b, t.c]) for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], v[k]);
        hi[k] = Math.max(hi[k], v[k]);
      }
    }
    return { lo, hi };
  };
  // Returns after writing the node at `at`; its children are allocated together at the end.
  const build = (at: number, from: number, to: number): void => {
    const { lo, hi } = bounds(from, to);
    const count = to - from;
    if (count <= LEAF_TRIS) {
      nodes[at * 8] = lo[0]; nodes[at * 8 + 1] = lo[1]; nodes[at * 8 + 2] = lo[2]; nodes[at * 8 + 3] = from;
      nodes[at * 8 + 4] = hi[0]; nodes[at * 8 + 5] = hi[1]; nodes[at * 8 + 6] = hi[2]; nodes[at * 8 + 7] = count;
      return;
    }
    let axis = 0;
    const spread = [0, 1, 2].map((k) => {
      let a = Infinity;
      let b = -Infinity;
      for (let i = from; i < to; i++) {
        const c = centre(tris[order[i]], k);
        a = Math.min(a, c);
        b = Math.max(b, c);
      }
      return b - a;
    });
    if (spread[1] > spread[axis]) axis = 1;
    if (spread[2] > spread[axis]) axis = 2;
    const part = order.slice(from, to).sort((p, q) => centre(tris[p], axis) - centre(tris[q], axis));
    part.forEach((v, i) => (order[from + i] = v));
    const mid = from + (count >> 1);
    const kids = nodes.length / 8;
    nodes.push(...new Array(16).fill(0));
    nodes[at * 8] = lo[0]; nodes[at * 8 + 1] = lo[1]; nodes[at * 8 + 2] = lo[2]; nodes[at * 8 + 3] = kids;
    nodes[at * 8 + 4] = hi[0]; nodes[at * 8 + 5] = hi[1]; nodes[at * 8 + 6] = hi[2]; nodes[at * 8 + 7] = 0;
    build(kids, from, mid);
    build(kids + 1, mid, to);
  };
  nodes.push(...new Array(8).fill(0));
  if (tris.length === 0) {
    nodes[7] = 0;
    return { nodes: new Float32Array(8), nodeCount: 1, tris: new Float32Array(12), triCount: 0 };
  }
  build(0, 0, tris.length);
  const flat = new Float32Array(tris.length * 12);
  order.forEach((src, i) => {
    const t = tris[src];
    const o = i * 12;
    flat.set([...t.a, packColor(t.color), t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2], 0, t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2], 0], o);
  });
  return { nodes: new Float32Array(nodes), nodeCount: nodes.length / 8, tris: flat, triCount: tris.length };
}

// The reference the shader is written from: the nearest hit along a ray, or Infinity.
export function traceBvh(bvh: Bvh, o: Vec, d: Vec, maxT: number): number {
  const inv: Vec = [1 / d[0], 1 / d[1], 1 / d[2]];
  const stack = [0];
  let best = maxT;
  while (stack.length) {
    const n = stack.pop()! * 8;
    let t0 = 0;
    let t1 = best;
    for (let k = 0; k < 3; k++) {
      const a = (bvh.nodes[n + k] - o[k]) * inv[k];
      const b = (bvh.nodes[n + 4 + k] - o[k]) * inv[k];
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 > t1) continue;
    const count = bvh.nodes[n + 7];
    if (count === 0) {
      stack.push(bvh.nodes[n + 3], bvh.nodes[n + 3] + 1);
      continue;
    }
    for (let i = bvh.nodes[n + 3]; i < bvh.nodes[n + 3] + count; i++) {
      const t = hitTri(bvh.tris, i * 12, o, d);
      if (t > 1e-4 && t < best) best = t;
    }
  }
  return best;
}

function hitTri(tris: Float32Array, at: number, o: Vec, d: Vec): number {
  const e1: Vec = [tris[at + 4], tris[at + 5], tris[at + 6]];
  const e2: Vec = [tris[at + 8], tris[at + 9], tris[at + 10]];
  const p: Vec = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-9) return Infinity;
  const s: Vec = [o[0] - tris[at], o[1] - tris[at + 1], o[2] - tris[at + 2]];
  const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < 0 || u > 1) return Infinity;
  const q: Vec = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return Infinity;
  return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}

// The colour as 0xRRGGBB, which a 32 bit float holds exactly; the shader turns it back into linear light.
export const packColor = (hex: number): number => hex & 0xffffff;

// The terrain heights as a square grid in the order the Terrain class stores them, for the shader's own lookups.
export function heightGrid(t: Terrain): Float32Array {
  const out = new Float32Array(t.n * t.n);
  for (let j = 0; j < t.n; j++) for (let i = 0; i < t.n; i++) out[j * t.n + i] = t.at(i, j);
  return out;
}

// Rows of `TEX_WIDTH` texels, padded so a texture can be built straight from the array.
export function padRows(data: Float32Array, texels: number): { data: Float32Array; height: number } {
  const height = Math.max(1, Math.ceil(texels / TEX_WIDTH));
  const out = new Float32Array(TEX_WIDTH * height * 4);
  out.set(data.subarray(0, Math.min(data.length, out.length)));
  return { data: out, height };
}
