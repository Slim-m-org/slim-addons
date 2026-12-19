import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { FIELD_HALF, STATIONS, STEAM, VENTS, layoutId } from '../survival/layout.ts';
import { SQUARE_ID, AVENUE_X, BAND_Z, SQ_EDGE_X, SQ_EDGE_Z, SQ_WALL_H } from '../survival/square.ts';
import { HOUSES, RAMPS_SQ, SQ, STALL_H, TRAM, TRAM_H } from '../survival/squaremap.ts';
import { KIND } from '../survival/town.ts';
import { GeoBuilder } from './geo.ts';
import type { MapMeshes } from './mapmesh.ts';
import { wedge } from './mapmesh.ts';
import { chest, lever, straps } from './stationmesh2.ts';
import { courses, frames, lampsMesh, stations, type Parts } from './stationmesh.ts';

export const isSquare = (): boolean => layoutId() === SQUARE_ID;

const FRAME = 0x3b2f27;
const IRON = 0x2e3338;
const CREAM = 0xe8dcc0;
const TEAL = 0x2f6f66;

function ground(p: Parts, rnd: () => number): void {
  const n = 64;
  const size = (FIELD_HALF * 2 + 16) / n;
  const from = -FIELD_HALF - 8;
  const grass = new Color(0x7f8a55);
  const dirt = new Color(0x9b8660);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = from + i * size;
      const z0 = from + j * size;
      const cx = x0 + size / 2;
      const cz = z0 + size / 2;
      const near = Math.max(Math.abs(cx) - SQ_EDGE_X, Math.abs(cz) - SQ_EDGE_Z);
      const c = grass.clone().lerp(dirt, near < 4 ? 0.6 : 0.15 + rnd() * 0.25).multiplyScalar(0.92 + rnd() * 0.14);
      p.dull.quad([x0, -0.02, z0], [x0, -0.02, z0 + size], [x0 + size, -0.02, z0 + size], [x0 + size, -0.02, z0], c);
    }
  }
}

// Cobbles in the avenue, packed earth in the wings, and flagstones on the terrace.
function floors(p: Parts, rnd: () => number): void {
  const patch = (x0: number, x1: number, z0: number, z1: number, hex: number, cell: number, shade: number): void => {
    for (let x = x0; x < x1 - 0.01; x += cell) {
      for (let z = z0; z < z1 - 0.01; z += cell) {
        const c = new Color(hex).multiplyScalar(shade + rnd() * 0.12);
        p.dull.quad([x, 0.012, z], [x, 0.012, Math.min(z + cell, z1) - 0.03], [Math.min(x + cell, x1) - 0.03, 0.012, Math.min(z + cell, z1) - 0.03], [Math.min(x + cell, x1) - 0.03, 0.012, z], c);
      }
    }
  };
  patch(-AVENUE_X + 0.2, AVENUE_X - 0.2, BAND_Z + 0.2, SQ_EDGE_Z - 0.2, 0xc4b79e, 1.5, 0.92);
  patch(-AVENUE_X + 0.2, AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, BAND_Z - 0.2, 0xc9bba0, 1.5, 0.95);
  patch(-SQ_EDGE_X + 0.2, -AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2, 0xb39b72, 3, 0.92);
  patch(AVENUE_X + 0.2, SQ_EDGE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2, 0xa8936c, 3, 0.92);
  for (const x of [-0.05, 0.05]) p.dull.quad([8.25 + x * 14 - 0.12, 0.02, -SQ_EDGE_Z + 0.2], [8.25 + x * 14 - 0.12, 0.02, SQ_EDGE_Z - 0.2], [8.25 + x * 14 - 0.04, 0.02, SQ_EDGE_Z - 0.2], [8.25 + x * 14 - 0.04, 0.02, -SQ_EDGE_Z + 0.2], new Color(0x5a5650));
}

const PLASTER = [0xdcc9a3, 0xc9825f, 0xd9b988, 0xb7a58b];

