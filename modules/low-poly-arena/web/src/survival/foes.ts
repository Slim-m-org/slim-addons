import { rayBox } from '../rays.ts';
import { BLISTER, BOSS, BRUTE, CASTER, COMMON, CRAWLER, LIMBS, SKITTER, WAILER } from './foemodels.ts';

// The three things the storm has put together. The boxes below are both what is drawn (render/foemesh.ts) and what a shot is tested
// against, and test/foes.test.ts compares the two. Limbs are drawn but are thin wire and carry no hit.

export const KIND_COMMON = 0;
export const KIND_SKITTER = 1;
export const KIND_BRUTE = 2;
export const KIND_CASTER = 3;
export const KIND_BOSS = 4;
export const KIND_WAILER = 5;
export const KIND_BLISTER = 6;
export const KIND_CRAWLER = 7;
export const KIND_NAMES = ['Hoarling', 'Skitter', 'Cairnback', 'Sleetcaster', 'Old Winter', 'Wailer', 'Blister', 'Rimecrawler'];

export const ST_WALK = 0;
export const ST_TEAR = 1;
export const ST_CLIMB = 2;
export const ST_CHASE = 3;
export const ST_WINDUP = 4;
export const ST_STRIKE = 5;
export const ST_DYING = 6;
// A telegraphed attack: which one is in `ph` on the wire (a Sleetcaster's lane, Old Winter's slam and call, a rush, a Wailer's cry).
export const ST_CAST = 7;
export const CAST_LANE = 0;
export const CAST_SLAM = 1;
export const CAST_CALL = 2;
export const CAST_RUSH = 3;
export const CAST_WAIL = 4;
// Hurt badly and reeling, a Cairnback that ran into a wall, a Rimecrawler on the outside wall, and one dropping in through the roof.
export const ST_STAGGER = 8;
export const ST_CHARGE = 9;
export const ST_SCALE = 10;
export const ST_DROP = 11;
export const ST_STUN = 12;
// Clawing up out of the ground: it cannot hurt anybody yet, can be shot, and goes on as its `was` state once it is out.
export const ST_RISE = 13;
// Seconds from the first hand to standing on the ground.
export const RISE_S = 3.4;

export interface FoePart {
  // x0 y0 z0 x1 y1 z1 in the foe's own frame, which faces -z with its feet at y 0.
  box: [number, number, number, number, number, number];
  color: number;
  // What a hit here does to the damage, and whether it counts as a head shot.
  mul: number;
  weak?: boolean;
  head?: boolean;
  glow?: boolean;
  // Drawn as its own piece that swings about a pivot of the spec: the head, or an arm.
  joint?: 'head' | 'armL' | 'armR';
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
  // Where the head and the arms turn, and how much a hit rocks it (a heavy one hardly moves).
  pivots: { head: [number, number, number]; armL: [number, number, number]; armR: [number, number, number] };
  flinch: number;
}

const pv = (hy: number, sy: number, sx: number): FoeSpec['pivots'] => ({ head: [0, hy, 0], armL: [-sx, sy, 0], armR: [sx, sy, 0] });

const spec = (name: string, parts: FoePart[], limbs: FoeLimb[], v: Omit<FoeSpec, 'name' | 'parts' | 'limbs'>): FoeSpec => ({ name, parts, limbs, ...v });

export const FOES: FoeSpec[] = [
  spec(KIND_NAMES[0], COMMON, LIMBS[0], { pivot: 0.85, hp: 70, speed: 0.4, reach: 1.7, windup: 0.6, recover: 0.8, damage: 14, tear: 2.2, height: 1.85, kill: 60, pivots: pv(1.52, 1.42, 0.4), flinch: 1 }),
  spec(KIND_NAMES[1], SKITTER, LIMBS[1], { pivot: 0.5, hp: 32, speed: 0.9, reach: 1.4, windup: 0.3, recover: 0.5, damage: 10, tear: 1.4, height: 0.7, kill: 40, pivots: pv(0.62, 0.6, 0.2), flinch: 1.4 }),
  spec(KIND_NAMES[2], BRUTE, LIMBS[2], { pivot: 1, hp: 300, speed: 0.3, reach: 2.2, windup: 0.9, recover: 1.1, damage: 30, tear: 1.3, height: 2.1, kill: 150, pivots: pv(1.8, 1.7, 0.7), flinch: 0.25 }),
  spec(KIND_NAMES[3], CASTER, LIMBS[3], { pivot: 0.9, hp: 55, speed: 0.38, reach: 1.6, windup: 1.2, recover: 1.0, damage: 24, tear: 2.4, height: 2.1, kill: 110, pivots: pv(1.52, 1.45, 0.36), flinch: 0.9 }),
  spec(KIND_NAMES[4], BOSS, LIMBS[4], { pivot: 1.05, hp: 1100, speed: 0.28, reach: 2.7, windup: 0.9, recover: 1.0, damage: 40, tear: 1.0, height: 2.7, kill: 1500, pivots: pv(2.05, 2.1, 0.9), flinch: 0.1 }),
  spec(KIND_NAMES[5], WAILER, LIMBS[5], { pivot: 0.9, hp: 45, speed: 0.36, reach: 1.5, windup: 1.0, recover: 1.0, damage: 12, tear: 3, height: 3.3, kill: 120, pivots: pv(1.65, 1.55, 0.34), flinch: 1.2 }),
  spec(KIND_NAMES[6], BLISTER, LIMBS[6], { pivot: 0.8, hp: 120, speed: 0.3, reach: 1.8, windup: 0.9, recover: 1.0, damage: 30, tear: 1.5, height: 2.0, kill: 90, pivots: pv(1.5, 1.25, 0.7), flinch: 0.6 }),
  spec(KIND_NAMES[7], CRAWLER, LIMBS[7], { pivot: 0.5, hp: 50, speed: 0.75, reach: 1.5, windup: 0.4, recover: 0.5, damage: 12, tear: 0, height: 0.7, kill: 70, pivots: pv(0.65, 0.55, 0.3), flinch: 1.2 }),
];

