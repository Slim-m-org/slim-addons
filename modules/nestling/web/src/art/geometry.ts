// SPDX-License-Identifier: MIT
import { ARCHS, type Arch } from './archetypes.ts';
import type { BirdLook, Pose, Shape } from './types.ts';

export interface Pt { x: number; y: number }
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

export interface Geo {
  a: Arch;
  look: BirdLook;
  pose: Pose;
  /** Body rotation in radians, world frame (screen y down). */
  rot: number;
  neck: [Pt, Pt, Pt, Pt];
  head: Pt;
  headRot: number;
  tailBase: Pt;
  tailAng: number;
  tailLen: number;
  hip: Pt;
  feet: Pt[];
  shoulder: Pt;
  bounds: Bounds;
  scale: number;
  cx: number;
  cy: number;
  /** Beak root in head-local space and its effective size. */
  beakLen: number;
  beakDepth: number;
  legLen: number;
  /** Left edge of the trunk a clinging bird holds, world x. */
  trunk: number;
}

const HEAD_DOWN: Partial<Record<Shape, number>> = {
  raptor: 16, vulture: 20, owl: 0, penguin: -6, swan: 14, goose: 6, heron: 4, woodpecker: -40, nuthatch: -30,
  hummingbird: 4, kingfisher: 8, sandpiper: 10, flamingo: 10, pelican: 14, cormorant: 6, wren: -4,
};

const rad = (d: number): number => (d * Math.PI) / 180;
const rot = (p: Pt, a: number): Pt => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });
const add = (p: Pt, q: Pt): Pt => ({ x: p.x + q.x, y: p.y + q.y });

function poseTilt(a: Arch, pose: Pose): number {
  if (pose === 'perch') return a.tiltPerch;
  if (pose === 'fly') return a.flyTilt;
  if (pose === 'swim') return a.tilt * 0.35;
  if (pose === 'cling') return 76;
  return a.tilt;
}

function tailDroop(a: Arch, pose: Pose): number {
  if (pose === 'cling') return 26;
  return pose === 'fly' ? a.droop * 0.25 : a.droop;
}

function neckCurve(a: Arch, pose: Pose): [Pt, Pt, Pt, Pt] {
  const f = pose === 'fly' ? a.flyNk : 1;
  const base: Pt = { x: a.bl * 0.7, y: -a.bh * 0.3 };
  const ang = rad(pose === 'fly' ? 18 : a.nka);
  const len = a.nk * f;
  const tip: Pt = { x: base.x + Math.cos(ang) * len, y: base.y - Math.sin(ang) * len };
  const bow = a.bow * (f < 1 ? 1.5 : 1);
  const c1: Pt = { x: base.x + bow * 1.1, y: base.y - len * 0.35 };
  const c2: Pt = { x: tip.x - bow * 1.3, y: tip.y + len * 0.3 };
  return [base, c1, c2, tip];
}

function bez(p: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: p[0].x * k[0] + p[1].x * k[1] + p[2].x * k[2] + p[3].x * k[3], y: p[0].y * k[0] + p[1].y * k[1] + p[2].y * k[2] + p[3].y * k[3] };
}
export { bez };

function grow(b: Bounds, p: Pt): void {
  b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x);
  b.y0 = Math.min(b.y0, p.y); b.y1 = Math.max(b.y1, p.y);
}

function growBody(b: Bounds, g: Geo): void {
  const a = g.a;
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    grow(b, rot({ x: Math.cos(t) * a.bl, y: Math.sin(t) * a.bh }, g.rot));
  }
  for (let i = 0; i <= 8; i++) grow(b, rot(bez(g.neck, i / 8), g.rot));
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2;
    const hp = add(g.head, { x: Math.cos(t) * a.hr * 1.05, y: Math.sin(t) * a.hr });
    grow(b, rot(hp, g.rot));
  }
  const hw = g.rot - g.headRot;
  const tipB = rot({ x: a.hr * 0.8 + g.beakLen, y: 0 }, hw);
  grow(b, add(rot(g.head, g.rot), tipB));
  const tailEnd = add(g.tailBase, { x: -Math.cos(g.tailAng) * g.tailLen, y: Math.sin(g.tailAng) * g.tailLen });
  grow(b, rot(tailEnd, g.rot));
}

