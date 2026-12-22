import { rayBox, raySphere } from './rays.ts';

// The shape a shot is tested against. The numbers are the drawn model's own joints (render/chars.ts), and
// test/hitbox.test.ts compares the two triangle by triangle, so a change to one needs the other.

export const HIP = 0.9;
export const THIGH = 0.43;
const SHIN = 0.42;
const NECK = 0.6;
const HEAD_UP = 0.137;
const HEAD_R = 0.155;
const LEG_R = 0.085;
// How quickly the model eases into a pose, per second.
export const POSE_EASE = 12;
// Radians of stride per metre covered.
export const STRIDE = 1.42;

export interface Stance { crouch: number; slide: number; air: number; run: number }
export interface Pose extends Stance { x: number; y: number; z: number; yaw: number; pitch: number; speed: number; phase: number }
export interface EntityHit { t: number; head: boolean; limb: boolean }

export const UPRIGHT: Stance = { crouch: 0, slide: 0, air: 0, run: 0 };

export function easeStance(s: Stance, b: { crouch: boolean; ground: boolean; speed: number }, dt: number): Stance {
  const k = 1 - Math.exp(-dt * POSE_EASE);
  const sliding = b.crouch && b.speed > 5;
  return {
    crouch: s.crouch + ((b.crouch && !sliding ? 1 : 0) - s.crouch) * k,
    slide: s.slide + ((sliding ? 1 : 0) - s.slide) * k,
    air: s.air + ((b.ground ? 0 : 1) - s.air) * k,
    run: s.run + (Math.min(1, b.speed / 7) - s.run) * k,
  };
}

export function strideOf(s: Stance, speed: number, on: number): number {
  return Math.min(1, speed / 4.5) * (0.72 - 0.35 * s.crouch) * on;
}

export function hipHeight(s: Stance, stride: number, phase: number): number {
  return HIP - 0.4 * s.crouch - 0.58 * s.slide - Math.abs(Math.cos(phase)) * 0.035 * stride;
}

// Thigh and knee angles of one leg: side 1 is the right, -1 the left.
export function legAngles(s: Stance, side: number, stride: number, phase: number, on: number): [number, number] {
  const right = side > 0;
  const thigh = Math.sin(phase) * side * stride + 1.2 * s.crouch + (right ? 1.45 : 1.15) * s.slide + (right ? 0.75 : 0.15) * s.air;
  const knee = -(Math.max(0, -Math.cos(phase) * side) * 1.05 * stride + 0.12 * on) - 1.95 * s.crouch - (right ? 0.15 : 0.9) * s.slide - 0.9 * s.air;
  return [thigh, knee];
}

export function leanOf(s: Stance, on: number): number {
  return -(0.17 * s.run * on) - 0.42 * s.crouch + 0.45 * s.slide - 0.1 * s.air;
}

// Distance along the ray to a capsule standing between two points, or Infinity.
function rayCapsule(o: number[], d: number[], a: number[], b: number[], r: number): number {
  const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const oa = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const dot = (p: number[], q: number[]): number => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const baba = dot(ba, ba);
  const bard = dot(ba, d);
  const baoa = dot(ba, oa);
  const k = baba - bard * bard;
  let best = Math.min(raySphere(o[0], o[1], o[2], d[0], d[1], d[2], a[0], a[1], a[2], r), raySphere(o[0], o[1], o[2], d[0], d[1], d[2], b[0], b[1], b[2], r));
  if (k > 1e-9) {
    const q = baba * dot(d, oa) - baoa * bard;
    const h = q * q - k * (baba * dot(oa, oa) - baoa * baoa - r * r * baba);
    if (h >= 0) {
      const t = (-q - Math.sqrt(h)) / k;
      const along = baoa + t * bard;
      if (t >= 0 && along > 0 && along < baba) best = Math.min(best, t);
    }
  }
  return best;
}

// Tests a ray against one player: the helmet, the chest with its pack, and both legs. Nothing is added around them.
export function rayEntity(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, p: Pose): EntityHit | null {
  const rx = ox - p.x;
  const ry = oy - p.y;
  const rz = oz - p.z;
  const along = -(rx * dx + (ry - 0.9) * dy + rz * dz);
  const off = rx * rx + (ry - 0.9) ** 2 + rz * rz - along * along;
  if (off > 1.5) return null;

  // Into the player's own frame, where they face -z.
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const o = [c * rx - s * rz, ry, s * rx + c * rz];
  const d = [c * dx - s * dz, dy, s * dx + c * dz];

  const on = (1 - p.slide) * (1 - p.air);
  const stride = strideOf(p, p.speed, on);
  const hip = hipHeight(p, stride, p.phase);
  const lean = leanOf(p, on);
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);

  const tilt = lean + (p.pitch - lean) * 0.75;
  const headY = hip + NECK * cl + 0.01 * sl + HEAD_UP * Math.cos(tilt);
  const headZ = NECK * sl - 0.01 * cl + HEAD_UP * Math.sin(tilt);
  const head = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], 0, headY, headZ, HEAD_R);

  // The chest leans about the hips, so the ray is leaned back instead.
  const ty = o[1] - hip;
  const t = [o[0], cl * ty + sl * o[2], -sl * ty + cl * o[2]];
  const e = [d[0], cl * d[1] + sl * d[2], -sl * d[1] + cl * d[2]];
  const body = rayBox(t[0], t[1], t[2], e[0], e[1], e[2], -0.23, -0.04, -0.16, 0.23, 0.57, 0.18);
  let legs = Infinity;

  for (const side of [1, -1]) {
    const [a, bend] = legAngles(p, side, stride, p.phase, on);
    const b = a + bend;
    const x = 0.1 * side;
    const knee = [x, hip - THIGH * Math.cos(a), -THIGH * Math.sin(a)];
    const foot = [x, knee[1] - SHIN * Math.cos(b), knee[2] - SHIN * Math.sin(b)];
    legs = Math.min(legs, rayCapsule(o, d, [x, hip, 0], knee, LEG_R), rayCapsule(o, d, knee, foot, LEG_R));
  }
  const first = Math.min(head, body, legs);
  if (first === Infinity) return null;
  return { t: first, head: head === first, limb: head !== first && body !== first };
}