// The body leans about its hips: back as it winds up, hard forward as it strikes, and a little forward while it climbs.
const TILT = new Map<number, number>([[ST_WINDUP, 0.42], [ST_CAST, 0.3], [ST_STRIKE, -0.55], [ST_CLIMB, -0.3], [ST_TEAR, -0.12], [ST_STAGGER, 0.35], [ST_CHARGE, -0.4], [ST_STUN, -0.8], [ST_RISE, -0.3], [ST_WALK, -0.06], [ST_CHASE, -0.06]]);
export const tiltOf = (state: number): number => TILT.get(state) ?? 0;

// How far through its rise a foe is, from 0 to 1, by the time it has been rising.
export const riseOf = (t: number): number => Math.min(1, Math.max(0, t / RISE_S));
// How deep the body is still buried: all of it at the start, none once it is out; hands and head come last.
export const sinkOf = (kind: number, rise: number): number => FOES[kind].height * 0.95 * (1 - rise * rise * (3 - 2 * rise));

// `rise` is how far through its rise a foe in that state is, and is left out for one that is not rising.
export interface FoePose { x: number; y: number; z: number; yaw: number; state: number; rise?: number }
export interface FoeHit { t: number; head: boolean; mul: number }

// A ray taken into a foe's own frame, where it faces -z with its feet at y 0 and leans as its state does; null when it passes too far off to touch.
export function foeFrame(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, kind: number, p: FoePose): { o: number[]; d: number[] } | null {
  const spec = FOES[kind];
  const rx = ox - p.x;
  const ry = oy - p.y + (p.state === ST_RISE ? sinkOf(kind, p.rise ?? 1) : 0);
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
  return { o, d: [dl[0], ca * dl[1] - sa * dl[2], sa * dl[1] + ca * dl[2]] };
}

// The distance along a ray to the first part of a foe it touches. Nothing is added around the parts: this is the drawn body, and what a shot really uses is in foehit.ts.
export function rayFoe(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, kind: number, p: FoePose): FoeHit | null {
  const f = foeFrame(ox, oy, oz, dx, dy, dz, kind, p);
  if (!f) return null;
  let best: FoePart | null = null;
  let bt = Infinity;
  for (const part of FOES[kind].parts) {
    const b = part.box;
    const t = rayBox(f.o[0], f.o[1], f.o[2], f.d[0], f.d[1], f.d[2], b[0], b[1], b[2], b[3], b[4], b[5]);
    if (t < bt) {
      bt = t;
      best = part;
    }
  }
  return best ? { t: bt, head: best.head === true || best.weak === true, mul: best.mul } : null;
}

// One player does all the damage to a boss, so it carries less health for them than the head count rule gives.
const SOLO_BOSS = 0.7;

// Past the tenth wave each one is this much tougher than the last, so an endless night ends for everybody at some point.
const ENDLESS_HP = 1.07;

export interface Growth { hp: number; speed: number }

// What a foe is worth at a given wave and head count: more health with the wave and a little with each extra player, and quicker as it goes on.
export function growth(kind: number, wave: number, players: number): Growth {
  const spec = FOES[kind];
  const w = wave - 1;
  const crowd = players === 1 && kind === KIND_BOSS ? SOLO_BOSS : 1 + (kind === KIND_BOSS ? 0.25 : 0.08) * (players - 1);
  const rise = kind === KIND_BOSS ? (0.75 + 0.1 * wave) * ENDLESS_HP ** Math.max(0, w - 9) : w <= 8 ? 1 + 0.1 * w + 0.01 * w * w : 2.51 * ENDLESS_HP ** (w - 9);
  const late = 0.01 * Math.min(20, Math.max(0, w - 9));
  // With a Wailer crying on top of this, a sprint is still just faster.
  const speed = Math.min(1.15, spec.speed * (1 + Math.min(0.45, 0.05 * w) + late) * (1 + 0.03 * (players - 1)));
  return { hp: Math.round(spec.hp * rise * crowd), speed };
}
