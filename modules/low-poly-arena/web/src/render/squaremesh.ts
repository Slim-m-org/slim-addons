import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { FIELD_HALF, STATIONS, VENTS, layoutId } from '../survival/layout.ts';
import { SQUARE_ID, AVENUE_X, BAND_Z, SQ_EDGE_X, SQ_EDGE_Z, SQ_WALL_H } from '../survival/square.ts';
import { HOUSES, POLE_Z, RAMPS_SQ, SQ, STALL_H, TRAM, TRAM_H } from '../survival/squaremap.ts';
import { KIND } from '../survival/town.ts';
import { GeoBuilder } from './geo.ts';
import { props } from './squareprops.ts';
import type { MapMeshes } from './mapmesh.ts';
import { wedge } from './mapmesh.ts';
import { chest, lever, straps } from './stationmesh2.ts';
import { courses, frames, lampsMesh, stations, type Parts } from './stationmesh.ts';
import { cellColor, fires, frontageTop, houseAt, inn, LOOK, openings, resetLit, rubble, signs, timber, wallDressing, wires } from './squaredetail.ts';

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
  patch(-AVENUE_X + 0.2, AVENUE_X - 0.2, BAND_Z + 0.2, SQ_EDGE_Z - 0.2, 0xb5a990, 1.5, 0.55);
  patch(-AVENUE_X + 0.2, AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, BAND_Z - 0.2, 0xaaa08c, 1.5, 0.55);
  patch(-SQ_EDGE_X + 0.2, -AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2, 0x9a8666, 1.5, 0.6);
  patch(AVENUE_X + 0.2, SQ_EDGE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2, 0x8e7d62, 1.5, 0.6);
  for (const h of HOUSES) patch(h.x0 + 0.2, h.x1 - 0.2, h.z0 + 0.2, h.z1 - 0.2, h.name === 'workshop' ? 0x5d5f63 : 0x7a5c3c, h.name === 'workshop' ? 1.5 : 0.5, 0.85);
  for (const [x0, x1, z0, z1] of [[-AVENUE_X, AVENUE_X, SQ_EDGE_Z - 0.55, SQ_EDGE_Z], [-3.75, 3.75, -3.75, 3.75]]) p.dull.block(x0, 0, z0, x1, 0.14, z1, 0x6f6658, 0.02);
  for (const x of [-AVENUE_X, AVENUE_X - 0.3]) p.dull.block(x, 0, BAND_Z, x + 0.3, 0.16, SQ_EDGE_Z, 0x756b5c, 0.02);
  // The tram rail and the cracked main's long scar run the length of the cut.
  for (const x of [7.4, 9.1]) p.metal.block(x - 0.04, 0.02, -SQ_EDGE_Z + 0.2, x + 0.04, 0.07, SQ_EDGE_Z - 0.2, 0x4b4f55, 0.01);
  for (let z = -SQ_EDGE_Z + 0.5; z < SQ_EDGE_Z - 0.5; z += 0.9) p.dull.block(7.3, 0.02, z, 9.2, 0.06, z + 0.16, 0x4a3b2c, 0.01);
}

