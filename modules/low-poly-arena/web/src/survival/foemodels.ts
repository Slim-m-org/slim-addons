import type { FoeLimb, FoePart } from './foes.ts';

// The boxes of each kind, facing -z with the feet at y 0. They are both what is drawn (render/foemesh.ts) and what a shot is tested
// against. `joint` names the part that moves on its own when drawn: the head, or an arm swinging about its shoulder.

const ICE = 0x9fd3e8;
const ICE_HI = 0xbfe4f2;
const IRON = 0x3a4047;
const WIRE = 0x6e7782;
const AMBER = 0xffb347;
const CYAN = 0x7fe9ff;
const EMBER = 0xff5a2a;
const MAGENTA = 0xff4adf;

export const COMMON: FoePart[] = [
  { box: [-0.26, 0.72, -0.17, 0.26, 0.9, 0.17], color: IRON, mul: 1 },
  { box: [-0.34, 0.9, -0.21, 0.34, 1.5, 0.21], color: ICE, mul: 1 },
  { box: [-0.46, 1.28, -0.15, -0.34, 1.48, 0.15], color: WIRE, mul: 1, joint: 'armL' },
  { box: [0.34, 1.28, -0.15, 0.46, 1.48, 0.15], color: WIRE, mul: 1, joint: 'armR' },
  { box: [-0.2, 0.98, 0.21, 0.2, 1.42, 0.38], color: 0x4b5a2a, mul: 1 },
  { box: [-0.08, 1.5, -0.08, 0.08, 1.58, 0.08], color: IRON, mul: 1, joint: 'head' },
  { box: [-0.19, 1.58, -0.19, 0.19, 1.84, 0.17], color: ICE_HI, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.09, 1.66, -0.24, 0.09, 1.77, -0.19], color: AMBER, mul: 2.5, weak: true, glow: true, joint: 'head' },
];

export const SKITTER: FoePart[] = [
  { box: [-0.2, 0.42, -0.3, 0.2, 0.75, 0.28], color: 0x7fa6b8, mul: 1 },
  { box: [-0.14, 0.5, 0.28, 0.14, 0.72, 0.46], color: IRON, mul: 1 },
  { box: [-0.13, 0.55, -0.5, 0.13, 0.8, -0.3], color: 0xc9e9f4, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.06, 0.62, -0.55, 0.06, 0.72, -0.5], color: AMBER, mul: 2.5, weak: true, glow: true, joint: 'head' },
];

// The armoured one: plates on the front and sides, a furnace on its back.
export const BRUTE: FoePart[] = [
  { box: [-0.5, 0.12, -0.4, 0.5, 0.95, 0.4], color: 0x6a7078, mul: 0.55 },
  { box: [-0.62, 0.95, -0.44, 0.62, 1.75, 0.44], color: 0x8aa3b0, mul: 0.6 },
  { box: [-0.78, 1.45, -0.34, -0.62, 1.85, 0.34], color: 0x59626b, mul: 0.5, joint: 'armL' },
  { box: [0.62, 1.45, -0.34, 0.78, 1.85, 0.34], color: 0x59626b, mul: 0.5, joint: 'armR' },
  { box: [-0.78, 0.75, -0.26, -0.62, 1.45, 0.26], color: 0x6b8796, mul: 0.7, joint: 'armL' },
  { box: [0.62, 0.75, -0.26, 0.78, 1.45, 0.26], color: 0x6b8796, mul: 0.7, joint: 'armR' },
  { box: [-0.22, 1.78, -0.26, 0.22, 2.08, 0.2], color: 0x8fb6c6, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.14, 1.9, -0.3, 0.14, 1.97, -0.26], color: AMBER, mul: 2, weak: true, glow: true, joint: 'head' },
  { box: [-0.34, 1.05, 0.44, 0.34, 1.55, 0.58], color: 0xff8a2a, mul: 2.5, weak: true, glow: true },
];

