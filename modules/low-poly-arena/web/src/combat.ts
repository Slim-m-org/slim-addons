import { CROUCH_H, EYE_CROUCH, EYE_STAND, STAND_H } from './consts.ts';
import { dirFrom, mulberry32 } from './util.ts';
import type { World } from './world.ts';

export interface WeaponDef {
  name: string;
  damage: number;
  pellets: number;
  spreadDeg: number;
  interval: number;
  mag: number;
  reserve: number;
  reload: number;
  range: number;
  headMul: number;
  recoil: number;
  auto: boolean;
  // Vertical magnification steps when aiming; empty means the weapon cannot aim down sights.
  zoom: number[];
  // Extra aim error in degrees for a scoped weapon fired from the hip.
  hipDeg: number;
  // Slack added to a target's hitbox for network delay.
  pad: number;
}

export const WEAPONS: WeaponDef[] = [
  { name: 'VX-7 Rifle', damage: 14, pellets: 1, spreadDeg: 0.35, interval: 0.11, mag: 30, reserve: 150, reload: 1.7, range: 140, headMul: 2, recoil: 0.5, auto: true, zoom: [1.35], hipDeg: 0, pad: 0.3 },
  { name: 'Scatter', damage: 11, pellets: 8, spreadDeg: 4.2, interval: 0.85, mag: 6, reserve: 30, reload: 2.4, range: 45, headMul: 1, recoil: 2.2, auto: false, zoom: [], hipDeg: 0, pad: 0.3 },
  { name: 'Longbow Sniper', damage: 75, pellets: 1, spreadDeg: 0, interval: 1.25, mag: 5, reserve: 30, reload: 2.6, range: 400, headMul: 2, recoil: 2.6, auto: false, zoom: [4, 8], hipDeg: 4, pad: 0.08 },
];

export const SNIPER = 2;
// Claimed shot angles travel in these steps: a thousandth of a radian would miss by 20 cm at 200 m.
export const SHOT_ANGLE = 100000;

export const BODY_HALF = 0.38;
export const HEAD_R = 0.27;

export function eyeHeight(crouch: boolean): number {
  return crouch ? EYE_CROUCH : EYE_STAND;
}

export function bodyTop(crouch: boolean): number {
  return crouch ? CROUCH_H : STAND_H;
}

// Slab test: distance along the ray to the box, or Infinity.
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let tmin = 0;
  let tmax = Infinity;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const lo = [x0, y0, z0];
  const hi = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return Infinity;
    } else {
      let t1 = (lo[i] - o[i]) / d[i];
      let t2 = (hi[i] - o[i]) / d[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

export function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const lx = cx - ox;
  const ly = cy - oy;
  const lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  const r2 = r * r;
  if (d2 > r2) return Infinity;
  const thc = Math.sqrt(r2 - d2);
  const t = tca - thc;
  if (t >= 0) return t;
  return tca + thc >= 0 ? 0 : Infinity;
}

export interface RayHit { t: number; nx: number; ny: number; nz: number }

export function raycastWorld(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): RayHit | null {
  let best = maxT;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  if (w.terrain) {
    const t = w.terrain.raycast(ox, oy, oz, dx, dy, dz, maxT);
    if (t < best) {
      best = t;
      [nx, ny, nz] = w.terrain.normal(ox + dx * t, oz + dz * t);
    }
  } else if (dy < -1e-9 && oy > 0) {
    const t = -oy / dy;
    if (t < best) {
      best = t;
      ny = 1;
    }
  }
  for (const b of w.queryRay(ox, oz, dx, dz, best)) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
    if (t < best) {
      best = t;
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const e = 0.002;
      nx = Math.abs(px - b.x0) < e ? -1 : Math.abs(px - b.x1) < e ? 1 : 0;
      ny = Math.abs(py - b.y0) < e ? -1 : Math.abs(py - b.y1) < e ? 1 : 0;
      nz = Math.abs(pz - b.z0) < e ? -1 : Math.abs(pz - b.z1) < e ? 1 : 0;
    }
  }
  return best < maxT ? { t: best, nx, ny, nz } : null;
}

export function lineOfSight(w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  return raycastWorld(w, ax, ay, az, dx / len, dy / len, dz / len, len - 0.05) === null;
}

export interface Pose { x: number; y: number; z: number; crouch: boolean }

export interface EntityHit { t: number; head: boolean }

// Hit test against a standing or crouching player: head sphere first, then the body box.
export function rayEntity(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, p: Pose, pad: number): EntityHit | null {
  const top = bodyTop(p.crouch);
  const head = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + top - HEAD_R, p.z, HEAD_R + pad);
  const body = rayBox(ox, oy, oz, dx, dy, dz, p.x - BODY_HALF - pad, p.y - pad, p.z - BODY_HALF - pad, p.x + BODY_HALF + pad, p.y + top - HEAD_R * 1.4 + pad, p.z + BODY_HALF + pad);
  if (head === Infinity && body === Infinity) return null;
  return head <= body + 0.15 && head !== Infinity ? { t: head, head: true } : { t: body, head: false };
}

// Pellet directions come from the claimed seed, so host and shooter agree on them.
export function pelletDirs(yaw: number, pitch: number, seed: number, w: WeaponDef): Array<[number, number, number]> {
  const rnd = mulberry32(seed);
  const out: Array<[number, number, number]> = [];
  const spread = (w.spreadDeg * Math.PI) / 180;
  for (let i = 0; i < w.pellets; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    out.push(dirFrom(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r));
  }
  return out;
}

export function damageAt(w: WeaponDef, dist: number): number {
  if (w.pellets === 1) return w.damage;
  const f = dist <= 8 ? 1 : Math.max(0.25, 1 - (dist - 8) / 30);
  return w.damage * f;
}
