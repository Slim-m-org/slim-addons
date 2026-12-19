import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { DOORS, EDGE_X, EDGE_Z, FIELD_HALF, GAP_H, GAP_W, LAMPS, OPENINGS, STATIONS, WALL_H, openingGap, doorSpan, type Station } from '../survival/layout.ts';
import { additions } from './stationmesh2.ts';
import { FENCE_H, KIND } from '../survival/map.ts';
import { dress, townExtras } from './townmesh.ts';
import { GeoBuilder } from './geo.ts';
import type { MapMeshes } from './mapmesh.ts';
import { buildSquareMeshes, isSquare } from './squaremesh.ts';

const SNOW = 0xe8eef8;
const SNOW_SHADE = 0xb9c6dc;
const IRON = 0x2e3338;
const STEEL = 0x6d7782;
const FRAME = 0x45372b;
const LAMP = 0xffc477;

export interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }
export type Slab = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; color: number };

function ground(p: Parts, rnd: () => number): void {
  const n = 64;
  const size = (FIELD_HALF * 2 + 16) / n;
  const from = -FIELD_HALF - 8;
  const base = new Color(SNOW);
  const dusk = new Color(SNOW_SHADE);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = from + i * size;
      const z0 = from + j * size;
      const c = base.clone().lerp(dusk, 0.15 + rnd() * 0.3).multiplyScalar(0.96 + rnd() * 0.06);
      p.dull.quad([x0, -0.02, z0], [x0, -0.02, z0 + size], [x0 + size, -0.02, z0 + size], [x0 + size, -0.02, z0], c);
    }
  }
}

// What each place is floored with: planks, flagstones, cobbles or dock boards.
type Floor = { r: [number, number, number, number]; hex: number; shade: number; kind: 'plank' | 'flag' | 'dock' | 'cobble' };
const FLOORS: Floor[] = [
  { r: [-12.6, 0.6, 8.4, 24.6], hex: 0x6f5a42, shade: 1, kind: 'plank' }, { r: [0.9, 12.6, 8.4, 24.6], hex: 0x5d5a55, shade: 0.9, kind: 'flag' },
  { r: [-12.6, -0.9, -24.6, -8.4], hex: 0x7a7c82, shade: 0.95, kind: 'flag' }, { r: [-0.6, 12.6, -24.6, -8.4], hex: 0x6f5a42, shade: 0.86, kind: 'plank' },
  { r: [-12.6, 12.6, -8.1, 8.1], hex: 0x9a9fa8, shade: 0.9, kind: 'cobble' }, { r: [13.05, EDGE_X - 0.2, -EDGE_Z + 0.2, EDGE_Z - 0.2], hex: 0x6a5a4a, shade: 0.8, kind: 'dock' },
];

function floors(p: Parts): void {
  for (const f of FLOORS) {
    const [x0, x1, z0, z1] = f.r;
    const dock = f.kind === 'dock';
    const along = dock ? z1 - z0 : x1 - x0;
    const n = Math.round(along / (f.kind === 'flag' || f.kind === 'cobble' ? 1.5 : 0.3));
    for (let i = 0; i < n; i++) {
      const a = (dock ? z0 : x0) + (along * i) / n;
      const b = (dock ? z0 : x0) + (along * (i + 1)) / n - 0.02;
      const c = new Color(f.hex).multiplyScalar(f.shade + ((i * 7) % 5) * 0.03);
      if (dock) p.dull.quad([x0, 0.012, a], [x1, 0.012, a], [x1, 0.012, b], [x0, 0.012, b], c);
      else p.dull.quad([a, 0.012, z0], [a, 0.012, z1], [b, 0.012, z1], [b, 0.012, z0], c);
    }
  }
}

export function courses(p: Parts, b: Slab, color: number, rnd: () => number, rowH: number, cut: number): void {
  const h = b.y1 - b.y0;
  const n = Math.max(1, Math.round(h / rowH));
  for (let i = 0; i < n; i++) {
    const y0 = b.y0 + (h * i) / n;
    p.dull.block(b.x0, y0, b.z0, b.x1, y0 + h / n, b.z1, color, cut, (rnd() - 0.5) * 0.2);
  }
}

