import { Color } from 'three';
import { mulberry32 } from '../util.ts';
import type { World } from '../world.ts';
import { DOORS, FIELD_HALF, GAP_H, GAP_W, OPENINGS, ROOF_Y, STATIONS, WALL_H, openingGap, type Station } from '../survival/layout.ts';
import { additions } from './stationmesh2.ts';
import { KIND, MAST, ROCKS, SCREEN } from '../survival/map.ts';
import { GeoBuilder } from './geo.ts';
import type { MapMeshes } from './mapmesh.ts';

const SNOW = 0xe8eef8;
const SNOW_SHADE = 0xb9c6dc;
const ICE = 0xaed9ee;
const IRON = 0x2e3338;
const STEEL = 0x6d7782;
const LAMP = 0xffc477;
const FRAME = 0x45372b;

export interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }

// The glow of each lamp that lights a part of the night: where it hangs, and how warm.
export interface Lamp { x: number; y: number; z: number; color: number; power: number; reach: number }

export const LAMPS: Lamp[] = [
  { x: 0, y: 3.7, z: -0.8, color: 0xffb25c, power: 15, reach: 16 },
  { x: 11.25, y: 3.7, z: -0.8, color: 0xffb25c, power: 12, reach: 14 },
  { x: 0, y: 3.7, z: 7.5, color: 0xffa44a, power: 13, reach: 15 },
  { x: 11.25, y: 3.7, z: 8.2, color: 0xffb25c, power: 12, reach: 14 },
  { x: -9, y: 3.4, z: -1.5, color: 0xcfe6ff, power: 9, reach: 15 },
  { x: 21, y: 3.4, z: 4, color: 0xcfe6ff, power: 9, reach: 15 },
];


function ground(p: Parts, rnd: () => number): void {
  const n = 56;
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

function floors(p: Parts): void {
  const room = (x0: number, x1: number, z0: number, z1: number, shade: number): void => {
    const planks = Math.round((x1 - x0) / 0.3);
    for (let i = 0; i < planks; i++) {
      const a = x0 + ((x1 - x0) * i) / planks;
      const b = x0 + ((x1 - x0) * (i + 1)) / planks - 0.015;
      p.dull.quad([a, 0.012, z0], [a, 0.012, z1], [b, 0.012, z1], [b, 0.012, z0], new Color(0x6f5a42).multiplyScalar(shade + ((i * 7) % 5) * 0.035));
    }
  };
  room(-6.6, 6.6, -5.1, 3.6, 1);
  room(6.9, 15.6, -5.1, 3.6, 0.92);
  room(-6.6, 6.6, 3.9, 12.6, 0.96);
  room(6.9, 15.6, 3.9, 12.6, 0.86);
}

function timber(p: Parts, b: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }, color: number, rnd: () => number): void {
  const h = b.y1 - b.y0;
  const n = Math.max(1, Math.round(h / 0.25));
  for (let i = 0; i < n; i++) {
    const y0 = b.y0 + (h * i) / n;
    p.dull.block(b.x0, y0, b.z0, b.x1, y0 + h / n - 0.006, b.z1, color, 0.03, (rnd() - 0.5) * 0.18);
  }
}

function walls(p: Parts, world: World, rnd: () => number): void {
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.wall) {
      timber(p, b, b.color, rnd);
      // Corner and mid posts, so a long wall reads as framed.
      const alongX = b.x1 - b.x0 > b.z1 - b.z0;
      const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
      const posts = Math.max(2, Math.round(len / 2.4) + 1);
      for (let i = 0; i < posts; i++) {
        const t = posts === 1 ? 0 : i / (posts - 1);
        const c = (alongX ? b.x0 : b.z0) + len * t;
        if (alongX) p.dull.block(c - 0.08, 0, b.z0 - 0.04, c + 0.08, WALL_H, b.z1 + 0.04, FRAME, 0.02);
        else p.dull.block(b.x0 - 0.04, 0, c - 0.08, b.x1 + 0.04, WALL_H, c + 0.08, FRAME, 0.02);
      }
    } else if (b.color === KIND.lintel) p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, FRAME, 0.03);
    else if (b.color === KIND.roof) roof(p, b);
    else if (b.color === KIND.bench) bench(p, b);
    else if (b.color === KIND.stove) stove(p, b);
    else if (b.color === KIND.crate) crate(p, b);
    else if (b.color === KIND.drum) drum(p, b);
    else if (b.color === KIND.shelf) shelf(p, b);
    else if (b.color === KIND.bunk) bunk(p, b);
    else if (b.color === KIND.gen) generator(p, b);
    else if (b.color === KIND.screen) screen(p, b);
  }
}