function walls(p: Parts, world: World, rnd: () => number): void {
  const upstairs = mulberry32(77);
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.stone) {
      courses(p, b, cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), rnd, 0.45, 0.025);
      p.dull.block(b.x0 - 0.08, b.y1 - 0.12, b.z0 - 0.08, b.x1 + 0.08, b.y1 + 0.08, b.z1 + 0.08, 0x6f655a, 0.03);
      p.dull.block(b.x0 - 0.05, 0, b.z0 - 0.05, b.x1 + 0.05, 0.5, b.z1 + 0.05, 0x5a5248, 0.03);
      if (b.y1 - b.y0 > 4) {
        frontageTop(p, b, rnd);
        openings(p, b, rnd, FRAME);
        openings(p, b, upstairs, FRAME, 1);
        wallDressing(p, b, rnd);
      }
    } else if (b.color === KIND.wall) {
      const home = houseAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.5);
      const look = home ? LOOK[home.name] : undefined;
      courses(p, b, look?.plaster ?? cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 7.5), rnd, 0.5, 0.015);
      p.dull.block(b.x0 - 0.05, b.y1 - 0.1, b.z0 - 0.05, b.x1 + 0.05, b.y1 + 0.06, b.z1 + 0.05, look?.trim ?? FRAME, 0.02);
      p.dull.block(b.x0 - 0.06, 0, b.z0 - 0.06, b.x1 + 0.06, 1.1, b.z1 + 0.06, look ? 0x4a4038 : 0x5a5044, 0.02);
      p.dull.block(b.x0 - 0.08, 1.1, b.z0 - 0.08, b.x1 + 0.08, 1.2, b.z1 + 0.08, 0x3a322c, 0.02);
      if (b.y1 - b.y0 > 3 && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 3.5) {
        timber(p, b, look?.trim ?? FRAME);
        openings(p, b, rnd, look?.trim ?? FRAME);
        if (b.y0 < 0.1 && b.y1 > 6) openings(p, b, upstairs, look?.trim ?? FRAME, 1);
        wallDressing(p, b, rnd);
      }
    } else if (b.color === KIND.lintel) {
      const home = houseAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.6);
      const hex = home ? LOOK[home.name].plaster : cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 7.5);
      p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, hex, 0.03);
      p.dull.block(b.x0 - 0.06, b.y0, b.z0 - 0.06, b.x1 + 0.06, b.y0 + 0.16, b.z1 + 0.06, FRAME, 0.02);
    }
    else if (b.color === KIND.tower || b.color === KIND.band) courses(p, b, b.color === KIND.band ? 0xb23a32 : SQ.clock, rnd, 0.4, 0.015);
    else if (b.color === SQ.stall) {
      stall(p, b, rnd);
    } else if (b.color === SQ.tram) tram(p, b, SQ.tram, true);
    else if (b.color === SQ.wreck) tram(p, b, SQ.wreck, false);
    else if (b.color === SQ.terrace) terrace(p, b);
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
  const alongStall = b.x1 - b.x0 > b.z1 - b.z0;
  for (let i = 0; i < 3; i++) {
    const u = (alongStall ? b.x0 : b.z0) + 0.25 + i * 0.6;
    const c = [0xa9783d, 0x8a5a3a, 0x5f7f4a][i];
    if (alongStall) p.dull.block(u, 0, b.z0 - 0.55, u + 0.45, 0.4 + (i % 2) * 0.2, b.z0 - 0.1, c, 0.02);
    else p.dull.block(b.x0 - 0.55, 0, u, b.x0 - 0.1, 0.4 + (i % 2) * 0.2, u + 0.45, c, 0.02);
  }
  p.glow.box((b.x0 + b.x1) / 2 - 0.08, STALL_H - 1.0, b.z0 - 0.3, (b.x0 + b.x1) / 2 + 0.08, STALL_H - 0.7, b.z0 - 0.14, 0xffc477, 0.5);
}

