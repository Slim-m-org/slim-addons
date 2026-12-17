import { rayBox } from '../rays.ts';

// The three things the storm has put together. The boxes below are both what is drawn (render/foemesh.ts) and what a shot is tested
// against, and test/foes.test.ts compares the two. Limbs are drawn but are thin wire and carry no hit.

export const KIND_COMMON = 0;
export const KIND_SKITTER = 1;
export const KIND_BRUTE = 2;
export const KIND_CASTER = 3;
export const KIND_BOSS = 4;
export const KIND_NAMES = ['Hoarling', 'Skitter', 'Cairnback', 'Sleetcaster', 'Old Winter'];

export const ST_WALK = 0;
export const ST_TEAR = 1;
export const ST_CLIMB = 2;
export const ST_CHASE = 3;
export const ST_WINDUP = 4;
export const ST_STRIKE = 5;
export const ST_DYING = 6;
// A telegraphed attack: which one is in `ph` on the wire (the lane shot of a Sleetcaster, the slam and the call of Old Winter).
export const ST_CAST = 7;
export const CAST_LANE = 0;
export const CAST_SLAM = 1;
export const CAST_CALL = 2;

export interface FoePart {
  // x0 y0 z0 x1 y1 z1 in the foe's own frame, which faces -z with its feet at y 0.
  box: [number, number, number, number, number, number];
  color: number;
  // What a hit here does to the damage, and whether it counts as a head shot.
  mul: number;
  weak?: boolean;
  head?: boolean;
  glow?: boolean;
}

export interface FoeLimb { from: [number, number, number]; to: [number, number, number]; r0: number; r1: number; color: number; kind: 'leg' | 'arm' | 'foot' }

export interface FoeSpec {
  name: string;
  parts: FoePart[];
  limbs: FoeLimb[];
  // The height the body leans about.
  pivot: number;
  hp: number;
  // A share of the player's walking speed.
  speed: number;
  reach: number;
  windup: number;
  recover: number;
  damage: number;
  tear: number;
  height: number;
  kill: number;
}

const ICE = 0x9fd3e8;
const ICE_HI = 0xbfe4f2;
const IRON = 0x3a4047;
const WIRE = 0x6e7782;
const AMBER = 0xffb347;

const COMMON: FoePart[] = [
  { box: [-0.26, 0.72, -0.17, 0.26, 0.9, 0.17], color: IRON, mul: 1 },
  { box: [-0.34, 0.9, -0.21, 0.34, 1.5, 0.21], color: ICE, mul: 1 },
  { box: [-0.46, 1.28, -0.15, -0.34, 1.48, 0.15], color: WIRE, mul: 1 },
  { box: [0.34, 1.28, -0.15, 0.46, 1.48, 0.15], color: WIRE, mul: 1 },
  { box: [-0.2, 0.98, 0.21, 0.2, 1.42, 0.38], color: 0x4b5a2a, mul: 1 },
  { box: [-0.08, 1.5, -0.08, 0.08, 1.58, 0.08], color: IRON, mul: 1 },
  { box: [-0.19, 1.58, -0.19, 0.19, 1.84, 0.17], color: ICE_HI, mul: 1.5, head: true },
  { box: [-0.09, 1.66, -0.24, 0.09, 1.77, -0.19], color: AMBER, mul: 2.5, weak: true, glow: true },
];

const SKITTER: FoePart[] = [
  { box: [-0.2, 0.42, -0.3, 0.2, 0.75, 0.28], color: 0x7fa6b8, mul: 1 },
  { box: [-0.14, 0.5, 0.28, 0.14, 0.72, 0.46], color: IRON, mul: 1 },
  { box: [-0.13, 0.55, -0.5, 0.13, 0.8, -0.3], color: 0xc9e9f4, mul: 1.5, head: true },
  { box: [-0.06, 0.62, -0.55, 0.06, 0.72, -0.5], color: AMBER, mul: 2.5, weak: true, glow: true },
];

const BRUTE: FoePart[] = [
  { box: [-0.5, 0.12, -0.4, 0.5, 0.95, 0.4], color: 0x6a7078, mul: 0.55 },
  { box: [-0.62, 0.95, -0.44, 0.62, 1.75, 0.44], color: 0x8aa3b0, mul: 0.6 },
  { box: [-0.78, 1.45, -0.34, -0.62, 1.85, 0.34], color: 0x59626b, mul: 0.5 },
  { box: [0.62, 1.45, -0.34, 0.78, 1.85, 0.34], color: 0x59626b, mul: 0.5 },
  { box: [-0.78, 0.75, -0.26, -0.62, 1.45, 0.26], color: 0x6b8796, mul: 0.7 },
  { box: [0.62, 0.75, -0.26, 0.78, 1.45, 0.26], color: 0x6b8796, mul: 0.7 },
  { box: [-0.22, 1.78, -0.26, 0.22, 2.08, 0.2], color: 0x8fb6c6, mul: 1.5, head: true },
  { box: [-0.14, 1.9, -0.3, 0.14, 1.97, -0.26], color: AMBER, mul: 2, weak: true, glow: true },
  { box: [-0.34, 1.05, 0.44, 0.34, 1.55, 0.58], color: 0xff8a2a, mul: 2.5, weak: true, glow: true },
];

