import { raycastWorld } from './combat.ts';
import { groundAt, type World } from './world.ts';

// Everything here uses only exact arithmetic and square roots, so every page that runs the same throw draws the same arc.
export const GRENADES_PER_LIFE = 2;
export const FUSE_MS = 3000;
export const THROW_SPEED = 17;
// What a claim may carry: the throw plus the thrower's own speed.
export const MAX_THROW_SPEED = 28;
export const THROW_GAP_MS = 700;
export const BLAST_R = 7.5;
export const BLAST_MAX = 130;
export const STEP_S = 1 / 60;
// The number shown for a grenade in a kill, outside every weapon number; on the wire it travels as weapon 15 with a flag.
export const GRENADE_KILL = 255;
/** The weapon number a grenade kill is sent as; older pages read it as their own grenade id. */
export const GRENADE_WIRE_W = 15;

const GRAVITY = 20;
const RADIUS = 0.11;
const SUBSTEPS = 4;
const BOUNCE = 0.42;
const SKID = 0.72;
const ROLL_DRAG = 5.5;
const DRAG = 0.06;
const REST_SPEED = 1.1;

// Whole numbers as they travel: centimetres, and centimetres per second.
export interface GrenadeThrow {
  n: number;
  o: [number, number, number];
  v: [number, number, number];
  fuse: number;
}

export interface Bounce { step: number; speed: number }

export interface Flight {
  // x, y, z of every step from the throw to the blast.
  pts: Float32Array;
  steps: number;
  bounces: Bounce[];
}

export const stepsOf = (fuseMs: number): number => Math.round((fuseMs * 60) / 1000);

export function fly(world: World, th: GrenadeThrow): Flight {
  const steps = stepsOf(th.fuse);
  const pts = new Float32Array((steps + 1) * 3);
  const bounces: Bounce[] = [];
  let x = th.o[0] / 100;
  let y = th.o[1] / 100;
  let z = th.o[2] / 100;
  let vx = th.v[0] / 100;
  let vy = th.v[1] / 100;
  let vz = th.v[2] / 100;
  let loudest = 0;
  const h = STEP_S / SUBSTEPS;
  // Turns the velocity against a surface with this normal: a bounce when it comes in hard, a roll when it comes in soft.
  const rebound = (nx: number, ny: number, nz: number): void => {
    const vn = vx * nx + vy * ny + vz * nz;
    if (vn >= 0) return;
    const soft = -vn < REST_SPEED;
    const keep = soft ? 1 - ROLL_DRAG * h : 1 - SKID * 0.3;
    const give = soft ? 0 : BOUNCE;
    const tx = vx - vn * nx;
    const ty = vy - vn * ny;
    const tz = vz - vn * nz;
    vx = tx * keep - vn * give * nx;
    vy = ty * keep - vn * give * ny;
    vz = tz * keep - vn * give * nz;
    loudest = Math.max(loudest, -vn);
  };
  pts.set([x, y, z], 0);
  for (let i = 1; i <= steps; i++) {
    loudest = 0;
    for (let k = 0; k < SUBSTEPS; k++) {
      const drag = 1 - DRAG * h;
      vx *= drag;
      vy = (vy - GRAVITY * h) * drag;
      vz *= drag;
      x += vx * h;
      y += vy * h;
      z += vz * h;
      const g = groundAt(world, x, z);
      if (y - RADIUS < g) {
        y = g + RADIUS;
        const n = world.terrain ? world.terrain.normal(x, z) : [0, 1, 0];
        rebound(n[0], n[1], n[2]);
      }
      for (const b of world.query(x - RADIUS, z - RADIUS, x + RADIUS, z + RADIUS)) {
        if (b.pane) continue;
        const cx = Math.max(b.x0, Math.min(b.x1, x));
        const cy = Math.max(b.y0, Math.min(b.y1, y));
        const cz = Math.max(b.z0, Math.min(b.z1, z));
        const dx = x - cx;
        const dy = y - cy;
        const dz = z - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= RADIUS * RADIUS) continue;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          x = cx + (dx / d) * RADIUS;
          y = cy + (dy / d) * RADIUS;
          z = cz + (dz / d) * RADIUS;
          rebound(dx / d, dy / d, dz / d);
          continue;
        }
        // The centre is inside the box: leave by the nearest face.
        const faces = [x - b.x0, b.x1 - x, y - b.y0, b.y1 - y, z - b.z0, b.z1 - z];
        let f = 0;
        for (let j = 1; j < 6; j++) if (faces[j] < faces[f]) f = j;
        if (f === 0) x = b.x0 - RADIUS;
        else if (f === 1) x = b.x1 + RADIUS;
        else if (f === 2) y = b.y0 - RADIUS;
        else if (f === 3) y = b.y1 + RADIUS;
        else if (f === 4) z = b.z0 - RADIUS;
        else z = b.z1 + RADIUS;
        rebound(f === 0 ? -1 : f === 1 ? 1 : 0, f === 2 ? -1 : f === 3 ? 1 : 0, f === 4 ? -1 : f === 5 ? 1 : 0);
      }
    }
    if (loudest > 2) bounces.push({ step: i, speed: loudest });
    pts[i * 3] = x;
    pts[i * 3 + 1] = y;
    pts[i * 3 + 2] = z;
  }
  return { pts, steps, bounces };
}

