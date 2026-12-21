import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { FIELD_HALF, STATIONS, VENTS, activateLayout, layoutId } from '../survival/layout.ts';
import { SQUARE_ID, AVENUE_X, BAND_Z, SQ_EDGE_X, SQ_EDGE_Z, SQ_WALL_H } from '../survival/square.ts';
import { HOUSES, POLE_Z, RAMPS_SQ, SQ, STALL_H, TRAM, TRAM_H } from '../survival/squaremap.ts';
import { KIND } from '../survival/town.ts';
import { GeoBuilder } from './geo.ts';
import { props } from './squareprops.ts';
import type { MapMeshes } from './mapmesh.ts';
import { wedge } from './mapmesh.ts';
import { chest, lever, straps } from './stationmesh2.ts';
import { lampsMesh, stations } from './night/furniture.ts';
import { IRON, lit, shell, styleOf, type Parts, type Style } from './night/kit.ts';
import { courses, groundTiles, paving } from './night/surface.ts';
import { windowOn, type WindowKind } from './night/windows.ts';
import { cellColor, fires, houseAt, inn, LOOK, openings, resetLit, rubble, signs, timber, wallDressing, wires } from './squaredetail.ts';
import { battlements, ghostFace, hasScar, rampartFace } from './squareghost.ts';
import { frames } from './stationmesh.ts';

export const isSquare = (): boolean => layoutId() === SQUARE_ID;

const FRAME = 0x3b2f27;
const CREAM = 0xe8dcc0;
const TEAL = 0x2f6f66;
const BRASS = 0xb08a3c;

function ground(p: Parts, rnd: () => number): void {
  const grass = new Color(0x7f8a55);
  const dirt = new Color(0x9b8660);
  groundTiles(p, FIELD_HALF, (cx, cz) => {
    const near = Math.max(Math.abs(cx) - SQ_EDGE_X, Math.abs(cz) - SQ_EDGE_Z);
    return grass.clone().lerp(dirt, near < 4 ? 0.6 : 0.15 + rnd() * 0.25).multiplyScalar(0.92 + rnd() * 0.14);
  });
}

// Cobbles in the avenue, packed earth in the wings, and flagstones on the terrace.
function floors(p: Parts, rnd: () => number): void {
  paving(p, [-AVENUE_X + 0.2, AVENUE_X - 0.2, BAND_Z + 0.2, SQ_EDGE_Z - 0.2], 0.012, 1.5, 0xb5a990, 0.55, rnd);
  paving(p, [-AVENUE_X + 0.2, AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, BAND_Z - 0.2], 0.012, 1.5, 0xaaa08c, 0.55, rnd);
  paving(p, [-SQ_EDGE_X + 0.2, -AVENUE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2], 0.012, 1.5, 0x9a8666, 0.6, rnd);
  paving(p, [AVENUE_X + 0.2, SQ_EDGE_X - 0.2, -SQ_EDGE_Z + 0.2, SQ_EDGE_Z - 0.2], 0.012, 1.5, 0x8e7d62, 0.6, rnd);
  for (const h of HOUSES) {
    const works = h.name === 'workshop';
    paving(p, [h.x0 + 0.2, h.x1 - 0.2, h.z0 + 0.2, h.z1 - 0.2], 0.012, works ? 1.5 : 0.5, works ? 0x5d5f63 : 0x7a5c3c, 0.85, rnd);
  }
  for (const [x0, x1, z0, z1] of [[-AVENUE_X, AVENUE_X, SQ_EDGE_Z - 0.55, SQ_EDGE_Z], [-3.75, 3.75, -3.75, 3.75]]) p.dull.block(x0, 0, z0, x1, 0.14, z1, 0x6f6658, 0.02);
  for (const x of [-AVENUE_X, AVENUE_X - 0.3]) p.dull.block(x, 0, BAND_Z, x + 0.3, 0.16, SQ_EDGE_Z, 0x756b5c, 0.02);
  // The tram rail and the cracked main's long scar run the length of the cut.
  for (const x of [7.4, 9.1]) p.metal.block(x - 0.04, 0.02, -SQ_EDGE_Z + 0.2, x + 0.04, 0.07, SQ_EDGE_Z - 0.2, 0x4b4f55, 0.01);
  for (let z = -SQ_EDGE_Z + 0.5; z < SQ_EDGE_Z - 0.5; z += 0.9) p.dull.block(7.3, 0.02, z, 9.2, 0.06, z + 0.16, 0x4a3b2c, 0.01);
}