function walls(p: Parts, world: World, rnd: () => number): void {
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.stone) {
      courses(p, b, 0xb9ad96, rnd, 0.4, 0.025);
      p.dull.block(b.x0 - 0.08, b.y1 - 0.12, b.z0 - 0.08, b.x1 + 0.08, b.y1 + 0.08, b.z1 + 0.08, 0x8a7f6c, 0.03);
    } else if (b.color === KIND.wall) {
      const hex = PLASTER[Math.abs(Math.round(b.x0 / 7.5 + b.z0 / 5)) % PLASTER.length];
      courses(p, b, hex, rnd, 0.5, 0.015);
      p.dull.block(b.x0 - 0.05, b.y1 - 0.1, b.z0 - 0.05, b.x1 + 0.05, b.y1 + 0.06, b.z1 + 0.05, FRAME, 0.02);
      p.dull.block(b.x0 - 0.04, 0, b.z0 - 0.04, b.x1 + 0.04, 0.25, b.z1 + 0.04, 0x6f6658, 0.02);
      windows(p, b);
    } else if (b.color === KIND.lintel) p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, FRAME, 0.03);
    else if (b.color === KIND.tower || b.color === KIND.band) courses(p, b, b.color === KIND.band ? 0xb23a32 : SQ.clock, rnd, 0.4, 0.015);
    else if (b.color === SQ.stall) stall(p, b, rnd);
    else if (b.color === SQ.tram) tram(p, b);
    else if (b.color === SQ.terrace) terrace(p, b);
  }
}

// Warm lit windows along a house wall, on both faces, so the village reads as lived in at dusk.
function windows(p: Parts, b: { x0: number; x1: number; z0: number; z1: number }): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const from = alongX ? b.x0 : b.z0;
  const len = (alongX ? b.x1 - b.x0 : b.z1 - b.z0);
  if (len < 4) return;
  for (let t = from + 0.2; t < from + len - 0.1; t += 3) {
    for (const side of [-1, 1]) {
      const o2 = side * 0.17;
      if (alongX) p.dull.block(t - 0.1, 0.25, (b.z0 + b.z1) / 2 + o2 - 0.03, t + 0.1, SQ_WALL_H - 0.1, (b.z0 + b.z1) / 2 + o2 + 0.03, FRAME, 0.01);
      else p.dull.block((b.x0 + b.x1) / 2 + o2 - 0.03, 0.25, t - 0.1, (b.x0 + b.x1) / 2 + o2 + 0.03, SQ_WALL_H - 0.1, t + 0.1, FRAME, 0.01);
    }
  }
  for (let t = from + 1.7; t < from + len - 1.4; t += 3) {
    for (const side of [-1, 1]) {
      const o = side * 0.17;
      if (alongX) {
        const z = (b.z0 + b.z1) / 2 + o;
        p.dull.block(t - 0.55, 1.45, z - 0.02, t + 0.55, 2.85, z + 0.02, FRAME, 0.02);
        p.glow.box(t - 0.42, 1.55, z + side * 0.01 - 0.01, t + 0.42, 2.75, z + side * 0.01 + 0.01, 0xffc477, 1.5);
      } else {
        const x = (b.x0 + b.x1) / 2 + o;
        p.dull.block(x - 0.02, 1.45, t - 0.55, x + 0.02, 2.85, t + 0.55, FRAME, 0.02);
        p.glow.box(x + side * 0.01 - 0.01, 1.55, t - 0.42, x + side * 0.01 + 0.01, 2.75, t + 0.42, 0xffc477, 1.5);
      }
    }
  }
}

function stall(p: Parts, b: { x0: number; x1: number; z0: number; z1: number }, rnd: () => number): void {
  const hex = rnd() > 0.5 ? TEAL : 0xa9453a;
  p.dull.block(b.x0, 0, b.z0, b.x1, STALL_H - 0.5, b.z1, 0xcdb78f, 0.04);
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const n = Math.round((alongX ? b.x1 - b.x0 : b.z1 - b.z0) / 0.4);
  for (let i = 0; i < n; i++) {
    const a = alongX ? b.x0 + ((b.x1 - b.x0) * i) / n : b.z0 + ((b.z1 - b.z0) * i) / n;
    const w = (alongX ? b.x1 - b.x0 : b.z1 - b.z0) / n;
    const c = i % 2 === 0 ? hex : CREAM;
    if (alongX) p.dull.block(a, STALL_H - 0.5, b.z0 - 0.25, a + w, STALL_H - 0.12, b.z1 + 0.25, c, 0.02);
    else p.dull.block(b.x0 - 0.25, STALL_H - 0.5, a, b.x1 + 0.25, STALL_H - 0.12, a + w, c, 0.02);
  }
  p.glow.box(b.x0 + 0.2, 1.4, b.z0 - 0.02, Math.min(b.x1 - 0.2, b.x0 + 1.2), 1.9, b.z0 + 0.02, 0xffc477, 1.6);
}

