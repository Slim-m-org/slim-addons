import { BRIDGE, COLORS, EMBANKMENT, isOpen, JUNCTION_HALF, LOCO, STATION, SUBWAY, UP } from '../bomb/junction.ts';
import type { Rect } from '../mapkit/parts.ts';
import type { Box } from '../world.ts';
import type { Parts, Rnd } from './kit/parts.ts';
import { wallLamp } from './kit/lamp.ts';
import { ledge, panel } from './junctiontown.ts';

const H = JUNCTION_HALF;
const STONE = 0x847a6c;
const COPING = 0xa49c8c;
const BALLAST = 0x4f4a45;
const SLEEPER = 0x3b2f27;
const RAIL = 0x6f747a;
const IRON = 0x353b42;
// The two roads along the bank: the north and the south track centres.
export const TRACKS = [-15, -9];

// The bank's retaining walls in courses of stone, with a coping along the top, wherever a street lies in front.
export function bankWalls(p: Parts, rnd: Rnd): void {
  for (const [at, out] of [[EMBANKMENT.z0, -1], [EMBANKMENT.z1, 1]] as Array<[number, 1 | -1]>) {
    let start: number | null = null;
    for (let x = -H; x <= H; x += 1) {
      const open = x < H && isOpen(x + 0.5, at + out * 0.6) && !inside(x + 0.5, STATION) && !inside(x + 0.5, BRIDGE) && !inside(x + 0.5, SUBWAY);
      if (open && start === null) start = x;
      if (!open && start !== null) {
        courses(p, { axis: 'z', at, out }, start, x, rnd);
        start = null;
      }
    }
  }
  for (const [at, out] of [[BRIDGE.x0, 1], [BRIDGE.x1, -1]] as Array<[number, 1 | -1]>) courses(p, { axis: 'x', at, out }, BRIDGE.z0, BRIDGE.z1, rnd);
  for (const [at, out] of [[SUBWAY.x0, 1], [SUBWAY.x1, -1]] as Array<[number, 1 | -1]>) {
    const f = { axis: 'x' as const, at, out };
    panel(p.dull, f, SUBWAY.z0, SUBWAY.z1, 0, UP - 0.4, 0.006, 0xb9c4b8);
    panel(p.dull, f, SUBWAY.z0, SUBWAY.z1, 0, 0.5, 0.012, 0x3f5a48);
    panel(p.dull, f, SUBWAY.z0, SUBWAY.z1, 1.6, 1.75, 0.012, 0x3f5a48);
    wallLamp(p, f, -12, 2.1, 0.05);
  }
}

const inside = (x: number, r: Rect): boolean => x > r.x0 && x < r.x1;

function courses(p: Parts, f: { axis: 'x' | 'z'; at: number; out: 1 | -1 }, a0: number, a1: number, rnd: Rnd): void {
  panel(p.dull, f, a0, a1, 0, UP, 0.006, STONE);
  for (let y = 0.5; y < UP - 0.3; y += 0.5) panel(p.dull, f, a0, a1, y - 0.03, y, 0.01, 0x6c6358);
  for (let a = a0 + 1 + rnd(); a < a1 - 0.5; a += 1.2 + rnd() * 1.5) panel(p.dull, f, a, a + 0.04, 0.1, UP - 0.3, 0.01, 0x6c6358);
  ledge(p.dull, f, a0, a1, UP - 0.22, UP, 0.05, COPING);
}

// The top of the bank: ballast, sleepers and rails on both roads, a paved edge along the station, and the bridge's iron sides.
export function trackBed(p: Parts): void {
  const y = UP + 0.004;
  p.dull.box(-H, UP, EMBANKMENT.z0, H, y, EMBANKMENT.z1, BALLAST);
  p.dull.box(STATION.x0 - 2, y, -7.6, STATION.x1 + 2, y + 0.03, -6, 0x9b958a);
  p.dull.box(STATION.x0 - 2, y + 0.03, -7.7, STATION.x1 + 2, y + 0.035, -7.55, 0xd8d0b8);
  for (const z of TRACKS) {
    for (let x = -H + 0.6; x < H - 0.4; x += 0.9) p.dull.box(x, y, z - 1.25, x + 0.26, y + 0.04, z + 1.25, SLEEPER);
    for (const k of [-0.72, 0.72]) p.metal.box(-H, y + 0.04, z + k - 0.04, H, y + 0.12, z + k + 0.04, RAIL);
  }
  for (const z of [EMBANKMENT.z0, EMBANKMENT.z1]) {
    const f = { axis: 'z' as const, at: z, out: (z === EMBANKMENT.z0 ? -1 : 1) as 1 | -1 };
    panel(p.metal, f, BRIDGE.x0, BRIDGE.x1, UP - 0.5, UP, 0.02, IRON);
    for (let x = BRIDGE.x0 + 0.5; x < BRIDGE.x1; x += 1) panel(p.metal, f, x - 0.05, x + 0.05, UP - 0.5, UP, 0.04, 0x262b31);
    panel(p.metal, f, SUBWAY.x0, SUBWAY.x1, UP - 0.4, UP, 0.02, IRON);
  }
  for (const r of [BRIDGE, SUBWAY]) {
    p.metal.box(r.x0, UP - 0.42, r.z0, r.x1, UP - 0.4, r.z1, 0x2c3036);
    for (let z = r.z0 + 1; z < r.z1; z += 2) p.metal.box(r.x0, UP - 0.6, z - 0.12, r.x1, UP - 0.42, z + 0.12, IRON);
  }
}