type Rect = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };

function roof(p: Parts, b: Rect): void {
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x433b35, 0.05);
  p.dull.block(b.x0 + 0.05, b.y1, b.z0 + 0.05, b.x1 - 0.05, b.y1 + 0.1, b.z1 - 0.05, SNOW, 0.08);
  p.dull.block(b.x0 - 0.25, b.y0 - 0.12, b.z0 - 0.25, b.x1 + 0.25, b.y0 + 0.02, b.z1 + 0.25, FRAME, 0.04);
  const rnd = mulberry32(Math.round(b.x0 * 31 + b.z0 * 17));
  for (let i = 0; i < 14; i++) {
    const x = b.x0 + 0.5 + rnd() * (b.x1 - b.x0 - 1);
    const z = b.z0 + 0.5 + rnd() * (b.z1 - b.z0 - 1);
    p.dull.block(x - 0.5, b.y1 + 0.08, z - 0.4, x + 0.5, b.y1 + 0.08 + 0.04 + rnd() * 0.08, z + 0.4, SNOW, 0.05, 0.05);
  }
  for (const s of [b.z0 - 0.25, b.z1 + 0.25]) {
    for (let x = b.x0; x < b.x1; x += 0.55 + rnd() * 0.5) p.dull.bar([x, b.y0 - 0.1, s], [x, b.y0 - 0.1 - 0.15 - rnd() * 0.4, s], 0.035, 0.004, 5, ICE);
  }
}

function bench(p: Parts, b: Rect): void {
  p.dull.block(b.x0, b.y1 - 0.08, b.z0, b.x1, b.y1, b.z1, 0x8a6c48, 0.02);
  for (const x of [b.x0 + 0.08, b.x1 - 0.08]) for (const z of [b.z0 + 0.08, b.z1 - 0.08]) p.dull.block(x - 0.05, 0, z - 0.05, x + 0.05, b.y1 - 0.08, z + 0.05, FRAME, 0.01);
  p.dull.block(b.x0 + 0.1, 0.25, b.z0 + 0.1, b.x1 - 0.1, 0.3, b.z1 - 0.1, FRAME, 0.01);
}

function stove(p: Parts, b: Rect): void {
  p.metal.block(b.x0, 0, b.z0, b.x1, b.y1, b.z1, IRON, 0.05);
  p.glow.box((b.x0 + b.x1) / 2 - 0.18, 0.35, b.z1 - 0.01, (b.x0 + b.x1) / 2 + 0.18, 0.55, b.z1 + 0.01, 0xff7a2a, 1.4);
  p.metal.bar([(b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2], [(b.x0 + b.x1) / 2, WALL_H + 0.7, (b.z0 + b.z1) / 2], 0.09, 0.09, 8, 0x1d2024);
}

function crate(p: Parts, b: Rect): void {
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x9a7440, 0.03);
  for (const y of [b.y0 + 0.04, b.y1 - 0.14]) p.dull.block(b.x0 - 0.01, y, b.z0 - 0.01, b.x1 + 0.01, y + 0.1, b.z1 + 0.01, 0x6e4f2c, 0.015);
}

function drum(p: Parts, b: Rect): void {
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  p.metal.bar([cx, 0, cz], [cx, b.y1, cz], 0.33, 0.33, 10, 0x3f6f8c);
  for (const y of [0.12, 0.5, 0.88]) p.metal.bar([cx, y, cz], [cx, y + 0.05, cz], 0.345, 0.345, 10, 0x25465a);
}