// The relief tram has its lamps on; Tram 9 in the depot yard has none and no arm to the wire.
function tram(p: Parts, b: { x0: number; x1: number; z0: number; z1: number }, hex: number, runs: boolean): void {
  const cx = (b.x0 + b.x1) / 2;
  p.metal.block(b.x0, 0.35, b.z0, b.x1, TRAM_H - 0.45, b.z1, hex, 0.12);
  p.metal.block(b.x0 - 0.02, 1.2, b.z0 - 0.02, b.x1 + 0.02, 1.35, b.z1 + 0.02, CREAM, 0.02);
  p.metal.block(b.x0 - 0.03, 0.2, b.z0 - 0.03, b.x1 + 0.03, 0.45, b.z1 + 0.03, IRON, 0.03);
  p.metal.block(b.x0 + 0.05, TRAM_H - 0.45, b.z0 + 0.05, b.x1 - 0.05, TRAM_H - 0.3, b.z1 - 0.05, 0x3a4047, 0.04);
  for (let z = b.z0 + 0.5; z < b.z1 - 0.6; z += 1.5) for (const x of [b.x0 - 0.03, b.x1 + 0.01]) {
    if (runs) p.glow.box(x, 1.7, z, x + 0.03, 2.7, z + 1.0, 0xe0a050, -0.7);
    else p.metal.block(x, 1.7, z, x + 0.03, 2.7, z + 1.0, 0x0c0f12, 0.005);
  }
  if (!runs) return;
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
    const face = (u0: number, v0: number, u1: number, v1: number, hex: number, mul: number, g = p.glow): void => {
      const d0 = Math.min(ax ? fx + q : fz + o, (ax ? fx + q : fz + o) + 0.012 * Math.sign(ax ? fx : fz));
      const d1 = Math.max(ax ? fx + q : fz + o, (ax ? fx + q : fz + o) + 0.012 * Math.sign(ax ? fx : fz));
      if (ax) g.box(d0, y + v0, fz + u0, d1, y + v1, fz + u1, hex, mul);
      else g.box(fx + u0, y + v0, d0, fx + u1, y + v1, d1, hex, mul);
    };
    face(-1.05, -1.05, 1.05, 1.05, 0xb4c0cc, -0.7);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 3 === 0 ? 0.82 : 0.9;
      const w = i % 3 === 0 ? 0.07 : 0.04;
      const cx = Math.sin(a) * r;
      const cy = Math.cos(a) * r;
      face(cx - w, cy - w, cx + w, cy + w, 0x20252c, 1, p.dull);
    }
    p.metal.block(fx - (ax ? 0.03 : 0.05) + q * 1.4, y - 0.05, fz - (ax ? 0.05 : 0.03) + o * 1.4, fx + (ax ? 0.03 : 0.05) + q * 1.4, y + 0.8, fz + (ax ? 0.05 : 0.03) + o * 1.4, IRON, 0.01);
    p.metal.block(fx - (ax ? 0.03 : 0.55) + q * 1.4, y - 0.05, fz - (ax ? 0.55 : 0.03) + o * 1.4, fx + (ax ? 0.03 : 0.05) + q * 1.4, y + 0.05, fz + (ax ? 0.05 : 0.03) + o * 1.4, IRON, 0.01);
  }
  p.metal.block(-h - 0.3, top - 3.2, -h - 0.3, h + 0.3, top - 3.05, h + 0.3, IRON, 0.03);
  p.glow.box(-0.9, top - 3.05, -0.9, 0.9, top - 1.4, 0.9, 0xd8a060, -0.6);
  p.dull.bar([0, top - 1.4, 0], [0, top + 3.0, 0], 2.2, 0.05, 4, 0x7a3a2e);
}

// Two catenary poles and a wire along the rail, so the tram reads as one that was running.
function tramLine(p: Parts): void {
  const x = (TRAM[0] + TRAM[1]) / 2;
  for (const z of POLE_Z) p.metal.bar([x, 0, z], [x, 6.6, z], 0.1, 0.07, 6, IRON);
  p.metal.bar([x, 6.2, -17], [x, 6.2, 15.5], 0.018, 0.018, 4, 0x1c2024, false);
  for (const z of [-17, 15.5]) p.metal.block(x - 0.5, 6.5, z - 0.05, x + 0.5, 6.62, z + 0.05, IRON, 0.02);
}

// The edge of each foe vent where it climbs: a hook and a dark patch on the wall's foot.
function crawls(p: Parts): void {
  for (const v of VENTS) p.dull.block(v.edge[0] - 0.9, SQ_WALL_H - 0.05, v.edge[1] - 0.35, v.edge[0] + 0.9, SQ_WALL_H + 0.12, v.edge[1] + 0.35, 0x6f6658, 0.04);
}

function steps(p: Parts): void {
  for (const r of RAMPS_SQ) wedge(p.dull, r, 0xa59b8a);
}

export function buildSquareMeshes(world: World): MapMeshes {
  resetLit();
  const rnd = mulberry32(4044);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  p.dull.weather = p.metal.weather = true;
  ground(p, rnd);
  floors(p, rnd);
  walls(p, world, rnd);
  frames(p);
  stations(p);
  lampsMesh(p);
  clock(p);
  tramLine(p);
  signs(p);
  fires(p);
  inn(p);
  wires(p);
  props(p, rnd);
  for (const [x, z, w, d] of [[12.5, 16.9, 5, 1.2], [-13, 16.9, 3, 1], [0, 18.3, 5, 0.8], [-30.3, 14, 1.4, 6], [30.3, -12, 1.4, 5], [-13.9, -12, 0.8, 5]]) rubble(p, x, z, w, d, rnd);
  crawls(p);
  steps(p);
  for (const s of STATIONS) {
    if (s.kind === 'crate') chest(p, s);
    else if (s.kind === 'trap') lever(p, s);
    else if (s.kind === 'plate') straps(p, s);
  }
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