// A box van on a wagon road: planked sides, a dark frame flush with the body, wheels drawn on the frame, and a curved roof line.
export function wagon(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.dull.box(x0, y0 + 0.75, z0, x1, y1, z1, b.color);
  p.metal.box(x0, y0, z0, x1, y0 + 0.75, z1, 0x2a2d31);
  for (const z of [z0, z1]) {
    const f = { axis: 'z' as const, at: z, out: (z === z0 ? -1 : 1) as 1 | -1 };
    for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.5) panel(p.dull, f, x - 0.02, x + 0.02, y0 + 0.8, y1 - 0.1, 0.012, 0x2b2522);
    for (const x of [x0 + 1.2, x0 + 2.2, x1 - 2.2, x1 - 1.2]) panel(p.metal, f, x - 0.42, x + 0.42, y0 + 0.02, y0 + 0.72, 0.03, 0x15171a);
    panel(p.dull, f, (x0 + x1) / 2 - 1, (x0 + x1) / 2 + 1, y0 + 0.9, y1 - 0.3, 0.02, b.color === COLORS.wagon ? 0x5a2f28 : 0x30495a);
  }
  p.dull.box(x0 + 0.1, y1, z0 + 0.3, x1 - 0.1, y1 + 0.12, z1 - 0.3, 0x5c5a57);
}

// The shunting engine: a red bonnet and cab on a black frame, a yellow stripe along the bonnet, and a lamp on its nose.
export function loco(p: Parts, boxes: Box[]): void {
  for (const b of boxes) {
    const frame = b.y0 === 0;
    p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, frame ? 0x1f2226 : b.color, 0.03);
    if (frame) for (const z of [b.z0, b.z1]) for (let x = b.x0 + 1; x < b.x1 - 0.5; x += 2.6) panel(p.metal, { axis: 'z', at: z, out: z === b.z0 ? -1 : 1 }, x - 0.5, x + 0.5, 0.05, 1.0, 0.03, 0x3a3e44);
  }
  const r = LOCO;
  for (const z of [r.z0, r.z1]) {
    const f = { axis: 'z' as const, at: z, out: (z === r.z0 ? -1 : 1) as 1 | -1 };
    panel(p.dull, f, r.x1 - 2.2, r.x1 - 0.3, 2.2, 3.2, 0.02, 0x2c343c);
    const hood = { axis: 'z' as const, at: z === r.z0 ? r.z0 + 0.4 : r.z1 - 0.4, out: f.out };
    panel(p.dull, hood, r.x0 + 0.5, r.x1 - 2.5, 1.35, 1.55, 0.02, 0xd9b23a);
  }
  p.glow.box(r.x0 - 0.02, 2.2, (r.z0 + r.z1) / 2 - 0.2, r.x0 + 0.48, 2.5, (r.z0 + r.z1) / 2 + 0.2, 0xffe2a8, 1.4);
}

// A lamp hut in brick with a slate cap, a relay cabinet in green iron, or a stack of old sleepers.
export function hut(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  if (b.color === COLORS.iron) {
    p.metal.block(x0, y0, z0, x1, y1, z1, 0x3f5a48, 0.03);
    for (const z of [z0, z1]) panel(p.metal, { axis: 'z', at: z, out: z === z0 ? -1 : 1 }, x0 + 0.2, x1 - 0.2, y0 + 0.3, y1 - 0.3, 0.02, 0x34493b);
    p.metal.box(x0 - 0.05, y1 - 0.08, z0 - 0.05, x1 + 0.05, y1, z1 + 0.05, 0x2a3530);
    return;
  }
  if (b.color === COLORS.sleeper) {
    for (let y = y0, i = 0; y < y1 - 0.01; y += 0.26, i++) p.dull.block(x0, y, z0, x1, Math.min(y1, y + 0.26), z1, i % 2 ? 0x4a3a2c : 0x3e3125, 0.04);
    return;
  }
  p.dull.block(x0, y0, z0, x1, y1, z1, 0x8e4f3c, 0.03);
  p.dull.box(x0 - 0.05, y1 - 0.15, z0 - 0.05, x1 + 0.05, y1, z1 + 0.05, 0x4c5560);
  const long = x1 - x0 > z1 - z0;
  const f = long ? { axis: 'z' as const, at: z1, out: 1 as const } : { axis: 'x' as const, at: x1, out: 1 as const };
  const mid = long ? (x0 + x1) / 2 : (z0 + z1) / 2;
  panel(p.dull, f, mid - 0.4, mid + 0.4, y0, Math.min(y1 - 0.4, y0 + 2), 0.02, 0x3a2c22);
}