const CYAN = 0x7fe9ff;
const EMBER = 0xff5a2a;

const CASTER: FoePart[] = [
  { box: [-0.22, 0.0, -0.16, 0.22, 0.9, 0.16], color: 0x2f4457, mul: 0.9 },
  { box: [-0.3, 0.9, -0.2, 0.3, 1.5, 0.2], color: 0x3d6a86, mul: 1 },
  { box: [-0.42, 1.2, -0.12, -0.3, 1.5, 0.12], color: 0x5b7f96, mul: 1 },
  { box: [0.3, 1.2, -0.12, 0.42, 1.5, 0.12], color: 0x5b7f96, mul: 1 },
  { box: [-0.2, 1.5, -0.2, 0.2, 1.88, 0.18], color: 0xcfeaf6, mul: 1.5, head: true },
  { box: [-0.13, 1.6, -0.25, 0.13, 1.76, -0.2], color: CYAN, mul: 2.5, weak: true, glow: true },
  { box: [0.5, 0.2, -0.43, 0.56, 2.3, -0.37], color: 0x59626b, mul: 1 },
  { box: [0.46, 2.3, -0.47, 0.6, 2.46, -0.33], color: CYAN, mul: 1, glow: true },
];

const BOSS: FoePart[] = [
  { box: [-0.56, 0, -0.42, 0.56, 1.12, 0.42], color: 0x4b5964, mul: 0.65 },
  { box: [-0.77, 1.12, -0.49, 0.77, 2.03, 0.49], color: 0x7c97a8, mul: 0.7 },
  { box: [-1.085, 1.54, -0.35, -0.77, 2.17, 0.35], color: 0x9fd3e8, mul: 0.5 },
  { box: [0.77, 1.54, -0.35, 1.085, 2.17, 0.35], color: 0x9fd3e8, mul: 0.5 },
  { box: [-0.98, 0.63, -0.28, -0.77, 1.54, 0.28], color: 0x5b7381, mul: 0.6 },
  { box: [0.77, 0.63, -0.28, 0.98, 1.54, 0.28], color: 0x5b7381, mul: 0.6 },
  { box: [-0.28, 2.03, -0.28, 0.28, 2.45, 0.238], color: 0xcfeaf6, mul: 1.5, head: true },
  { box: [-0.14, 2.464, -0.14, -0.056, 2.87, -0.056], color: 0xbfe4f2, mul: 1 },
  { box: [0.056, 2.464, -0.14, 0.14, 2.8, -0.056], color: 0xbfe4f2, mul: 1 },
  { box: [-0.196, 2.17, -0.322, 0.196, 2.296, -0.28], color: EMBER, mul: 2, weak: true, glow: true },
  { box: [-0.35, 1.33, -0.532, 0.35, 1.82, -0.49], color: EMBER, mul: 2.2, weak: true, glow: true },
  { box: [-0.35, 1.33, 0.49, 0.35, 1.82, 0.532], color: EMBER, mul: 2.2, weak: true, glow: true },
];

const leg = (x: number, hipY: number, r: number, color = WIRE): FoeLimb => ({ from: [x, hipY, 0], to: [x, 0.02, 0], r0: r, r1: r * 0.55, color, kind: 'leg' });
const arm = (x: number, shoulderY: number, len: number, r: number): FoeLimb => ({ from: [x, shoulderY, 0], to: [x * 1.05, shoulderY - len, -0.04], r0: r, r1: r * 0.7, color: WIRE, kind: 'arm' });
const spider = (sx: number, sz: number): FoeLimb => ({ from: [sx * 0.17, 0.5, sz * 0.2], to: [sx * 0.5, 0.02, sz * 0.38], r0: 0.025, r1: 0.012, color: WIRE, kind: 'leg' });

