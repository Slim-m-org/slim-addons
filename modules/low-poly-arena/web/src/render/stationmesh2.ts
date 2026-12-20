import { Color } from 'three';
import type { World } from '../world.ts';
import { ROOF_Y, STATIONS, TRAPS, VENTS, type Station } from '../survival/layout.ts';
import { KIND, RAMPS } from '../survival/map.ts';
import { GROUND_RAMPS } from '../survival/town.ts';
import { wedge } from './mapmesh.ts';
import type { Parts } from './stationmesh.ts';

const FRAME = 0x45372b;
const IRON = 0x2e3338;
const STEEL = 0x6d7782;

// What the second storey and the fourth room added: the loft and its ramps, stacked crates, the roof hatches, the levers and the chest.
export function additions(p: Parts, world: World, rnd: () => number): void {
  for (const r of [...RAMPS, ...GROUND_RAMPS]) wedge(p.dull, r, KIND.ramp);
  for (const b of world.boxes) {
    if (b.hidden) continue;
    if (b.color === KIND.loft) deck(p, b);
    else if (b.color === KIND.rail) rail(p, b);
    else if (b.color === KIND.stack) stack(p, b, rnd);
  }
  for (const v of VENTS) hatch(p, v.hatch[0], v.hatch[1]);
  for (const s of STATIONS) {
    if (s.kind === 'crate') chest(p, s);
    else if (s.kind === 'trap') lever(p, s);
    else if (s.kind === 'plate') straps(p, s);
  }
  for (const t of TRAPS) zone(p, t);
}

type Rect = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };

function deck(p: Parts, b: Rect): void {
  const planks = Math.round((b.x1 - b.x0) / 0.3);
  for (let i = 0; i < planks; i++) {
    const a = b.x0 + ((b.x1 - b.x0) * i) / planks;
    const c = b.x0 + ((b.x1 - b.x0) * (i + 1)) / planks - 0.012;
    p.dull.quad([a, b.y1, b.z0], [a, b.y1, b.z1], [c, b.y1, b.z1], [c, b.y1, b.z0], new Color(0x6a5a46).multiplyScalar(0.9 + ((i * 7) % 5) * 0.035));
  }
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1 - 0.01, b.z1, 0x3e362e, 0.03);
  for (let x = b.x0 + 0.6; x < b.x1; x += 1.8) p.metal.block(x - 0.08, 0, b.z1 - 0.02, x + 0.08, b.y0, b.z1 + 0.02, IRON, 0.02);
}

function rail(p: Parts, b: Rect): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const posts = Math.max(2, Math.round(len / 1.1) + 1);
  for (let i = 0; i < posts; i++) {
    const c = (alongX ? b.x0 : b.z0) + (len * i) / (posts - 1);
    if (alongX) p.metal.block(c - 0.04, b.y0, mid - 0.04, c + 0.04, b.y1, mid + 0.04, 0xe8c34d, 0.01);
    else p.metal.block(mid - 0.04, b.y0, c - 0.04, mid + 0.04, b.y1, c + 0.04, 0xe8c34d, 0.01);
  }
  for (const y of [b.y1 - 0.06, b.y0 + 0.45]) {
    if (alongX) p.metal.block(b.x0, y, mid - 0.025, b.x1, y + 0.05, mid + 0.025, 0xe8c34d, 0.01);
    else p.metal.block(mid - 0.025, y, b.z0, mid + 0.025, y + 0.05, b.z1, 0xe8c34d, 0.01);
  }
}

function stack(p: Parts, b: Rect, rnd: () => number): void {
  const rows = 2;
  const h = (b.y1 - b.y0) / rows;
  for (let r = 0; r < rows; r++) {
    p.dull.block(b.x0 + r * 0.02, b.y0 + r * h, b.z0 + r * 0.02, b.x1 - r * 0.02, b.y0 + (r + 1) * h - 0.01, b.z1 - r * 0.02, [0x6e7f8a, 0x7b8d98][(r + Math.floor(rnd() * 2)) % 2], 0.03, (rnd() - 0.5) * 0.1);
    p.dull.block(b.x0 - 0.01, b.y0 + r * h + h * 0.4, b.z0 - 0.01, b.x1 + 0.01, b.y0 + r * h + h * 0.55, b.z1 + 0.01, 0x3a4753, 0.01);
  }
  p.glow.box((b.x0 + b.x1) / 2 - 0.1, b.y1 - 0.45, b.z1 + 0.005, (b.x0 + b.x1) / 2 + 0.1, b.y1 - 0.35, b.z1 + 0.02, 0x9fdcff, 1.2);
}