function shelf(p: Parts, b: Rect): void {
  const rnd = mulberry32(Math.round(b.x0 * 13 + b.z0));
  for (const x of [b.x0, b.x1 - 0.06]) p.dull.block(x, 0, b.z0, x + 0.06, b.y1, b.z1, FRAME, 0.01);
  for (let i = 0; i < 4; i++) {
    const y = 0.15 + i * ((b.y1 - 0.25) / 3);
    p.dull.block(b.x0, y, b.z0, b.x1, y + 0.05, b.z1, 0x6e5a44, 0.01);
    let x = b.x0 + 0.1;
    while (x < b.x1 - 0.2) {
      const w = 0.12 + rnd() * 0.18;
      p.dull.block(x, y + 0.05, b.z0 + 0.05, x + w, y + 0.05 + 0.1 + rnd() * 0.2, b.z1 - 0.05, [0x8a3b2b, 0x4a6f7c, 0xb29a5a, 0x5a6d3a][Math.floor(rnd() * 4)], 0.01);
      x += w + 0.04;
    }
  }
}

function bunk(p: Parts, b: Rect): void {
  p.dull.block(b.x0, 0, b.z0, b.x0 + 0.08, b.y1, b.z1, FRAME, 0.01);
  p.dull.block(b.x1 - 0.08, 0, b.z0, b.x1, b.y1, b.z1, FRAME, 0.01);
  p.dull.block(b.x0 + 0.05, 0.3, b.z0 + 0.05, b.x1 - 0.05, 0.55, b.z1 - 0.05, 0x7b8a9a, 0.06);
  p.dull.block(b.x0 + 0.05, 0.55, b.z0 + 0.05, b.x0 + 0.45, 0.68, b.z1 - 0.05, 0xd8d2c4, 0.05);
  p.dull.block(b.x0 + 0.05, 0.75, b.z0 + 0.05, b.x1 - 0.05, 1.0, b.z1 - 0.05, 0x9a5b4c, 0.06);
}

function generator(p: Parts, b: Rect): void {
  p.metal.block(b.x0, 0.2, b.z0, b.x1, b.y1, b.z1, 0x57642a, 0.05);
  p.metal.block(b.x0 - 0.05, 0, b.z0 - 0.05, b.x1 + 0.05, 0.22, b.z1 + 0.05, IRON, 0.04);
  p.metal.block(b.x0 + 0.2, b.y1, b.z0 + 0.2, b.x1 - 0.2, b.y1 + 0.25, b.z1 - 0.2, IRON, 0.04);
  p.metal.bar([b.x1 - 0.3, b.y1 + 0.25, b.z0 + 0.3], [b.x1 - 0.3, WALL_H + 0.5, b.z0 + 0.3], 0.07, 0.07, 8, IRON);
  for (let i = 0; i < 3; i++) p.glow.box(b.x0 + 0.25 + i * 0.3, 0.9, b.z1 - 0.012, b.x0 + 0.4 + i * 0.3, 1.0, b.z1 + 0.01, i === 1 ? 0xff5a3a : 0x6bff9a, 1.6);
}

function screen(p: Parts, b: Rect): void {
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  for (const dx of [-0.28, 0.28]) for (const dz of [-0.28, 0.28]) p.dull.block(cx + dx - 0.04, 0, cz + dz - 0.04, cx + dx + 0.04, 0.8, cz + dz + 0.04, FRAME, 0.01);
  p.dull.block(cx - 0.36, 0.8, cz - 0.36, cx + 0.36, 1.45, cz + 0.36, 0xe6e8ea, 0.03);
  for (let i = 0; i < 6; i++) p.dull.block(cx - 0.33, 0.86 + i * 0.1, cz + 0.36, cx + 0.33, 0.9 + i * 0.1, cz + 0.4, 0xb9bec4, 0.008);
  p.dull.block(cx - 0.4, 1.45, cz - 0.4, cx + 0.4, 1.52, cz + 0.4, 0xf4f6f8, 0.03);
}