const BLIND: WindowKind[] = ['boarded', 'shutters', 'broken', 'boarded'];

// The outside of the town wall is the side away from the middle of the square.
const onOuterSide = (b: { x0: number; x1: number; z0: number; z1: number }, side: number): boolean => {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const o = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  return Math.sign(o) === side && Math.abs(o) > 18;
};

// A window is up to 0.55 wide and its trim a little more, so it keeps out of a bay it would reach into.
const WINDOW_REACH = 0.8;

// Windows keep out of the bays that carry the marks of a house.
const scarred = (b: { x0: number; x1: number; z0: number; z1: number }) => (t: number, side: -1 | 1): boolean => {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const fixed = Math.round((alongX ? b.z0 + b.z1 : b.x0 + b.x1) * 5);
  return [t - WINDOW_REACH, t, t + WINDOW_REACH].some((u) => hasScar(alongX, fixed, Math.floor(u / 6), side));
};

function walls(p: Parts, world: World, rnd: () => number, style: Style): void {
  const upstairs = mulberry32(77);
  const trimAt = (b: { x0: number; x1: number; z0: number; z1: number }, g: number, y0: number, y1: number, hex: number): void => shell(p.dull, [b.x0 - g, y0, b.z0 - g, b.x1 + g, y1, b.z1 + g], hex, y0 < 0.01 ? ['y0'] : []);
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.stone) {
      courses(p, b, cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), rnd, 0.45, style, 0.025);
      trimAt(b, 0.08, b.y1 - 0.12, b.y1 + 0.08, 0x6f655a);
      trimAt(b, 0.05, 0, 0.5, 0x5a5248);
      if (b.y1 - b.y0 > 4) {
        battlements(p, b);
        for (const side of [-1, 1] as const) if (!onOuterSide(b, side)) rampartFace(p, b, side);
      }
    } else if (b.color === KIND.wall) {
      const home = houseAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.5);
      const look = home ? LOOK[home.name] : undefined;
      const trim = look?.trim ?? FRAME;
      courses(p, b, look?.plaster ?? cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 7.5), rnd, 0.5, style, 0.015);
      trimAt(b, 0.05, b.y1 - 0.1, b.y1 + 0.06, trim);
      trimAt(b, 0.06, 0, 1.1, look ? 0x4a4038 : 0x5a5044);
      trimAt(b, 0.08, 1.1, 1.2, 0x3a322c);
      if (b.y1 - b.y0 > 3 && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 3.5) {
        const tall = b.y0 < 0.1 && b.y1 > 6;
        const pane = home || !tall ? {} : { pool: BLIND, blind: scarred(b) };
        openings(p, b, rnd, trim, 0, pane);
        if (tall) openings(p, b, upstairs, trim, 1, pane);
        if (tall && !home) for (const side of [-1, 1] as const) ghostFace(p, b, side);
        else {
          timber(p, b, trim);
          wallDressing(p, b, rnd);
        }
      }
    } else if (b.color === KIND.lintel) {
      const home = houseAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.6);
      const hex = home ? LOOK[home.name].plaster : cellColor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 7.5);
      p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, hex, 0.03);
      trimAt(b, 0.06, b.y0, b.y0 + 0.16, FRAME);
    } else if (b.color === KIND.tower || b.color === KIND.band) courses(p, b, b.color === KIND.band ? 0xb23a32 : SQ.clock, rnd, 0.4, style, 0.015);
    else if (b.color === SQ.stall) stall(p, b, rnd);
    else if (b.color === SQ.tram) tram(p, b, SQ.tram, true);
    else if (b.color === SQ.wreck) tram(p, b, SQ.wreck, false);
    else if (b.color === SQ.terrace) terrace(p, b);
  }
}

