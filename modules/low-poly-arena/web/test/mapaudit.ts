import { raycastWorld } from '../src/combat.ts';
import { buildBvh, geometryTris, traceBvh } from '../src/render/bvh.ts';
import { buildMap } from '../src/render/mapmesh.ts';
import { buildYardMesh } from '../src/render/yardmesh.ts';
import { MOVE_STEPS, PLAYER_R, SIM_DT, STAND_H } from '../src/consts.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';
import { groundAt, type Box, type World } from '../src/world.ts';

type Tri = ReturnType<typeof geometryTris>[number];
export const TOL = 0.05;
type Vec = [number, number, number];

// traceBvh answers the reach itself on a miss; this answers Infinity.
function traceHit(bvh: ReturnType<typeof buildBvh>, o: Vec, d: Vec, reach: number): number {
  const t = traceBvh(bvh, o, d, reach);
  return t >= reach ? Infinity : t;
}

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
  for (const b of w.boxes) if (!b.hidden && !b.open) for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) faces.push([b, axis, side]);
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
        if (solidDistance(w, out0[0], out0[1], out0[2], 0.05) === 0 || !reachable(w, out0[0], out0[1], out0[2])) continue;
        if (Math.abs(out0[0]) > w.half - 0.1 || Math.abs(out0[2]) > w.half - 0.1) continue;
        const o: Vec = [p[0], p[1], p[2]];
        o[axis] += side * (TOL + 0.01);
        const d: Vec = [0, 0, 0];
        d[axis] = -side;
        if (traceHit(bvh, o, d, 2 * TOL + 0.02) === Infinity) bucket(out, p, 0, step * step);
      }
    }
  }
  return [...out.values()].sort((p, q) => q.area - p.area);
}

export { raycastWorld };

export interface FaceSample { p: Vec; n: Vec; box: Box }

// Points on the outward faces of solid boxes that are open to the air, a little apart, with the face's normal.
export function faceSamples(w: World, step = 1.2): FaceSample[] {
  const out: FaceSample[] = [];
  for (const b of w.boxes) {
    if (b.ramp || b.hidden || b.y1 - b.y0 < 0.3) continue;
    for (const axis of [0, 2]) {
      for (const side of [-1, 1]) {
        const lo = [b.x0, b.y0, b.z0];
        const hi = [b.x1, b.y1, b.z1];
        const other = axis === 0 ? 2 : 0;
        const plane = side < 0 ? lo[axis] : hi[axis];
        const span = hi[other] - lo[other];
        const us = span < 1.2 ? [lo[other] + span / 2] : Array.from({ length: Math.max(1, Math.floor((span - 1) / step) + 1) }, (_, k) => lo[other] + 0.5 + k * step);
        const rise = hi[1] - lo[1];
        const vs = rise < 1.2 ? [lo[1] + rise / 2] : [lo[1] + 0.5, (lo[1] + hi[1]) / 2, hi[1] - 0.5];
        for (const u of us) {
          for (const v of vs) {
            const p: Vec = [0, v, 0];
            p[axis] = plane;
            p[other] = u;
            const n: Vec = [0, 0, 0];
            n[axis] = side;
            if (Math.abs(p[0]) > w.half || Math.abs(p[2]) > w.half) continue;
            const outside: Vec = [p[0] + n[0] * 0.05, p[1], p[2] + n[2] * 0.05];
            if (solidDistance(w, outside[0], outside[1], outside[2], 0.05) === 0) continue;
            out.push({ p, n, box: b });
          }
        }
      }
    }
  }
  return out;
}

export interface Disagree { p: Vec; solidT: number; drawnT: number }