function tram(p: Parts, b: { x0: number; x1: number; z0: number; z1: number }): void {
  const cx = (b.x0 + b.x1) / 2;
  p.metal.block(b.x0, 0.35, b.z0, b.x1, TRAM_H - 0.45, b.z1, SQ.tram, 0.12);
  p.metal.block(b.x0 - 0.02, 1.2, b.z0 - 0.02, b.x1 + 0.02, 1.35, b.z1 + 0.02, CREAM, 0.02);
  p.metal.block(b.x0 - 0.03, 0.2, b.z0 - 0.03, b.x1 + 0.03, 0.45, b.z1 + 0.03, IRON, 0.03);
  p.metal.block(b.x0 + 0.05, TRAM_H - 0.45, b.z0 + 0.05, b.x1 - 0.05, TRAM_H - 0.3, b.z1 - 0.05, 0x3a4047, 0.04);
  for (let z = b.z0 + 0.5; z < b.z1 - 0.6; z += 1.5) for (const x of [b.x0 - 0.03, b.x1 + 0.01]) p.glow.box(x, 1.7, z, x + 0.03, 2.7, z + 1.0, 0xffcf80, 1.7);
  p.metal.bar([cx, TRAM_H - 0.3, (b.z0 + b.z1) / 2], [cx, 6.2, (b.z0 + b.z1) / 2], 0.05, 0.04, 6, IRON);
  p.metal.block(cx - 0.6, 6.15, b.z0 + 1, cx + 0.6, 6.25, b.z1 - 1, IRON, 0.02);
}

function terrace(p: Parts, b: { x0: number; x1: number; z0: number; z1: number; y1: number }): void {
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1 - 0.02, b.z1, 0x8f867a, 0.05);
  for (let x = b.x0; x < b.x1 - 0.05; x += 1.5) for (let z = b.z0; z < b.z1 - 0.05; z += 1.5) p.dull.quad([x, b.y1, z], [x, b.y1, z + 1.44], [x + 1.44, b.y1, z + 1.44], [x + 1.44, b.y1, z], new Color(0xb7ad9c).multiplyScalar(0.9 + (((x * 3 + z * 5) | 0) % 5) * 0.03));
  p.dull.block(b.x0 - 0.1, b.y1 - 0.1, b.z0 - 0.1, b.x1 + 0.1, b.y1 + 0.06, b.z1 + 0.1, 0x8a7f6c, 0.03);
}

// The clock tower: a square shaft with a clock on every face, a lantern room and a pitched roof.
function clock(p: Parts): void {
  const h = 2.1;
  const top = 12.5;
  p.dull.block(-h, 4.0, -h, h, top - 3.2, h, SQ.clock, 0.05);
  p.dull.block(-h - 0.12, 4.0, -h - 0.12, h + 0.12, 4.25, h + 0.12, 0xb23a32, 0.03);
  p.dull.block(-h - 0.12, top - 3.45, -h - 0.12, h + 0.12, top - 3.2, h + 0.12, 0xb23a32, 0.03);
  const y = top - 6.0;
  for (const [fx, fz, ax] of [[0, -h, 0], [0, h, 0], [-h, 0, 1], [h, 0, 1]]) {
    const o = fz !== 0 ? Math.sign(fz) * 0.04 : 0;
    const q = fx !== 0 ? Math.sign(fx) * 0.04 : 0;
    p.glow.box(fx - (ax ? 0 : 1.05) + q, y - 1.05, fz - (ax ? 1.05 : 0) + o, fx + (ax ? 0 : 1.05) + q, y + 1.05, fz + (ax ? 1.05 : 0) + o, 0xfff0c8, 1.7);
    p.metal.block(fx - (ax ? 0.03 : 0.05) + q * 1.4, y - 0.05, fz - (ax ? 0.05 : 0.03) + o * 1.4, fx + (ax ? 0.03 : 0.05) + q * 1.4, y + 0.8, fz + (ax ? 0.05 : 0.03) + o * 1.4, IRON, 0.01);
    p.metal.block(fx - (ax ? 0.03 : 0.55) + q * 1.4, y - 0.05, fz - (ax ? 0.55 : 0.03) + o * 1.4, fx + (ax ? 0.03 : 0.05) + q * 1.4, y + 0.05, fz + (ax ? 0.05 : 0.03) + o * 1.4, IRON, 0.01);
  }
  p.metal.block(-h - 0.3, top - 3.2, -h - 0.3, h + 0.3, top - 3.05, h + 0.3, IRON, 0.03);
  p.glow.box(-0.9, top - 3.05, -0.9, 0.9, top - 1.4, 0.9, 0xffe7a8, 3.0);
  p.dull.bar([0, top - 1.4, 0], [0, top + 3.0, 0], 2.2, 0.05, 4, 0x7a3a2e);
}