export function flightAt(f: Flight, ageSec: number, out: [number, number, number]): [number, number, number] {
  const u = Math.max(0, Math.min(f.steps, ageSec / STEP_S));
  const i = Math.min(f.steps - 1, Math.floor(u));
  if (f.steps === 0) {
    out[0] = f.pts[0];
    out[1] = f.pts[1];
    out[2] = f.pts[2];
    return out;
  }
  const k = u - i;
  for (let a = 0; a < 3; a++) out[a] = f.pts[i * 3 + a] + (f.pts[(i + 1) * 3 + a] - f.pts[i * 3 + a]) * k;
  return out;
}

export function blastAt(f: Flight): [number, number, number] {
  return [f.pts[f.steps * 3], f.pts[f.steps * 3 + 1], f.pts[f.steps * 3 + 2]];
}

// Damage at a distance from the blast, for somebody it can fully see.
export function blastDamage(dist: number): number {
  if (dist >= BLAST_R) return 0;
  const k = 1 - dist / BLAST_R;
  return BLAST_MAX * k * Math.sqrt(k);
}

// Which of a body's points the blast can see: feet, chest and head.
export function exposure(world: World, bx: number, by: number, bz: number, x: number, y: number, z: number, crouch: boolean): number {
  const heights = crouch ? [0.2, 0.65, 1.05] : [0.25, 0.95, 1.55];
  let seen = 0;
  for (const h of heights) {
    const dx = x - bx;
    const dy = y + h - by;
    const dz = z - bz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-6 || raycastWorld(world, bx, by, bz, dx / len, dy / len, dz / len, len - 0.05) === null) seen++;
  }
  return seen / heights.length;
}

// A throw that lands near a spot: the bots' lob. Picks the angle and speed whose flight ends closest.
export function lobTo(world: World, from: [number, number, number], to: [number, number, number], n: number): GrenadeThrow | null {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const flat = Math.sqrt(dx * dx + dz * dz);
  if (flat < 2) return null;
  const ux = dx / flat;
  const uz = dz / flat;
  let best: GrenadeThrow | null = null;
  let bestErr = 4.5;
  for (const pitch of [0.2, 0.4, 0.6, 0.8, 1.0, 1.2]) {
    for (const speed of [9, 12, 15, 18, 21]) {
      const c = Math.cos(pitch) * speed;
      const th: GrenadeThrow = { n, o: [Math.round(from[0] * 100), Math.round(from[1] * 100), Math.round(from[2] * 100)], v: [Math.round(ux * c * 100), Math.round(Math.sin(pitch) * speed * 100), Math.round(uz * c * 100)], fuse: 2200 };
      const end = blastAt(fly(world, th));
      const err = Math.sqrt((end[0] - to[0]) ** 2 + (end[2] - to[2]) ** 2) + Math.abs(end[1] - to[1]) * 0.5;
      if (err < bestErr) {
        bestErr = err;
        best = th;
      }
    }
  }
  return best;
}