// A market stall: a counter under a striped awning, with baskets in front and a lantern under the awning.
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
  for (let i = 0; i < 3; i++) {
    const u = (alongX ? b.x0 : b.z0) + 0.25 + i * 0.6;
    const c = [0xa9783d, 0x8a5a3a, 0x5f7f4a][i];
    if (alongX) p.dull.block(u, 0, b.z0 - 0.55, u + 0.45, 0.4 + (i % 2) * 0.2, b.z0 - 0.1, c, 0.02);
    else p.dull.block(b.x0 - 0.55, 0, u, b.x0 - 0.1, 0.4 + (i % 2) * 0.2, u + 0.45, c, 0.02);
  }
  const mx = (b.x0 + b.x1) / 2;
  p.glow.box(mx - 0.08, STALL_H - 1.0, b.z0 - 0.3, mx + 0.08, STALL_H - 0.7, b.z0 - 0.14, lit(0xffc477, 1), 0);
}

// The relief tram has its lamps on; Tram 9 in the depot yard has none and no arm to the wire.
function tram(p: Parts, b: { x0: number; x1: number; z0: number; z1: number }, hex: number, runs: boolean): void {
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  p.metal.block(b.x0, 0.35, b.z0, b.x1, TRAM_H - 0.45, b.z1, hex, 0.06);
  shell(p.metal, [b.x0 - 0.02, 1.2, b.z0 - 0.02, b.x1 + 0.02, 1.35, b.z1 + 0.02], CREAM);
  shell(p.metal, [b.x0 - 0.03, 0.2, b.z0 - 0.03, b.x1 + 0.03, 0.45, b.z1 + 0.03], IRON, ['y0']);
  shell(p.metal, [b.x0 + 0.05, TRAM_H - 0.45, b.z0 + 0.05, b.x1 - 0.05, TRAM_H - 0.3, b.z1 - 0.05], 0x3a4047);
  const dark = new Color(hex).multiplyScalar(0.18).getHex();
  let k = 0;
  for (let z = b.z0 + 0.5; z < b.z1 - 0.6; z += 1.5, k++) {
    for (const side of [-1, 1] as const) {
      const kind = runs ? 'lit' : k % 3 === 1 ? 'broken' : 'plain';
      windowOn(p, { alongX: false, o: side < 0 ? b.x0 : b.x1, side }, { u: z + 0.5, half: 0.46, v0: 1.7, v1: 2.7, kind, trim: BRASS, glass: dark, warm: lit(0xe0a050, 0.8) });
    }
  }
  for (const [end, side] of [[b.z0, -1], [b.z1, 1]] as const) {
    shell(p.metal, [cx - 0.9, 1.5, end - 0.03 + (side > 0 ? 0 : -0.02), cx + 0.9, 2.5, end + (side > 0 ? 0.02 : 0.03)], 0x161b22);
    if (runs) {
      for (const x of [-1, 1]) {
        p.metal.bar([cx + x * 1.1, 0.9, end], [cx + x * 1.1, 0.9, end + side * 0.1], 0.17, 0.17, 10, IRON);
        p.glow.bar([cx + x * 1.1, 0.9, end + side * 0.1], [cx + x * 1.1, 0.9, end + side * 0.13], 0.13, 0.13, 10, lit(0xffe0a0, 1));
      }
    }
  }
  if (!runs) return;
  p.metal.bar([cx, TRAM_H - 0.3, cz], [cx, 6.2, cz], 0.05, 0.04, 6, IRON);
  shell(p.metal, [cx - 0.6, 6.15, b.z0 + 1, cx + 0.6, 6.25, b.z1 - 1], IRON);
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
  const dial = lit(0xd9c9a0, 0.3);
  for (const [fx, fz] of [[0, -h], [0, h], [-h, 0], [h, 0]]) {
    const onX = fx !== 0;
    const s = Math.sign(onX ? fx : fz);
    const plane = (onX ? fx : fz) + s * 0.04;
    // A slab on the clock's face: u runs across it, v up it, d stands off the shaft.
    const slab = (u0: number, v0: number, u1: number, v1: number, d0: number, d1: number, hex: number, g: GeoBuilder): void => {
      const a = plane + s * d0;
      const b = plane + s * d1;
      if (onX) g.box(Math.min(a, b), y + v0, u0, Math.max(a, b), y + v1, u1, hex);
      else g.box(u0, y + v0, Math.min(a, b), u1, y + v1, Math.max(a, b), hex);
    };
    slab(-1.05, -1.05, 1.05, 1.05, 0, 0.012, dial, p.glow);
    for (const [u0, v0, u1, v1] of [[-1.17, -1.17, 1.17, -1.05], [-1.17, 1.05, 1.17, 1.17], [-1.17, -1.05, -1.05, 1.05], [1.05, -1.05, 1.17, 1.05]]) slab(u0, v0, u1, v1, 0, 0.07, BRASS, p.dull);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 3 === 0 ? 0.82 : 0.9;
      const w = i % 3 === 0 ? 0.07 : 0.04;
      slab(Math.sin(a) * r - w, Math.cos(a) * r - w, Math.sin(a) * r + w, Math.cos(a) * r + w, 0.012, 0.03, 0x20252c, p.dull);
    }
    slab(-0.04, 0, 0.04, 0.78, 0.03, 0.06, 0x20252c, p.metal);
    slab(-0.55, -0.04, 0.04, 0.04, 0.03, 0.06, 0x20252c, p.metal);
  }
  p.metal.block(-h - 0.3, top - 3.2, -h - 0.3, h + 0.3, top - 3.05, h + 0.3, IRON, 0.03);
  p.glow.box(-0.9, top - 3.05, -0.9, 0.9, top - 1.4, 0.9, lit(0xd8a060, 0.7), 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.metal.bar([sx * 0.9, top - 3.05, sz * 0.9], [sx * 0.9, top - 1.4, sz * 0.9], 0.05, 0.05, 4, IRON, false);
  p.dull.bar([0, top - 1.4, 0], [0, top + 3.0, 0], 2.2, 0.05, 4, 0x7a3a2e);
}

