import { SWING_SECONDS } from '../melee.ts';

// How far the gun or blade is moved from where it rests, in the view model's own space: metres and radians.
export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number }
export type Clip = 'slashA' | 'slashB' | 'bash' | 'stab' | 'draw' | 'inspect' | 'inspectBlade';

export const REST: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };

const P = (x: number, y: number, z: number, rx: number, ry: number, rz: number): Pose => ({ x, y, z, rx, ry, rz });
const mirror = (p: Pose): Pose => P(-p.x, p.y, p.z, p.rx, -p.ry, -p.rz);

type Keys = Array<[number, Pose]>;

// Wind back, cut across, settle. Negative yaw is to the right.
const SLASH_A: Keys = [[0, REST], [0.26, P(0.1, 0.05, 0.05, 0.1, -0.95, -0.55)], [0.55, P(-0.13, -0.03, -0.11, -0.2, 1.05, 0.45)], [0.78, P(-0.05, -0.01, -0.03, -0.05, 0.3, 0.12)], [1, REST]];
const SLASH_B: Keys = SLASH_A.map(([t, p]) => [t, t === 0 || t === 1 ? p : mirror({ ...p, y: p.y - 0.02 })]);
const BASH: Keys = [[0, REST], [0.22, P(0.02, 0.01, 0.06, 0.2, -0.1, 0)], [0.5, P(-0.03, -0.01, -0.17, -0.38, 0.3, 0.05)], [0.75, P(0, 0, -0.04, -0.08, 0.06, 0)], [1, REST]];
// Drawn back to the shoulder, then driven straight ahead with the whole arm, and brought home.
const STAB: Keys = [[0, REST], [0.3, P(0.07, 0.04, 0.09, 0.28, -0.25, -0.2)], [0.5, P(-0.02, -0.01, -0.3, -0.12, 0.08, 0.05)], [0.72, P(0, 0, -0.1, -0.03, 0.02, 0)], [1, REST]];
// Up from below with a turn of the wrist, a little past rest and back.
const DRAW: Keys = [[0, P(0.04, -0.26, 0.08, -0.7, 0.5, 1.4)], [0.55, P(-0.01, 0.02, -0.02, 0.12, -0.2, -0.22)], [0.8, P(0, -0.006, 0.004, -0.03, 0.05, 0.05)], [1, REST]];

// One side of the weapon held up to the light, then turned over to the other, long enough to look at its camo.
const INSPECT: Keys = [[0, REST], [0.14, P(-0.045, 0.045, 0.02, 0.12, 0.95, 0.3)], [0.42, P(-0.05, 0.05, 0.02, 0.06, 1.12, 0.42)], [0.58, P(-0.02, 0.05, 0.05, 0.25, -0.75, -0.7)], [0.86, P(-0.015, 0.055, 0.05, 0.2, -0.92, -0.85)], [1, REST]];
const INSPECT_BLADE: Keys = [[0, REST], [0.16, P(-0.05, 0.05, 0.02, 0.3, 0.9, -0.6)], [0.44, P(-0.055, 0.055, 0.02, 0.35, 1.05, -0.8)], [0.6, P(-0.04, 0.05, 0.03, 0.2, 0.8, 1.9)], [0.86, P(-0.045, 0.055, 0.03, 0.25, 0.95, 2.15)], [1, REST]];

export const isInspect = (clip: Clip): boolean => clip === 'inspect' || clip === 'inspectBlade';

const CLIPS: Record<Clip, { keys: Keys; secs: number }> = {
  slashA: { keys: SLASH_A, secs: SWING_SECONDS + 0.08 },
  slashB: { keys: SLASH_B, secs: SWING_SECONDS + 0.08 },
  bash: { keys: BASH, secs: SWING_SECONDS },
  stab: { keys: STAB, secs: 0.55 },
  draw: { keys: DRAW, secs: 0.55 },
  inspect: { keys: INSPECT, secs: 3.4 },
  inspectBlade: { keys: INSPECT_BLADE, secs: 3 },
};

export const clipSeconds = (clip: Clip): number => CLIPS[clip].secs;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: Pose, b: Pose, k: number): Pose => P(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, a.rx + (b.rx - a.rx) * k, a.ry + (b.ry - a.ry) * k, a.rz + (b.rz - a.rz) * k);

// The pose a quarter of the way through a clip, and so on; it starts and ends at rest.
export function sample(clip: Clip, u: number): Pose {
  const keys = CLIPS[clip].keys;
  const t = Math.min(1, Math.max(0, u));
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1];
      const [t1, b] = keys[i];
      return mix(a, b, smooth((t - t0) / (t1 - t0)));
    }
  }
  return REST;
}

// A blow that lands shakes the weapon back and sideways, and dies away.
export function shudder(age: number): Pose {
  const k = Math.exp(-age * 16);
  return P(Math.sin(age * 70) * 0.012 * k, 0, 0.08 * k, -0.12 * k, Math.sin(age * 55) * 0.08 * k, Math.sin(age * 63) * 0.1 * k);
}

// The blade held still: it hangs and turns a little, so that it never looks frozen.
export function idle(t: number): Pose {
  return P(Math.sin(t * 0.8) * 0.004, Math.sin(t * 1.7) * 0.003, 0, Math.sin(t * 1.1) * 0.015, Math.sin(t * 0.9) * 0.03, Math.sin(t * 1.3) * 0.045);
}

export const add = (a: Pose, b: Pose): Pose => P(a.x + b.x, a.y + b.y, a.z + b.z, a.rx + b.rx, a.ry + b.ry, a.rz + b.rz);

// What a character on somebody else's screen does with the weapon in hand: a cut across, or a jab, over `u` from 0 to 1.
export function armSwing(u: number, side: number, blade: boolean): { yaw: number; reach: number; tilt: number } {
  const k = Math.min(1, Math.max(0, u));
  const bump = Math.sin(k * Math.PI);
  return { yaw: (blade ? 1.1 : 0.45) * side * (0.5 - smooth(k)) * 2, reach: (blade ? 0.2 : 0.3) * bump, tilt: -0.5 * bump };
}