function growFly(b: Bounds, g: Geo): void {
  const a = g.a;
  const sh = rot(g.shoulder, g.rot);
  const half = a.span * 0.6;
  for (const th of [-Math.PI / 2 - 0.65, -Math.PI / 2 + 1.95]) {
    grow(b, add(sh, { x: Math.cos(th) * half, y: Math.sin(th) * half }));
  }
}

export function flyShoulder(a: Arch): Pt { return { x: a.bl * 0.3, y: -a.bh * 0.5 }; }

const cache = new WeakMap<BirdLook, Geo>();

export function geometry(look: BirdLook): Geo {
  const hit = cache.get(look);
  if (hit) return hit;
  const g = buildGeometry(look);
  cache.set(look, g);
  return g;
}

function buildGeometry(look: BirdLook): Geo {
  const a: Arch = { ...ARCHS[look.shape], ...look.build };
  const pose = look.pose;
  const tilt = rad(poseTilt(a, pose));
  const neck = neckCurve(a, pose);
  const headWorld = pose === 'fly' ? rad(4) : rad(HEAD_DOWN[look.shape] ?? 6);
  const worldRot = -tilt;
  const tailAng = rad(tailDroop(a, pose));
  const legLen = a.lg * (look.legs?.len ?? 1);
  const hipB: Pt = { x: -a.bl * 0.02, y: a.bh * 0.72 };
  const hip = rot(hipB, worldRot);
  const feet: Pt[] = [{ x: hip.x + a.legIn, y: hip.y + legLen }, { x: hip.x - 5 + a.legIn, y: hip.y + legLen }];
  const g: Geo = {
    a, look, pose, rot: worldRot, neck, head: neck[3], headRot: headWorld - worldRot,
    tailBase: { x: -a.bl * 0.82, y: -a.bh * 0.08 }, tailAng, tailLen: a.tl * (look.tail?.len ?? 1),
    hip, feet, shoulder: flyShoulder(a),
    bounds: { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, scale: 1, cx: 0, cy: 0,
    beakLen: a.beakLen * (look.beak.len ?? 1), beakDepth: a.beakDepth * (look.beak.depth ?? 1), legLen, trunk: hip.x + a.bh * 0.5 + 3,
  };
  g.headRot = pose === 'cling' ? rad(-36) - worldRot : g.headRot;
  growBody(g.bounds, g);
  if (pose === 'fly') growFly(g.bounds, g);
  else if (pose === 'cling') grow(g.bounds, { x: g.trunk + 10, y: g.hip.y });
  else if (pose === 'perch') {
    for (const f of feet) grow(g.bounds, { x: f.x - a.bl * 0.95, y: f.y + 2 });
    for (const f of feet) grow(g.bounds, { x: f.x + a.bl * 0.95, y: f.y + 2 });
  } else if (pose === 'stand' || pose === 'wade') for (const f of feet) grow(g.bounds, add(f, { x: a.lt * 3.5, y: 0 }));
  const w = g.bounds.x1 - g.bounds.x0;
  const h = g.bounds.y1 - g.bounds.y0;
  const sz = 0.66 + 0.34 * Math.max(0, Math.min(1, look.size));
  g.scale = (100 * 0.9 * sz) / Math.max(w, h);
  g.cx = (g.bounds.x0 + g.bounds.x1) / 2;
  g.cy = (g.bounds.y0 + g.bounds.y1) / 2;
  return g;
}

export const flapPhase = (t: number | undefined, pose: Pose): number => {
  if (pose !== 'fly') return 0;
  if (t === undefined) return 0.02;
  return 0.5 + 0.5 * Math.sin(t * 9);
};