export const FOES: FoeSpec[] = [
  {
    name: KIND_NAMES[0], parts: COMMON, pivot: 0.85, hp: 70, speed: 0.4, reach: 1.7, windup: 0.6, recover: 0.8, damage: 14, tear: 2.2, height: 1.85, kill: 60,
    limbs: [leg(-0.15, 0.78, 0.035), leg(0.15, 0.78, 0.035), arm(-0.4, 1.4, 0.8, 0.04), arm(0.4, 1.4, 0.8, 0.04)],
  },
  {
    name: KIND_NAMES[1], parts: SKITTER, pivot: 0.5, hp: 32, speed: 0.9, reach: 1.4, windup: 0.3, recover: 0.5, damage: 10, tear: 1.4, height: 0.8, kill: 40,
    limbs: [spider(-1, -1), spider(1, -1), spider(-1, 1), spider(1, 1)],
  },
  {
    name: KIND_NAMES[2], parts: BRUTE, pivot: 1, hp: 340, speed: 0.3, reach: 2.2, windup: 0.9, recover: 1.1, damage: 38, tear: 1.3, height: 2.1, kill: 150,
    limbs: [{ from: [-0.28, 0.14, 0], to: [-0.28, 0.0, 0], r0: 0.2, r1: 0.22, color: 0x4a5058, kind: 'foot' }, { from: [0.28, 0.14, 0], to: [0.28, 0.0, 0], r0: 0.2, r1: 0.22, color: 0x4a5058, kind: 'foot' }],
  },
  {
    name: KIND_NAMES[3], parts: CASTER, pivot: 0.9, hp: 55, speed: 0.38, reach: 1.6, windup: 1.2, recover: 1.0, damage: 24, tear: 2.4, height: 2.4, kill: 110,
    limbs: [leg(-0.12, 0.9, 0.03, 0x4a6275), leg(0.12, 0.9, 0.03, 0x4a6275)],
  },
  {
    name: KIND_NAMES[4], parts: BOSS, pivot: 1.05, hp: 1500, speed: 0.28, reach: 2.7, windup: 0.9, recover: 1.0, damage: 46, tear: 1.0, height: 2.9, kill: 1500,
    limbs: [{ from: [-0.35, 0.56, 0], to: [-0.35, 0.0, 0], r0: 0.21, r1: 0.24, color: 0x3a4047, kind: 'foot' }, { from: [0.35, 0.56, 0], to: [0.35, 0.0, 0], r0: 0.21, r1: 0.24, color: 0x3a4047, kind: 'foot' }],
  },
];

// The body leans about its hips: back as it winds up, hard forward as it strikes, and a little forward while it climbs.
export function tiltOf(state: number): number {
  return state === ST_WINDUP ? 0.42 : state === ST_CAST ? 0.3 : state === ST_STRIKE ? -0.55 : state === ST_CLIMB ? -0.3 : state === ST_TEAR ? -0.12 : 0;
}

export interface FoePose { x: number; y: number; z: number; yaw: number; state: number }
export interface FoeHit { t: number; head: boolean; mul: number }

// The distance along a ray to the first part of a foe it touches. Nothing is added around the parts.
export function rayFoe(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, kind: number, p: FoePose): FoeHit | null {
  const spec = FOES[kind];
  const rx = ox - p.x;
  const ry = oy - p.y;
  const rz = oz - p.z;
  const cy = spec.height > 2.5 ? 1.5 : 1;
  const along = -(rx * dx + (ry - cy) * dy + rz * dz);
  const off = rx * rx + (ry - cy) ** 2 + rz * rz - along * along;
  if (off > (spec.height > 2.5 ? 6 : 3.2)) return null;
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const a = tiltOf(p.state);
  const ca = Math.cos(-a);
  const sa = Math.sin(-a);
  const ly = ry - spec.pivot;
  const o = [c * rx - s * rz, ca * ly - sa * (s * rx + c * rz) + spec.pivot, sa * ly + ca * (s * rx + c * rz)];
  const dl = [c * dx - s * dz, dy, s * dx + c * dz];
  const d = [dl[0], ca * dl[1] - sa * dl[2], sa * dl[1] + ca * dl[2]];
  let best: FoePart | null = null;
  let bt = Infinity;
  for (const part of spec.parts) {
    const b = part.box;
    const t = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], b[0], b[1], b[2], b[3], b[4], b[5]);
    if (t < bt) {
      bt = t;
      best = part;
    }
  }
  return best ? { t: bt, head: best.head === true || best.weak === true, mul: best.mul } : null;
}

export interface Growth { hp: number; speed: number }

// What a foe is worth at a given wave and head count: more health with the wave and a little with each extra player, and quicker as it goes on.
export function growth(kind: number, wave: number, players: number): Growth {
  const spec = FOES[kind];
  const w = wave - 1;
  const crowd = 1 + (kind === KIND_BOSS ? 0.3 : 0.12) * (players - 1);
  const rise = kind === KIND_BOSS ? 0.75 + 0.1 * wave : w <= 8 ? 1 + 0.1 * w + 0.01 * w * w : 2.44 + 0.07 * (w - 8);
  const speed = Math.min(1.15, spec.speed * (1 + Math.min(0.45, 0.05 * w)) * (1 + 0.03 * (players - 1)));
  return { hp: Math.round(spec.hp * rise * crowd), speed };
}