// A shot fired at every face from three metres out: where the bullet and the picture stop at different places.
export function shotDisagreements(w: World, tris = drawnTris(w)): { tested: number; bad: Disagree[] } {
  const bvh = buildBvh(tris);
  const bad: Disagree[] = [];
  let tested = 0;
  // A railing is drawn as bars, so whether the picture is met there depends on the ray, and no shot stops on it.
  const bars = w.boxes.filter((b) => b.open);
  const atBars = (p: Vec): boolean => bars.some((b) => boxDist(b, p[0], p[1], p[2]) < 0.12);
  for (const f of faceSamples(w)) {
    if (f.box.open) continue;
    const o: Vec = [f.p[0] + f.n[0] * 3, f.p[1], f.p[2] + f.n[2] * 3];
    if (solidDistance(w, o[0], o[1], o[2], 0.05) === 0) continue;
    const d: Vec = [-f.n[0], 0, -f.n[2]];
    const ts = raycastWorld(w, o[0], o[1], o[2], d[0], d[1], d[2], 6)?.t ?? Infinity;
    const td = traceHit(bvh, o, d, 6);
    if (atBars([o[0] + d[0] * td, o[1], o[2] + d[2] * td])) continue;
    tested++;
    if (ts === Infinity && td === Infinity) continue;
    if (Math.abs(ts - td) > TOL) bad.push({ p: f.p, solidT: ts, drawnT: td });
  }
  return { tested, bad };
}

export type RunMode = 'sprint' | 'slide' | 'jump';

export interface Clip { p: Vec; mode: RunMode; clip: number }

// Runs a body at every sampled face from both sides, at sprint, slide and jump speed, and measures how far into the drawn surface it ends up.
export function walkIntoWalls(w: World, tris = drawnTris(w), step = 2.4): { runs: number; clips: Clip[] } {
  const bvh = buildBvh(tris);
  const clips: Clip[] = [];
  let runs = 0;
  const dt = SIM_DT / MOVE_STEPS;
  for (const f of faceSamples(w, step)) {
    const start: Vec = [f.p[0] + f.n[0] * 2.5, 0, f.p[2] + f.n[2] * 2.5];
    if (Math.abs(start[0]) > w.half - 1 || Math.abs(start[2]) > w.half - 1) continue;
    // Stand where the face's sample is, on whatever floor is under that spot.
    let floor = groundAt(w, start[0], start[2]);
    for (const b of w.query(start[0] - 0.4, start[2] - 0.4, start[0] + 0.4, start[2] + 0.4)) if (b.y1 <= f.p[1] + 0.05 && b.y1 > floor && b.x0 < start[0] + 0.36 && b.x1 > start[0] - 0.36 && b.z0 < start[2] + 0.36 && b.z1 > start[2] - 0.36) floor = b.y1;
    if (floor < f.box.y0 - 0.01 && floor < groundAt(w, f.p[0], f.p[2]) - 0.01) continue;
    if (f.p[1] - floor > 2.2 || f.p[1] < floor) continue;
    if (overlapping(w, start[0], floor + 0.02, start[2], STAND_H)) continue;
    const yaw = Math.atan2(f.n[0], f.n[2]);
    for (const mode of ['sprint', 'slide', 'jump'] as RunMode[]) {
      const b = newBody(start[0], floor, start[2]);
      for (let i = 0; i < 20; i++) stepBody(w, b, { fwd: 0, side: 0, yaw, jump: false, sprint: false, crouch: false }, dt);
      if (!b.onGround) continue;
      runs++;
      const total = Math.round(1.6 / dt);
      for (let i = 0; i < total; i++) {
        const t = i * dt;
        stepBody(w, b, { fwd: 1, side: 0, yaw, jump: mode === 'jump' && t > 0.5, sprint: true, crouch: mode === 'slide' && t > 0.45 && t < 0.7 }, dt);
      }
      let worst = 0;
      for (const h of [0.5, 1.0, 1.6]) {
        const d: Vec = [-f.n[0], 0, -f.n[2]];
        const t = traceHit(bvh, [b.x, b.y + h, b.z], d, 2);
        if (t !== Infinity) worst = Math.max(worst, PLAYER_R - t);
        const back = traceHit(bvh, [b.x, b.y + h, b.z], [f.n[0], 0, f.n[2]], 0.3);
        if (back !== Infinity && t === Infinity) worst = Math.max(worst, 0.3);
      }
      if (worst > TOL) clips.push({ p: f.p, mode, clip: worst });
    }
  }
  return { runs, clips };
}