// Two catenary poles and a wire along the rail, so the tram reads as one that was running.
function tramLine(p: Parts): void {
  const x = (TRAM[0] + TRAM[1]) / 2;
  for (const z of [-17, -9.5, 15.5]) p.metal.bar([x, 0, z], [x, 6.6, z], 0.1, 0.07, 6, IRON);
  p.metal.bar([x, 6.2, -17], [x, 6.2, 15.5], 0.018, 0.018, 4, 0x1c2024, false);
  for (const z of [-17, 15.5]) p.metal.block(x - 0.5, 6.5, z - 0.05, x + 0.5, 6.62, z + 0.05, IRON, 0.02);
}

function houses(p: Parts): void {
  for (const h of HOUSES) {
    const cx = (h.x0 + h.x1) / 2;
    const cz = (h.z0 + h.z1) / 2;
    p.dull.block(cx - 1.4, 0, cz - 0.7, cx + 1.4, 0.55, cz + 0.7, 0x8a6a42, 0.04);
    p.dull.block(cx - 1.5, 0.55, cz - 0.8, cx + 1.5, 0.65, cz + 0.8, 0xa9855a, 0.03);
    p.glow.box(cx - 0.3, 0.65, cz - 0.1, cx + 0.3, 0.9, cz + 0.1, 0xffcf80, 1.4);
  }
}

// A grate over each steam vent, and a ring of staining round it.
function vents(p: Parts): void {
  for (const s of STEAM) {
    p.dull.bar([s.x, 0.015, s.z], [s.x, 0.04, s.z], s.r, s.r, 20, 0x4a4338, true);
    p.metal.bar([s.x, 0.04, s.z], [s.x, 0.09, s.z], s.r * 0.55, s.r * 0.55, 14, 0x2a2f35, true);
    for (let i = -2; i <= 2; i++) p.metal.block(s.x - s.r * 0.5, 0.09, s.z + i * 0.3 - 0.05, s.x + s.r * 0.5, 0.12, s.z + i * 0.3 + 0.05, IRON, 0.01);
  }
}

// The edge of each foe vent where it climbs: a hook and a dark patch on the wall's foot.
function crawls(p: Parts): void {
  for (const v of VENTS) p.dull.block(v.edge[0] - 0.9, SQ_WALL_H - 0.05, v.edge[1] - 0.35, v.edge[0] + 0.9, SQ_WALL_H + 0.12, v.edge[1] + 0.35, 0x6f6658, 0.04);
}

function steps(p: Parts): void {
  for (const r of RAMPS_SQ) wedge(p.dull, r, 0xa59b8a);
}

export function buildSquareMeshes(world: World): MapMeshes {
  const rnd = mulberry32(4044);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  ground(p, rnd);
  floors(p, rnd);
  walls(p, world, rnd);
  frames(p);
  stations(p);
  lampsMesh(p);
  clock(p);
  tramLine(p);
  houses(p);
  vents(p);
  crawls(p);
  steps(p);
  for (const s of STATIONS) {
    if (s.kind === 'crate') chest(p, s);
    else if (s.kind === 'trap') lever(p, s);
    else if (s.kind === 'plate') straps(p, s);
  }
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