// A palisade: vertical posts side by side with a rail across.
function palisade(p: Parts, b: Slab, rnd: () => number): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const n = Math.max(1, Math.round(len / 0.32));
  for (let i = 0; i < n; i++) {
    const a = (alongX ? b.x0 : b.z0) + (len * i) / n;
    const top = b.y1 - rnd() * 0.12;
    if (alongX) p.dull.block(a, b.y0, b.z0 - 0.04, a + len / n, top, b.z1 + 0.04, KIND.fence, 0.025, (rnd() - 0.5) * 0.2);
    else p.dull.block(b.x0 - 0.04, b.y0, a, b.x1 + 0.04, top, a + len / n, KIND.fence, 0.025, (rnd() - 0.5) * 0.2);
  }
  if (b.y1 - b.y0 < 1) return;
  for (const y of [0.6, b.y1 - 0.8]) p.dull.block(b.x0 - 0.07, y, b.z0 - 0.07, b.x1 + 0.07, y + 0.12, b.z1 + 0.07, FRAME, 0.02);
}

function posts(p: Parts, b: Slab): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const count = Math.max(2, Math.round(len / 2.4) + 1);
  for (let i = 0; i < count; i++) {
    const c = (alongX ? b.x0 : b.z0) + (len * i) / (count - 1);
    if (alongX) p.dull.block(c - 0.08, 0, b.z0 - 0.04, c + 0.08, WALL_H, b.z1 + 0.04, FRAME, 0.02);
    else p.dull.block(b.x0 - 0.04, 0, c - 0.08, b.x1 + 0.04, WALL_H, c + 0.08, FRAME, 0.02);
  }
}

function walls(p: Parts, world: World, rnd: () => number): void {
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.wall) {
      courses(p, b, b.color, rnd, 0.25, 0.03);
      posts(p, b);
    } else if (b.color === KIND.stone) {
      courses(p, { ...b, x0: b.x0 - 0.02, x1: b.x1 + 0.02, z0: b.z0 - 0.02, z1: b.z1 + 0.02 }, b.color, rnd, 0.4, 0.02);
      posts(p, b);
    } else if (b.color === KIND.fence) palisade(p, b, rnd);
    else if (b.color === KIND.lintel) p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, FRAME, 0.03);
    else if (b.color === KIND.roof) roof(p, b);
    else dress(p, b, rnd);
  }
}

function roof(p: Parts, b: Slab): void {
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x433b35, 0.05);
  p.dull.block(b.x0 + 0.05, b.y1, b.z0 + 0.05, b.x1 - 0.05, b.y1 + 0.1, b.z1 - 0.05, SNOW, 0.08);
  p.dull.block(b.x0, b.y0 - 0.12, b.z0, b.x1, b.y0 + 0.02, b.z1, FRAME, 0.04);
  const rnd = mulberry32(Math.round(b.x0 * 31 + b.z0 * 17));
  for (let i = 0; i < 18; i++) {
    const x = b.x0 + 0.5 + rnd() * (b.x1 - b.x0 - 1);
    const z = b.z0 + 0.5 + rnd() * (b.z1 - b.z0 - 1);
    p.dull.block(x - 0.5, b.y1 + 0.1, z - 0.4, x + 0.5, b.y1 + 0.12 + rnd() * 0.03, z + 0.4, SNOW, 0.05, 0.05);
  }
}

export function frames(p: Parts): void {
  for (const o of OPENINGS) {
    const g = openingGap(o);
    const t = 0.1;
    if (o.dx === 0) for (const s of [g.x0 - t, g.x1]) p.dull.block(s, 0, o.z - 0.2, s + t, GAP_H, o.z + 0.2, FRAME, 0.015);
    else for (const s of [g.z0 - t, g.z1]) p.dull.block(o.x - 0.2, 0, s, o.x + 0.2, GAP_H, s + t, FRAME, 0.015);
    const out = o.dx === 0 ? [o.x, o.z - o.dz * 0.2] : [o.x - o.dx * 0.2, o.z];
    p.dull.block(out[0] - (o.dx === 0 ? GAP_W / 2 : 0.2), 0, out[1] - (o.dz === 0 ? GAP_W / 2 : 0.2), out[0] + (o.dx === 0 ? GAP_W / 2 : 0.2), 0.12, out[1] + (o.dz === 0 ? GAP_W / 2 : 0.2), SNOW, 0.04);
  }
  for (const d of DOORS) {
    const t = 0.1;
    const yard = Math.abs(d.x) > 33 || Math.abs(d.x) === 12.75;
    const h = yard && !d.alongX ? Math.max(GAP_H, FENCE_H - 0.6) : GAP_H;
    const w = doorSpan(d);
    if (d.alongX) for (const s of [d.x - w / 2 - t, d.x + w / 2]) p.metal.block(s, 0, d.z - 0.2, s + t, h, d.z + 0.2, 0x2a3138, 0.015);
    else for (const s of [d.z - w / 2 - t, d.z + w / 2]) p.metal.block(d.x - 0.2, 0, s, d.x + 0.2, h, s + t, 0x2a3138, 0.015);
  }
}