function frames(p: Parts): void {
  for (const o of OPENINGS) {
    const g = openingGap(o);
    const t = 0.1;
    if (o.dx === 0) {
      for (const s of [g.x0 - t, g.x1]) p.dull.block(s, 0, o.z - 0.2, s + t, GAP_H, o.z + 0.2, FRAME, 0.015);
    } else {
      for (const s of [g.z0 - t, g.z1]) p.dull.block(o.x - 0.2, 0, s, o.x + 0.2, GAP_H, s + t, FRAME, 0.015);
    }
    const out = o.dx === 0 ? [o.x, o.z - o.dz * 0.2] : [o.x - o.dx * 0.2, o.z];
    p.dull.block(out[0] - (o.dx === 0 ? GAP_W / 2 : 0.2), 0, out[1] - (o.dz === 0 ? GAP_W / 2 : 0.2), out[0] + (o.dx === 0 ? GAP_W / 2 : 0.2), 0.12, out[1] + (o.dz === 0 ? GAP_W / 2 : 0.2), SNOW, 0.04);
  }
  for (const d of DOORS) {
    const t = 0.1;
    if (d.alongX) for (const s of [d.x - GAP_W / 2 - t, d.x + GAP_W / 2]) p.metal.block(s, 0, d.z - 0.2, s + t, GAP_H, d.z + 0.2, 0x2a3138, 0.015);
    else for (const s of [d.z - GAP_W / 2 - t, d.z + GAP_W / 2]) p.metal.block(d.x - 0.2, 0, s, d.x + 0.2, GAP_H, s + t, 0x2a3138, 0.015);
  }
}

// Each station is a small thing of its own: a rack of weapon shapes, a crate, or a bench with a coloured heart.
function stations(p: Parts): void {
  const heart = [0xff5a2a, 0x58d3ff, 0xffd36a, 0x7dff9a, 0xff6a8a];
  for (const s of STATIONS) {
    if (s.kind === 'crate' || s.kind === 'trap' || s.kind === 'plate') continue;
    if (s.kind === 'wall') rack(p, s);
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
      p.dull.block(s.x - 0.55, 0.78, s.z - 0.35, s.x + 0.55, 0.88, s.z + 0.35, 0x8a6c48, 0.02);
      for (const dx of [-0.48, 0.48]) for (const dz of [-0.28, 0.28]) p.dull.block(s.x + dx - 0.05, 0, s.z + dz - 0.05, s.x + dx + 0.05, 0.78, s.z + dz + 0.05, FRAME, 0.01);
      p.metal.block(s.x - 0.25, 0.88, s.z - 0.2, s.x + 0.25, 1.1, s.z + 0.2, IRON, 0.04);
      p.glow.box(s.x - 0.18, 1.1, s.z - 0.13, s.x + 0.18, 1.2, s.z + 0.13, heart[s.item], 2);
      p.metal.bar([s.x + 0.4, 0.88, s.z], [s.x + 0.4, 1.6, s.z], 0.025, 0.025, 6, STEEL);
      p.glow.box(s.x + 0.33, 1.6, s.z - 0.07, s.x + 0.47, 1.7, s.z + 0.07, heart[s.item], 2.2);
    }
  }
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
  const tag = s.item === 2 ? 0x58d3ff : 0xff9a3a;
  slab(-0.15, 1.7, 0.06, 0.15, 1.78, 0.09, tag, p.glow);
}