export const CASTER: FoePart[] = [
  { box: [-0.22, 0.0, -0.16, 0.22, 0.9, 0.16], color: 0x2f4457, mul: 0.9 },
  { box: [-0.3, 0.9, -0.2, 0.3, 1.5, 0.2], color: 0x3d6a86, mul: 1 },
  { box: [-0.42, 1.2, -0.12, -0.3, 1.5, 0.12], color: 0x5b7f96, mul: 1, joint: 'armL' },
  { box: [0.3, 1.2, -0.12, 0.42, 1.5, 0.12], color: 0x5b7f96, mul: 1, joint: 'armR' },
  { box: [-0.2, 1.5, -0.2, 0.2, 1.88, 0.18], color: 0xcfeaf6, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.13, 1.6, -0.25, 0.13, 1.76, -0.2], color: CYAN, mul: 2.5, weak: true, glow: true, joint: 'head' },
  { box: [0.5, 0.2, -0.43, 0.56, 2.3, -0.37], color: 0x59626b, mul: 1 },
  { box: [0.46, 2.3, -0.47, 0.6, 2.46, -0.33], color: CYAN, mul: 1, glow: true },
];

export const BOSS: FoePart[] = [
  { box: [-0.56, 0, -0.42, 0.56, 1.12, 0.42], color: 0x4b5964, mul: 0.65 },
  { box: [-0.77, 1.12, -0.49, 0.77, 2.03, 0.49], color: 0x7c97a8, mul: 0.7 },
  { box: [-1.085, 1.54, -0.35, -0.77, 2.17, 0.35], color: 0x9fd3e8, mul: 0.5, joint: 'armL' },
  { box: [0.77, 1.54, -0.35, 1.085, 2.17, 0.35], color: 0x9fd3e8, mul: 0.5, joint: 'armR' },
  { box: [-0.98, 0.63, -0.28, -0.77, 1.54, 0.28], color: 0x5b7381, mul: 0.6, joint: 'armL' },
  { box: [0.77, 0.63, -0.28, 0.98, 1.54, 0.28], color: 0x5b7381, mul: 0.6, joint: 'armR' },
  { box: [-0.28, 2.03, -0.28, 0.28, 2.45, 0.238], color: 0xcfeaf6, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.14, 2.464, -0.14, -0.056, 2.87, -0.056], color: 0xbfe4f2, mul: 1, joint: 'head' },
  { box: [0.056, 2.464, -0.14, 0.14, 2.8, -0.056], color: 0xbfe4f2, mul: 1, joint: 'head' },
  { box: [-0.196, 2.17, -0.322, 0.196, 2.296, -0.28], color: EMBER, mul: 2, weak: true, glow: true, joint: 'head' },
  { box: [-0.35, 1.33, -0.532, 0.35, 1.82, -0.49], color: EMBER, mul: 2.2, weak: true, glow: true },
  { box: [-0.35, 1.33, 0.49, 0.35, 1.82, 0.532], color: EMBER, mul: 2.2, weak: true, glow: true },
];

// A thin hooded caller with a spire of light over its head that shows over a crowd.
export const WAILER: FoePart[] = [
  { box: [-0.3, 0.0, -0.22, 0.3, 0.8, 0.22], color: 0x2a3f55, mul: 0.9 },
  { box: [-0.22, 0.8, -0.14, 0.22, 1.62, 0.14], color: 0x35506a, mul: 1 },
  { box: [-0.46, 1.3, -0.1, -0.22, 1.58, 0.1], color: 0x4a6a86, mul: 1, joint: 'armL' },
  { box: [0.22, 1.3, -0.1, 0.46, 1.58, 0.1], color: 0x4a6a86, mul: 1, joint: 'armR' },
  { box: [-0.17, 1.72, -0.17, 0.17, 2.12, 0.15], color: 0xdfeffa, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.1, 1.78, -0.2, 0.1, 1.97, -0.17], color: CYAN, mul: 2.5, weak: true, glow: true, joint: 'head' },
  { box: [-0.3, 2.3, -0.03, 0.3, 2.34, 0.03], color: CYAN, mul: 1, glow: true, joint: 'head' },
  { box: [-0.03, 2.34, -0.03, 0.03, 3.3, 0.03], color: CYAN, mul: 1, glow: true, joint: 'head' },
];