// Each station is a small thing of its own: a rack of weapon shapes, a crate, or a bench with a coloured heart.
export function stations(p: Parts): void {
  const heart = [0xff5a2a, 0x58d3ff, 0xffd36a, 0x7dff9a, 0xff6a8a];
  for (const s of STATIONS) {
    if (s.kind === 'crate' || s.kind === 'trap' || s.kind === 'plate') continue;
    if (s.kind === 'wall') rack(p, s);
    else if (s.kind === 'power' || s.kind === 'lamp') cabinet(p, s);
    else if (s.kind === 'ammo') {
      p.metal.block(s.x - 0.4, 0, s.z - 0.25, s.x + 0.4, 0.5, s.z + 0.25, 0x3c4a2a, 0.03);
      p.metal.block(s.x - 0.42, 0.5, s.z - 0.27, s.x + 0.42, 0.58, s.z + 0.27, 0x2a3320, 0.02);
      p.glow.box(s.x - 0.3, 0.52, s.z - 0.15, s.x + 0.3, 0.56, s.z + 0.15, 0x7dffb0, 1.5);
    } else if (s.kind === 'forge') {
      p.metal.block(s.x - 0.32, 0, s.z - 0.28, s.x + 0.32, 0.7, s.z + 0.28, 0x2a2f35, 0.03);
      p.metal.block(s.x - 0.7, 0.7, s.z - 0.3, s.x + 0.7, 0.92, s.z + 0.3, STEEL, 0.03);
      p.metal.block(s.x + 0.7, 0.76, s.z - 0.18, s.x + 1.0, 0.86, s.z + 0.18, STEEL, 0.02);
      p.glow.box(s.x - 0.5, 0.92, s.z - 0.12, s.x + 0.5, 0.97, s.z + 0.12, 0xff7a2a, 2.4);
      p.metal.bar([s.x - 0.55, 0.97, s.z + 0.4], [s.x - 0.1, 1.35, s.z + 0.4], 0.04, 0.05, 6, 0x59626b);
    } else {
      p.dull.block(s.x - 0.55, s.y + 0.78, s.z - 0.35, s.x + 0.55, s.y + 0.88, s.z + 0.35, 0x8a6c48, 0.02);
      for (const dx of [-0.48, 0.48]) for (const dz of [-0.28, 0.28]) p.dull.block(s.x + dx - 0.05, s.y, s.z + dz - 0.05, s.x + dx + 0.05, s.y + 0.78, s.z + dz + 0.05, FRAME, 0.01);
      p.metal.block(s.x - 0.25, s.y + 0.88, s.z - 0.2, s.x + 0.25, s.y + 1.1, s.z + 0.2, IRON, 0.04);
      p.glow.box(s.x - 0.18, s.y + 1.1, s.z - 0.13, s.x + 0.18, s.y + 1.2, s.z + 0.13, heart[s.item], 2);
      p.metal.bar([s.x + 0.4, s.y + 0.88, s.z], [s.x + 0.4, s.y + 1.6, s.z], 0.025, 0.025, 6, STEEL);
      p.glow.box(s.x + 0.33, s.y + 1.6, s.z - 0.07, s.x + 0.47, s.y + 1.7, s.z + 0.07, heart[s.item], 2.2);
    }
  }
}