// Two catenary poles and a wire along the rail, so the tram reads as one that was running.
function tramLine(p: Parts): void {
  const x = (TRAM[0] + TRAM[1]) / 2;
  for (const z of POLE_Z) p.metal.bar([x, 0, z], [x, 6.6, z], 0.1, 0.07, 6, IRON);
  p.metal.bar([x, 6.2, -17], [x, 6.2, 15.5], 0.018, 0.018, 4, 0x1c2024, false);
  for (const z of [-17, 15.5]) shell(p.metal, [x - 0.5, 6.5, z - 0.05, x + 0.5, 6.62, z + 0.05], IRON);
}

// The edge of each foe vent where it climbs: a hook and a dark patch on the wall's foot.
function crawls(p: Parts): void {
  for (const v of VENTS) p.dull.block(v.edge[0] - 0.9, SQ_WALL_H - 0.05, v.edge[1] - 0.35, v.edge[0] + 0.9, SQ_WALL_H + 0.12, v.edge[1] + 0.35, 0x6f6658, 0.04);
}

function steps(p: Parts): void {
  for (const r of RAMPS_SQ) wedge(p.dull, r, 0xa59b8a);
}

export function buildSquareMeshes(world: World): MapMeshes {
  activateLayout(world.id);
  resetLit();
  const rnd = mulberry32(4044);
  const style = styleOf(world.id);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  p.dull.weather = p.metal.weather = true;
  ground(p, rnd);
  floors(p, rnd);
  walls(p, world, rnd, style);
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
