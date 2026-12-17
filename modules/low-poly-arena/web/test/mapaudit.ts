import { raycastWorld } from '../src/combat.ts';
import { buildBvh, geometryTris, traceBvh } from '../src/render/bvh.ts';
import { buildMap } from '../src/render/mapmesh.ts';
import { buildYardMesh } from '../src/render/yardmesh.ts';
import { PLAYER_R, STAND_H } from '../src/consts.ts';
import { groundAt, type Box, type World } from '../src/world.ts';

type Tri = ReturnType<typeof geometryTris>[number];
export const TOL = 0.05;
type Vec = [number, number, number];

export function drawnTris(world: World): Tri[] {
  const m = world.id === 2 ? buildYardMesh(world) : buildMap(world);
  return [...geometryTris(m.dull), ...geometryTris(m.metal)];
}

function boxDist(b: Box, x: number, y: number, z: number): number {
  return Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1), Math.max(b.z0 - z, 0, z - b.z1));
}

// How far a point is from anything solid: the ground, or the nearest box, searched out to a little past the tolerance.
export function solidDistance(w: World, x: number, y: number, z: number, reach = 0.2): number {
  const g = groundAt(w, x, z);
  let best = y <= g ? 0 : y - g;
  if (best === 0) return 0;
  for (const b of w.query(x - reach, z - reach, x + reach, z + reach)) best = Math.min(best, boxDist(b, x, y, z));
  return best;
}

// A body could be standing with this point inside it: some floor lies under it, less than a body's height down.
export function reachable(w: World, x: number, y: number, z: number): boolean {
  let floor = groundAt(w, x, z);
  for (const b of w.query(x - PLAYER_R, z - PLAYER_R, x + PLAYER_R, z + PLAYER_R)) {
    if (b.x0 < x + PLAYER_R && b.x1 > x - PLAYER_R && b.z0 < z + PLAYER_R && b.z1 > z - PLAYER_R && b.y1 <= y + 0.05 && b.y1 > floor) floor = b.y1;
  }
  return y - floor < STAND_H + 0.05;
}

export interface Cluster { at: Vec; count: number; worst: number; area: number }

export function sampleTri(t: Tri, step: number): Vec[] {
  const edge = Math.max(...[[t.a, t.b], [t.b, t.c], [t.c, t.a]].map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])));
  const n = Math.max(1, Math.min(24, Math.ceil(edge / step)));
  const out: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; i + j <= n; j++) {
      const u = i / n;
      const v = j / n;
      out.push([0, 1, 2].map((k) => t.a[k] * (1 - u - v) + t.b[k] * u + t.c[k] * v) as Vec);
    }
  }
  return out;
}

function area(t: Tri): number {
  const e1 = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
  const e2 = [t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2]];
  return Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
}

function bucket(list: Map<string, Cluster>, p: Vec, d: number, a: number): void {
  const key = p.map((v) => Math.floor(v / 2)).join(',');
  const c = list.get(key) ?? { at: p, count: 0, worst: 0, area: 0 };
  c.count++;
  if (d >= c.worst) {
    c.worst = d;
    c.at = p;
  }
  c.area += a;
  list.set(key, c);
}

// Drawn faces that lie further than the tolerance from every solid: the places a body walks into something that looks solid.
export function drawnNotSolid(w: World, tris = drawnTris(w)): Cluster[] {
  const out = new Map<string, Cluster>();
  for (const t of tris) {
    let worst = 0;
    let at: Vec = t.a;
    for (const p of sampleTri(t, 0.3)) {
      const d = solidDistance(w, p[0], p[1], p[2], TOL + 0.01);
      if (d > worst && reachable(w, p[0], p[1], p[2])) {
        worst = d;
        at = p;
      }
    }
    if (worst > TOL) bucket(out, at, worst, area(t));
  }
  return [...out.values()].sort((p, q) => q.area - p.area);
}

// Solid faces with no drawn face within the tolerance of them: invisible walls and floors.
export function solidNotDrawn(w: World, tris = drawnTris(w)): Cluster[] {
  const bvh = buildBvh(tris);
  const out = new Map<string, Cluster>();
  const step = 0.4;
  const faces: Array<[Box, number, number]> = [];
  for (const b of w.boxes) if (!b.hidden) for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) faces.push([b, axis, side]);
  for (const [b, axis, side] of faces) {
    const lo = [b.x0, b.y0, b.z0];
    const hi = [b.x1, b.y1, b.z1];
    const a1 = (axis + 1) % 3;
    const a2 = (axis + 2) % 3;
    const plane = side < 0 ? lo[axis] : hi[axis];
    for (let u = lo[a1] + step / 2; u < hi[a1]; u += step) {
      for (let v = lo[a2] + step / 2; v < hi[a2]; v += step) {
        const p: Vec = [0, 0, 0];
        p[axis] = plane;
        p[a1] = u;
        p[a2] = v;
        const out0: Vec = [p[0], p[1], p[2]];
        out0[axis] += side * 0.02;
        if (solidDistance(w, out0[0], out0[1], out0[2], 0.05) === 0) continue;
        const o: Vec = [p[0], p[1], p[2]];
        o[axis] += side * (TOL + 0.01);
        const d: Vec = [0, 0, 0];
        d[axis] = -side;
        if (traceBvh(bvh, o, d, 2 * TOL + 0.02) === Infinity) bucket(out, p, 0, step * step);
      }
    }
  }
  return [...out.values()].sort((p, q) => q.area - p.area);
}

export { raycastWorld };