// Swollen with something that burns: shoot it from a distance, and not in the middle of your friends.
export const BLISTER: FoePart[] = [
  { box: [-0.62, 0.45, -0.56, 0.62, 1.5, 0.56], color: 0x9fc0cf, mul: 0.8 },
  { box: [-0.4, 0.2, -0.36, 0.4, 0.45, 0.36], color: 0x6a7078, mul: 0.9 },
  { box: [-0.78, 0.7, -0.22, -0.62, 1.3, 0.22], color: 0x6b8796, mul: 0.8, joint: 'armL' },
  { box: [0.62, 0.7, -0.22, 0.78, 1.3, 0.22], color: 0x6b8796, mul: 0.8, joint: 'armR' },
  { box: [-0.2, 1.5, -0.25, 0.2, 1.8, 0.15], color: 0xcfe6ee, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.36, 0.78, -0.6, 0.36, 1.26, -0.54], color: EMBER, mul: 2.2, weak: true, glow: true },
  { box: [-0.36, 0.78, 0.54, 0.36, 1.26, 0.6], color: EMBER, mul: 2.2, weak: true, glow: true },
];

// The one that comes over the roof: low, fast, and purple so that it is not taken for a Skitter.
export const CRAWLER: FoePart[] = [
  { box: [-0.26, 0.34, -0.45, 0.26, 0.76, 0.38], color: 0x5a4a78, mul: 1 },
  { box: [-0.05, 0.5, 0.38, 0.05, 0.7, 0.82], color: 0x2e2640, mul: 1 },
  { box: [-0.2, 0.5, -0.78, 0.2, 0.84, -0.45], color: 0xd9c8f0, mul: 1.5, head: true, joint: 'head' },
  { box: [-0.14, 0.62, -0.82, 0.14, 0.72, -0.77], color: MAGENTA, mul: 2.5, weak: true, glow: true, joint: 'head' },
  { box: [-0.42, 0.4, -0.72, -0.28, 0.62, -0.3], color: 0x3a3050, mul: 1, joint: 'armL' },
  { box: [0.28, 0.4, -0.72, 0.42, 0.62, -0.3], color: 0x3a3050, mul: 1, joint: 'armR' },
];

const leg = (x: number, hipY: number, r: number, color = WIRE): FoeLimb => ({ from: [x, hipY, 0], to: [x, 0.02, 0], r0: r, r1: r * 0.55, color, kind: 'leg' });
const arm = (x: number, shoulderY: number, len: number, r: number): FoeLimb => ({ from: [x, shoulderY, 0], to: [x * 1.05, shoulderY - len, -0.04], r0: r, r1: r * 0.7, color: WIRE, kind: 'arm' });
const spider = (sx: number, sz: number, color = WIRE): FoeLimb => ({ from: [sx * 0.17, 0.5, sz * 0.2], to: [sx * 0.5, 0.02, sz * 0.38], r0: 0.025, r1: 0.012, color, kind: 'leg' });
const foot = (x: number, h: number, r: number, color: number): FoeLimb => ({ from: [x, h, 0], to: [x, 0.0, 0], r0: r, r1: r * 1.1, color, kind: 'foot' });

export const LIMBS: FoeLimb[][] = [
  [leg(-0.15, 0.78, 0.035), leg(0.15, 0.78, 0.035), arm(-0.4, 1.4, 0.8, 0.04), arm(0.4, 1.4, 0.8, 0.04)],
  [spider(-1, -1), spider(1, -1), spider(-1, 1), spider(1, 1)],
  [foot(-0.28, 0.14, 0.2, 0x4a5058), foot(0.28, 0.14, 0.2, 0x4a5058)],
  [leg(-0.12, 0.9, 0.03, 0x4a6275), leg(0.12, 0.9, 0.03, 0x4a6275)],
  [foot(-0.35, 0.56, 0.21, 0x3a4047), foot(0.35, 0.56, 0.21, 0x3a4047)],
  [leg(-0.12, 0.8, 0.03, 0x4a6275), leg(0.12, 0.8, 0.03, 0x4a6275), arm(-0.4, 1.4, 0.95, 0.03), arm(0.4, 1.4, 0.95, 0.03)],
  [foot(-0.3, 0.22, 0.17, 0x4a5058), foot(0.3, 0.22, 0.17, 0x4a5058)],
  [spider(-1, -1, 0x3a3050), spider(1, -1, 0x3a3050), spider(-1, 1, 0x3a3050), spider(1, 1, 0x3a3050)],
];