// The generator's switchgear and the lamp's brass console: a cabinet with a lever and a lens that the host lights up.
function cabinet(p: Parts, s: Station): void {
  const lamp = s.kind === 'lamp';
  p.metal.block(s.x - 0.5, 0, s.z - 0.35, s.x + 0.5, 1.1, s.z + 0.35, lamp ? 0x7a6a3a : 0x3c4a2a, 0.03);
  p.metal.block(s.x - 0.55, 1.1, s.z - 0.4, s.x + 0.55, 1.2, s.z + 0.4, IRON, 0.02);
  p.metal.bar([s.x - 0.25, 1.2, s.z], [s.x - 0.25, 1.75, s.z + 0.1], 0.04, 0.04, 6, STEEL);
  p.glow.box(s.x - 0.3, 1.75, s.z + 0.04, s.x - 0.2, 1.85, s.z + 0.16, lamp ? 0xffd36a : 0x7dff9a, 2.2);
  for (let i = 0; i < 3; i++) p.glow.box(s.x + 0.05 + i * 0.12, 0.7, s.z + 0.34, s.x + 0.12 + i * 0.12, 0.8, s.z + 0.36, i === 1 ? 0xff5a3a : 0x6bff9a, 1.6);
}

function rack(p: Parts, s: Station): void {
  const out = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
  const side = [out[1], -out[0]];
  const at = (u: number, y: number, v: number): number[] => [s.x + side[0] * u + out[0] * v, y, s.z + side[1] * u + out[1] * v];
  const slab = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, hex: number, g: GeoBuilder): void => {
    const a = at(u0, y0, v0);
    const b = at(u1, y1, v1);
    g.block(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), hex, 0.01);
  };
  slab(-0.8, 1.0, -0.05, 0.8, 1.9, 0.05, 0x6a5742, p.dull);
  slab(-0.74, 1.04, 0.05, 0.74, 1.08, 0.08, 0xffc46a, p.glow);
  const long = s.item === 2 ? 1.3 : s.item === 1 ? 1.0 : 0.9;
  slab(-long / 2, 1.38, 0.06, long / 2, 1.5, 0.14, 0x9aa5b1, p.metal);
  slab(-long / 2 - 0.25, 1.3, 0.06, -long / 2, 1.46, 0.14, 0xb98a52, p.metal);
  slab(-0.1, 1.2, 0.06, 0.05, 1.38, 0.14, 0x9aa5b1, p.metal);
  if (s.item === 2) slab(-0.2, 1.5, 0.06, 0.25, 1.58, 0.14, 0x9aa5b1, p.metal);
  slab(-0.15, 1.7, 0.06, 0.15, 1.78, 0.09, s.item === 2 ? 0x58d3ff : 0xff9a3a, p.glow);
}

// A lantern on a pole, or hung from a beam, wherever the lights of the night are.
export function lampsMesh(p: Parts): void {
  for (const l of LAMPS) {
    if (l.y > 10 || l.fire) continue;
    if (l.pole) {
      p.metal.bar([l.x, 0, l.z], [l.x, l.y, l.z], 0.05, 0.035, 6, 0x2a2f35);
      p.metal.block(l.x - 0.22, l.y, l.z - 0.22, l.x + 0.22, l.y + 0.1, l.z + 0.22, IRON, 0.02);
      p.glow.box(l.x - 0.14, l.y - 0.32, l.z - 0.14, l.x + 0.14, l.y, l.z + 0.14, LAMP, 2.6);
    } else if (l.warm) {
      p.metal.bar([l.x, WALL_H, l.z], [l.x, l.y + 0.3, l.z], 0.012, 0.012, 4, IRON, false);
      p.metal.block(l.x - 0.18, l.y + 0.2, l.z - 0.18, l.x + 0.18, l.y + 0.32, l.z + 0.18, IRON, 0.02);
      p.glow.box(l.x - 0.11, l.y, l.z - 0.11, l.x + 0.11, l.y + 0.2, l.z + 0.11, LAMP, 2.4);
    } else {
      p.metal.bar([l.x, 0, l.z], [l.x, l.y, l.z], 0.06, 0.04, 6, 0x3a4047);
      p.metal.block(l.x - 0.3, l.y, l.z - 0.2, l.x + 0.3, l.y + 0.14, l.z + 0.2, IRON, 0.03);
      p.glow.box(l.x - 0.26, l.y - 0.03, l.z - 0.16, l.x + 0.26, l.y, l.z + 0.16, 0xdff0ff, 3);
    }
  }
}

export function buildStationMeshes(world: World): MapMeshes {
  if (isSquare()) return buildSquareMeshes(world);
  const rnd = mulberry32(2026);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  ground(p, rnd);
  floors(p);
  walls(p, world, rnd);
  frames(p);
  stations(p);
  lampsMesh(p);
  townExtras(p, rnd);
  additions(p, world, rnd);
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