// A hatch in the roof: a raised frame with slits that show a faint glow, so it is clear where they will come from.
function hatch(p: Parts, x: number, z: number): void {
  p.metal.block(x - 0.8, ROOF_Y + 0.02, z - 0.8, x + 0.8, ROOF_Y + 0.3, z + 0.8, 0x2a3138, 0.03);
  p.dull.block(x - 0.7, ROOF_Y + 0.3, z - 0.7, x + 0.7, ROOF_Y + 0.36, z + 0.7, 0x4d5964, 0.03);
  for (let i = -2; i <= 2; i++) p.glow.box(x - 0.6, ROOF_Y + 0.365, z + i * 0.24 - 0.03, x + 0.6, ROOF_Y + 0.38, z + i * 0.24 + 0.03, 0xd96aff, 1.2);
}

export function chest(p: Parts, s: Station): void {
  const c = Math.cos(s.yaw);
  const n = Math.sin(s.yaw);
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, hex: number, g: typeof p.dull): void => {
    const xs = [s.x + u0 * c + v0 * n, s.x + u1 * c + v1 * n];
    const zs = [s.z - u0 * n + v0 * c, s.z - u1 * n + v1 * c];
    g.block(Math.min(...xs), y0, Math.min(...zs), Math.max(...xs), y1, Math.max(...zs), hex, 0.02);
  };
  box(-0.55, 0, -0.35, 0.55, 0.6, 0.35, 0x5c4a33, p.dull);
  box(-0.57, 0.6, -0.37, 0.57, 0.78, 0.37, 0x7a6244, p.dull);
  box(-0.58, 0.2, -0.38, 0.58, 0.28, 0.38, 0x3a4047, p.metal);
  box(-0.12, 0.5, -0.38, 0.12, 0.7, -0.35, 0xffd36a, p.glow);
  p.glow.box(s.x - 0.3, 0.8, s.z - 0.2, s.x + 0.3, 0.84, s.z + 0.2, 0xffd36a, 0.9);
}

export function lever(p: Parts, s: Station): void {
  const hue = [0xe8f4ff, 0x9fd0ff, 0x9fdcff][s.item];
  p.metal.block(s.x - 0.28, 0, s.z - 0.2, s.x + 0.28, 0.9, s.z + 0.2, 0x3a4047, 0.03);
  p.metal.bar([s.x, 0.9, s.z], [s.x + 0.28, 1.5, s.z - 0.12], 0.035, 0.035, 6, STEEL);
  p.glow.box(s.x + 0.2, 1.5, s.z - 0.2, s.x + 0.36, 1.62, s.z - 0.04, 0xff5a2a, 2);
  p.glow.box(s.x - 0.18, 0.6, s.z - 0.21, s.x + 0.18, 0.7, s.z - 0.2, hue, 2.2);
  p.metal.bar([s.x - 0.3, 0.9, s.z], [s.x - 0.3, 1.9, s.z], 0.025, 0.025, 6, STEEL);
  p.glow.box(s.x - 0.38, 1.9, s.z - 0.08, s.x - 0.22, 2.0, s.z + 0.08, hue, 2.4);
}

export function straps(p: Parts, s: Station): void {
  p.dull.block(s.x - 0.55, 0.78, s.z - 0.35, s.x + 0.55, 0.88, s.z + 0.35, 0x8a6c48, 0.02);
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.28, 0.28]) p.dull.block(s.x + dx - 0.05, 0, s.z + dz - 0.05, s.x + dx + 0.05, 0.78, s.z + dz + 0.05, FRAME, 0.01);
  for (let i = 0; i < 4; i++) p.metal.block(s.x - 0.5 + i * 0.28, 0.88, s.z - 0.32, s.x - 0.4 + i * 0.28, 0.98, s.z + 0.32, STEEL, 0.02);
  p.glow.box(s.x - 0.4, 0.98, s.z - 0.05, s.x + 0.4, 1.03, s.z + 0.05, 0xff9a3a, 1.8);
}

// The edge of what a trap reaches, marked on the floor so nobody has to guess where to stand.
export function zone(p: Parts, t: (typeof TRAPS)[number], glow = 1.1): void {
  const hue = t.slow > 0 ? 0x7fd0ff : t.dps > 100 ? 0xa8c8ff : 0xffd36a;
  const w = 0.09;
  p.glow.box(t.x0, 0.02, t.z0, t.x1, 0.03, t.z0 + w, hue, glow);
  p.glow.box(t.x0, 0.02, t.z1 - w, t.x1, 0.03, t.z1, hue, glow);
  p.glow.box(t.x0, 0.02, t.z0, t.x0 + w, 0.03, t.z1, hue, glow);
  p.glow.box(t.x1 - w, 0.02, t.z0, t.x1, 0.03, t.z1, hue, glow);
  for (let x = t.x0 + 0.8; x < t.x1 - 0.5; x += 1.6) p.metal.block(x - 0.1, 0.01, (t.z0 + t.z1) / 2 - 0.1, x + 0.1, 0.05, (t.z0 + t.z1) / 2 + 0.1, 0x20262c, 0.01);
}