function mast(p: Parts): void {
  const top = 14;
  const legs: Array<[number, number]> = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [sx, sz] of legs) p.metal.bar([MAST.x + sx * 0.32, 0, MAST.z + sz * 0.32], [MAST.x + sx * 0.07, top, MAST.z + sz * 0.07], 0.035, 0.02, 6, 0x9aa3ad);
  for (let y = 0.7; y < top; y += 1.4) {
    const k = 0.32 - (0.25 * y) / top;
    p.metal.bar([MAST.x - k, y, MAST.z - k], [MAST.x + k, y + 0.7, MAST.z - k], 0.012, 0.012, 4, 0x7f8892);
    p.metal.bar([MAST.x + k, y, MAST.z + k], [MAST.x - k, y + 0.7, MAST.z + k], 0.012, 0.012, 4, 0x7f8892);
  }
  p.glow.box(MAST.x - 0.1, top, MAST.z - 0.1, MAST.x + 0.1, top + 0.25, MAST.z + 0.1, 0xff3030, 3);
  for (const [h, ax, az] of [[7, -6, -8], [12, 8, 7], [12, -9, 8]]) p.metal.bar([MAST.x, h, MAST.z], [MAST.x + ax, 0.1, MAST.z + az], 0.01, 0.01, 4, 0x20252a, false);
}

function roofGear(p: Parts): void {
  const vane = (x: number, z: number): void => {
    p.metal.bar([x, ROOF_Y, z], [x, ROOF_Y + 1, z], 0.03, 0.03, 6, STEEL);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      p.metal.bar([x, ROOF_Y + 1, z], [x + Math.cos(a) * 0.3, ROOF_Y + 1, z + Math.sin(a) * 0.3], 0.012, 0.012, 4, STEEL);
      p.metal.block(x + Math.cos(a) * 0.3 - 0.05, ROOF_Y + 0.95, z + Math.sin(a) * 0.3 - 0.05, x + Math.cos(a) * 0.3 + 0.05, ROOF_Y + 1.05, z + Math.sin(a) * 0.3 + 0.05, 0xd05a3a, 0.01);
    }
  };
  vane(-2, -2);
  vane(11, 1);
  for (let i = 0; i < 6; i++) {
    const r = Math.cos((i / 6) * 1.5) * 1.1;
    p.dull.bar([-3.5, ROOF_Y + 0.15 + i * 0.16, 9], [-3.5, ROOF_Y + 0.15 + (i + 1) * 0.16, 9], r, Math.cos(((i + 1) / 6) * 1.5) * 1.1, 10, 0xeef2f6);
  }
}

function rocks(p: Parts, rnd: () => number): void {
  for (const r of ROCKS) {
    const w = r.w / 2;
    const d = r.d / 2;
    p.dull.block(r.x - w, 0, r.z - d, r.x + w, r.h * 0.7, r.z + d, 0x6d7584, 0.2, (rnd() - 0.5) * 0.2);
    p.dull.block(r.x - w * 0.7, r.h * 0.5, r.z - d * 0.6, r.x + w * 0.6, r.h, r.z + d * 0.7, 0x7b8494, 0.18);
    p.dull.block(r.x - w * 0.6, r.h * 0.85, r.z - d * 0.5, r.x + w * 0.5, r.h + 0.12, r.z + d * 0.55, SNOW, 0.08);
  }
}

function lampsMesh(p: Parts): void {
  for (const l of LAMPS) {
    const warm = l.color === 0xffb25c || l.color === 0xffa44a;
    if (warm) {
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

function posts(p: Parts, rnd: () => number): void {
  // A rope line of marker poles from the hall to the mast, because that is how people cross a snowfield in a storm.
  for (let i = 0; i < 6; i++) {
    const x = -8 - i * 1.4;
    const z = -1.5 + (-3.5 * i) / 5;
    p.dull.block(x - 0.04, 0, z - 0.04, x + 0.04, 1.4 + rnd() * 0.2, z + 0.04, FRAME, 0.01);
    p.dull.block(x - 0.05, 1.1, z - 0.05, x + 0.05, 1.24, z + 0.05, 0xd8452a, 0.01);
  }
}

export function buildStationMeshes(world: World): MapMeshes {
  const rnd = mulberry32(2026);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  ground(p, rnd);
  floors(p);
  walls(p, world, rnd);
  frames(p);
  stations(p);
  mast(p);
  roofGear(p);
  rocks(p, rnd);
  lampsMesh(p);
  posts(p, rnd);
  additions(p, world, rnd);
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}

