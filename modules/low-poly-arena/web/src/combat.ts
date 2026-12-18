import { EYE_CROUCH, EYE_STAND, SPRINT } from './consts.ts';
import { rayBox } from './rays.ts';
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
  // Degrees the view climbs per shot, how much that grows through a burst, and how far it wanders sideways.
  kick: number;
  climb: number;
  sway: number;
  auto: boolean;
  // Vertical magnification steps when aiming; empty means the weapon cannot aim down sights.
  zoom: number[];
  // Extra aim error in degrees for a scoped weapon fired from the hip.
  hipDeg: number;
  // Extra aim error in degrees at a full run, and the same again in the air.
  moveDeg: number;
  // A blade: it needs no ammo and only reaches as far as `range`.
  melee?: boolean;
  // For a blow: the half angle, in degrees, of the cone in front of the swinger that it can land in.
  arc?: number;
}

export const WEAPONS: WeaponDef[] = [
  { name: 'VX-7 Rifle', damage: 14, pellets: 1, spreadDeg: 0.12, interval: 0.11, mag: 30, reserve: 150, reload: 1.7, range: 140, headMul: 2, kick: 0.42, climb: 0.05, sway: 0.3, auto: true, zoom: [1.35], hipDeg: 0.35, moveDeg: 1.1 },
  { name: 'Scatter', damage: 12, pellets: 12, spreadDeg: 2, interval: 0.7, mag: 8, reserve: 40, reload: 2.1, range: 40, headMul: 1.3, kick: 4.2, climb: 0, sway: 0.5, auto: false, zoom: [1.15], hipDeg: 0.3, moveDeg: 0.6 },
  { name: 'Longbow Sniper', damage: 75, pellets: 1, spreadDeg: 0, interval: 1.25, mag: 5, reserve: 30, reload: 2.6, range: 400, headMul: 2, kick: 4.2, climb: 0, sway: 0.5, auto: false, zoom: [4, 8], hipDeg: 4, moveDeg: 2 },
  { name: 'Tern Pistol', damage: 22, pellets: 1, spreadDeg: 0.15, interval: 0.2, mag: 12, reserve: 72, reload: 1.3, range: 90, headMul: 2, kick: 1.15, climb: 0.1, sway: 0.35, auto: false, zoom: [1.2], hipDeg: 0.5, moveDeg: 0.9 },
  { name: 'Wasp SMG', damage: 9, pellets: 1, spreadDeg: 0.5, interval: 0.065, mag: 32, reserve: 192, reload: 1.6, range: 60, headMul: 1.7, kick: 0.3, climb: 0.04, sway: 0.5, auto: true, zoom: [1.2], hipDeg: 0.8, moveDeg: 0.7 },
  { name: 'Heron Marksman', damage: 38, pellets: 1, spreadDeg: 0.03, interval: 0.32, mag: 10, reserve: 60, reload: 2, range: 220, headMul: 2, kick: 1.9, climb: 0, sway: 0.4, auto: false, zoom: [2.2], hipDeg: 2, moveDeg: 1.6 },
  { name: 'Bulwark LMG', damage: 17, pellets: 1, spreadDeg: 0.5, interval: 0.14, mag: 80, reserve: 240, reload: 4.2, range: 110, headMul: 1.5, kick: 0.55, climb: 0.09, sway: 0.7, auto: true, zoom: [1.2], hipDeg: 1.2, moveDeg: 2 },
  { name: 'Kestrel Blade', damage: 60, pellets: 1, spreadDeg: 0, interval: 0.45, mag: 1, reserve: 0, reload: 0, range: 2.7, headMul: 1, kick: 2.2, climb: 0, sway: 0.5, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 46 },
  // Fired by a sentry; no player can hold it.
  { name: 'Sentry', damage: 7, pellets: 1, spreadDeg: 1.1, interval: 0.2, mag: 1, reserve: 0, reload: 0, range: 45, headMul: 1, kick: 0, climb: 0, sway: 0, auto: true, zoom: [], hipDeg: 0, moveDeg: 0 },
  // The quick strike on its own key, available whatever is in hand. Never carried: only its shots exist.
  { name: 'Strike', damage: 55, pellets: 1, spreadDeg: 0, interval: 0.6, mag: 1, reserve: 0, reload: 0, range: 2.5, headMul: 1, kick: 0, climb: 0, sway: 0, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 38 },
  // The blade's heavy thrust on the aim button: slower, a little longer, and it kills.
  { name: 'Blade Stab', damage: 150, pellets: 1, spreadDeg: 0, interval: 0.95, mag: 1, reserve: 0, reload: 0, range: 3, headMul: 1, kick: 0, climb: 0, sway: 0, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 40 },
];

export const SNIPER = 2;
export const PISTOL = 3;
export const SMG = 4;
export const MARKSMAN = 5;
export const LMG = 6;
export const BLADE = 7;
export const SENTRY_GUN = 8;
export const MELEE = 9;
export const STAB = 10;
// Claimed shot angles travel in these steps: a thousandth of a radian would miss by 20 cm at 200 m.
export const SHOT_ANGLE = 100000;

export function eyeHeight(crouch: boolean): number {
  return crouch ? EYE_CROUCH : EYE_STAND;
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
    if (b.open) continue;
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

// Pellets sit in a pattern, a centre pellet then rings, turned and nudged a little by the claimed seed so host and shooter agree on it.
export function pelletDirs(yaw: number, pitch: number, seed: number, w: WeaponDef): Array<[number, number, number]> {
  const rnd = mulberry32(seed);
  const out: Array<[number, number, number]> = [];
  const spread = (w.spreadDeg * Math.PI) / 180;
  if (w.pellets === 1) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    return [dirFrom(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r)];
  }
  const inner = Math.min(5, w.pellets - 1);
  const turn = rnd() * Math.PI * 2;
  for (let i = 0; i < w.pellets; i++) {
    if (i === 0) {
      out.push(dirFrom(yaw, pitch));
      continue;
    }
    const ring = i <= inner ? 0 : 1;
    const count = ring === 0 ? inner : w.pellets - 1 - inner;
    const k = ring === 0 ? i - 1 : i - 1 - inner;
    const step = (Math.PI * 2) / count;
    const a = turn * (ring + 1) + k * step + (rnd() - 0.5) * step * 0.4;
    const r = spread * (ring === 0 ? 0.5 : 1) * (0.9 + rnd() * 0.2);
    out.push(dirFrom(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r));
  }
  return out;
}

// How far from the crosshair a shot may land, in degrees, before the weapon's own spread. The crosshair draws the same number.
export function looseness(w: WeaponDef, aim: number, speed: number, onGround: boolean): number {
  const hip = w.hipDeg * (onGround ? 1 - aim : 1);
  const move = w.moveDeg * (Math.min(1, speed / SPRINT) * (1 - 0.7 * aim) + (onGround ? 0 : 1));
  return hip + move;
}

// A swing lands on whatever is near the line of sight, so it is tested along a small cross of rays and counted once.
const STRIKE_SPREAD = 0.1;

export function strikeDirs(yaw: number, pitch: number): Array<[number, number, number]> {
  return [[0, 0], [STRIKE_SPREAD, 0], [-STRIKE_SPREAD, 0], [0, STRIKE_SPREAD], [0, -STRIKE_SPREAD]].map(([dy, dp]) => dirFrom(yaw + dy, pitch + dp));
}

// A blast keeps its full punch to `FULL_M`, then loses it quickly: two shots by 14 m, nothing worth firing past 25 m.
const FULL_M = 6;
const NEAR_M = 14;
const FAR_M = 25;

export function damageAt(w: WeaponDef, dist: number): number {
  if (w.pellets === 1) return w.damage;
  if (dist <= FULL_M) return w.damage;
  const f = dist <= NEAR_M ? 1 - (0.1 * (dist - FULL_M)) / (NEAR_M - FULL_M) : Math.max(0.05, 0.9 - (0.85 * (dist - NEAR_M)) / (FAR_M - NEAR_M));
  return w.damage * f;
}
