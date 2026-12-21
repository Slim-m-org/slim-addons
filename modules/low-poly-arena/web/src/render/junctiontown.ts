import { Color } from 'three';
import { EMBANKMENT, isOpen, JUNCTION_HALF, solidBlocks, TERRACE, UP } from '../bomb/junction.ts';
import type { Rect } from '../mapkit/parts.ts';
import type { GeoBuilder } from './geo.ts';
import type { Parts, Rnd } from './kit/parts.ts';
import { wallLamp } from './kit/lamp.ts';
import type { Plane } from './kit/wall.ts';
import { facingQuad } from './sitepaint.ts';

// One open run of a town block's wall: `a0..a1` along it, standing on `floor`.
export interface Front extends Plane { a0: number; a1: number; floor: number }

const H = JUNCTION_HALF;
const TOP = 7.5;
// House fronts, each a plaster or brick colour with its own trim.
const HOUSES: ReadonlyArray<{ wall: number; trim: number }> = [
  { wall: 0xcbbd9b, trim: 0x6d5a44 }, { wall: 0xa65f45, trim: 0xd8cfb8 }, { wall: 0xb9a27a, trim: 0x4f5a5f }, { wall: 0x8f9a96, trim: 0xe0d8c4 },
  { wall: 0xd2b48a, trim: 0x5b3f2d }, { wall: 0x9b5440, trim: 0xcfc4a8 }, { wall: 0xc8c3b2, trim: 0x3f4f5c },
];
const GLASS = 0x232a31;
const DOOR = 0x4a3426;
const ROOFS = [0x4c5560, 0x7a4636, 0x5a5f63, 0x6e4a3a];

const inBank = (x: number, z: number): boolean => x > EMBANKMENT.x0 && x < EMBANKMENT.x1 && z > EMBANKMENT.z0 && z < EMBANKMENT.z1;
const inTerrace = (x: number, z: number): boolean => x > TERRACE.x0 && x < TERRACE.x1 && z > TERRACE.z0 && z < TERRACE.z1;

// The floor in front of a block's face at this spot, or null where there is none: the street, or the top of the embankment or terrace.
function floorAt(x: number, z: number): number | null {
  if (inBank(x, z) || inTerrace(x, z)) return UP;
  return isOpen(x, z) ? 0 : null;
}

// A flat panel on a wall face, standing `off` out of it.
export function panel(g: GeoBuilder, f: Plane, a0: number, a1: number, y0: number, y1: number, off: number, hex: number | Color): void {
  const c = typeof hex === 'number' ? new Color(hex) : hex;
  const d = f.at + f.out * off;
  const pt = (a: number, y: number): number[] => (f.axis === 'z' ? [a, y, d] : [d, y, a]);
  const n = f.axis === 'z' ? [0, 0, f.out] : [f.out, 0, 0];
  facingQuad(g, [pt(a0, y0), pt(a1, y0), pt(a1, y1), pt(a0, y1)], n, c);
}

// A thin slab standing out of a wall, with its top and front drawn: sills, bands and cornices.
export function ledge(g: GeoBuilder, f: Plane, a0: number, a1: number, y0: number, y1: number, deep: number, hex: number): void {
  const c = new Color(hex);
  panel(g, f, a0, a1, y0, y1, deep, c);
  const d0 = f.at;
  const d1 = f.at + f.out * deep;
  const top = (a: number, d: number): number[] => (f.axis === 'z' ? [a, y1, d] : [d, y1, a]);
  facingQuad(g, [top(a0, d0), top(a1, d0), top(a1, d1), top(a0, d1)], [0, 1, 0], c.clone().multiplyScalar(1.12));
  const bot = (a: number, d: number): number[] => (f.axis === 'z' ? [a, y0, d] : [d, y0, a]);
  facingQuad(g, [bot(a0, d0), bot(a1, d0), bot(a1, d1), bot(a0, d1)], [0, -1, 0], c.clone().multiplyScalar(0.7));
  for (const a of [a0, a1]) {
    const side = (d: number, y: number): number[] => (f.axis === 'z' ? [a, y, d] : [d, y, a]);
    facingQuad(g, [side(d0, y0), side(d1, y0), side(d1, y1), side(d0, y1)], f.axis === 'z' ? [a === a0 ? -1 : 1, 0, 0] : [0, 0, a === a0 ? -1 : 1], c.clone().multiplyScalar(0.85));
  }
}

// A window: dark glass a touch proud of the wall, a frame round it and a sill under it, none of it more than 5 cm out.
export function windowAt(g: GeoBuilder, f: Plane, at: number, y0: number, w: number, h: number, trim: number, lit = false): void {
  panel(g, f, at - w / 2 - 0.1, at + w / 2 + 0.1, y0 - 0.1, y0 + h + 0.1, 0.015, trim);
  panel(g, f, at - w / 2, at + w / 2, y0, y0 + h, 0.025, lit ? 0x6b6352 : GLASS);
  panel(g, f, at - 0.03, at + 0.03, y0, y0 + h, 0.03, trim);
  ledge(g, f, at - w / 2 - 0.15, at + w / 2 + 0.15, y0 - 0.14, y0 - 0.04, 0.045, trim);
}

// The town blocks' open faces, cut into runs where a floor lies in front of them.
export function fronts(): Front[] {
  const out: Front[] = [];
  for (const r of solidBlocks()) {
    const sides: Array<{ axis: 'x' | 'z'; at: number; out: 1 | -1; from: number; to: number }> = [
      { axis: 'z', at: r.z0, out: -1, from: r.x0, to: r.x1 }, { axis: 'z', at: r.z1, out: 1, from: r.x0, to: r.x1 },
      { axis: 'x', at: r.x0, out: -1, from: r.z0, to: r.z1 }, { axis: 'x', at: r.x1, out: 1, from: r.z0, to: r.z1 },
    ];
    for (const s of sides) {
      if (Math.abs(s.at) >= H) continue;
      let start: number | null = null;
      let floor = 0;
      for (let a = s.from; a < s.to + 0.5; a += 1) {
        const mid = a + 0.5;
        const probe = s.at + s.out * 0.6;
        const here = mid < s.to ? (s.axis === 'z' ? floorAt(mid, probe) : floorAt(probe, mid)) : null;
        if (start !== null && (here === null || here !== floor)) {
          if (a - start >= 1.5) out.push({ axis: s.axis, at: s.at, out: s.out, a0: start, a1: a, floor });
          start = null;
        }
        if (here !== null && start === null) {
          start = a;
          floor = here;
        }
      }
    }
  }
  return out;
}

// One house front: a plinth, a door or a shop window on the ground, windows above, a band and a cornice.
function house(p: Parts, f: Front, a0: number, a1: number, look: { wall: number; trim: number }, rnd: Rnd): void {
  const w = a1 - a0;
  const base = f.floor;
  panel(p.dull, f, a0 + 0.02, a1 - 0.02, base, TOP, 0.008, look.wall);
  panel(p.dull, f, a0 + 0.02, a1 - 0.02, base, base + 0.45, 0.012, 0x5b5650);
  ledge(p.dull, f, a0, a1, TOP - 0.35, TOP - 0.05, 0.05, look.trim);
  if (base === 0) ledge(p.dull, f, a0, a1, 3.3, 3.42, 0.04, look.trim);
  const bays = Math.max(1, Math.floor(w / 2.6));
  const step = w / bays;
  for (let i = 0; i < bays; i++) {
    const c = a0 + step * (i + 0.5);
    if (base === 0) {
      const kind = rnd();
      if (kind < 0.25 && step > 1.6) {
        panel(p.dull, f, c - 0.55, c + 0.55, 0, 2.2, 0.02, DOOR);
        panel(p.dull, f, c - 0.65, c + 0.65, 2.2, 2.32, 0.03, look.trim);
      } else if (kind < 0.55 && step > 2.2) {
        windowAt(p.dull, f, c, 0.7, Math.min(1.9, step - 0.6), 1.7, look.trim, rnd() < 0.5);
      } else windowAt(p.dull, f, c, 1.0, 0.9, 1.3, look.trim);
    }
    windowAt(p.dull, f, c, base === 0 ? 4.2 : 4.0, 0.9, 1.4, look.trim, rnd() < 0.15);
  }
  if (rnd() < 0.3 && w > 3) wallLamp(p, f, a0 + w * 0.5, base + 2.7, 0.05);
}

// Every block's fronts, cut into houses a few metres wide.
export function townFronts(p: Parts, rnd: Rnd): void {
  for (const f of fronts()) {
    const len = f.a1 - f.a0;
    const n = Math.max(1, Math.round(len / 7));
    for (let i = 0; i < n; i++) {
      const a0 = f.a0 + (len * i) / n;
      const a1 = f.a0 + (len * (i + 1)) / n;
      house(p, f, a0, a1, HOUSES[Math.floor(rnd() * HOUSES.length)], rnd);
    }
  }
}

// A hipped roof over a rectangle at `y`, rising to a ridge along its longer side, with a little overhang.
export function hippedRoof(g: GeoBuilder, r: Rect, y: number, rise: number, hex: number, over = 0.3): void {
  const x0 = r.x0 - over;
  const x1 = r.x1 + over;
  const z0 = r.z0 - over;
  const z1 = r.z1 + over;
  const alongX = x1 - x0 >= z1 - z0;
  const inset = (alongX ? z1 - z0 : x1 - x0) / 2;
  const top = y + rise;
  const c = new Color(hex);
  const lite = c.clone().multiplyScalar(1.15);
  const dark = c.clone().multiplyScalar(0.8);
  if (alongX) {
    const zm = (z0 + z1) / 2;
    const [ra, rb] = [x0 + inset, x1 - inset];
    facingQuad(g, [[x0, y, z0], [x1, y, z0], [rb, top, zm], [ra, top, zm]], [0, 1, -1], dark);
    facingQuad(g, [[x0, y, z1], [x1, y, z1], [rb, top, zm], [ra, top, zm]], [0, 1, 1], lite);
    facingQuad(g, [[x0, y, z0], [x0, y, z1], [ra, top, zm], [ra, top, zm]], [-1, 1, 0], c);
    facingQuad(g, [[x1, y, z0], [x1, y, z1], [rb, top, zm], [rb, top, zm]], [1, 1, 0], c);
  } else {
    const xm = (x0 + x1) / 2;
    const [ra, rb] = [z0 + inset, z1 - inset];
    facingQuad(g, [[x0, y, z0], [x0, y, z1], [xm, top, rb], [xm, top, ra]], [-1, 1, 0], dark);
    facingQuad(g, [[x1, y, z0], [x1, y, z1], [xm, top, rb], [xm, top, ra]], [1, 1, 0], lite);
    facingQuad(g, [[x0, y, z0], [x1, y, z0], [xm, top, ra], [xm, top, ra]], [0, 1, -1], c);
    facingQuad(g, [[x0, y, z1], [x1, y, z1], [xm, top, rb], [xm, top, rb]], [0, 1, 1], c);
  }
  facingQuad(g, [[x0, y - 0.12, z0], [x1, y - 0.12, z0], [x1, y - 0.12, z1], [x0, y - 0.12, z1]], [0, -1, 0], dark);
  for (const [a, b, n] of [[[x0, z0], [x1, z0], [0, 0, -1]], [[x0, z1], [x1, z1], [0, 0, 1]], [[x0, z0], [x0, z1], [-1, 0, 0]], [[x1, z0], [x1, z1], [1, 0, 0]]] as Array<[number[], number[], number[]]>) {
    facingQuad(g, [[a[0], y - 0.12, a[1]], [b[0], y - 0.12, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], n, dark);
  }
}

// Roofs on the town blocks, cut where a block is long so each house has its own, with a chimney here and there.
export function townRoofs(p: Parts, rnd: Rnd): void {
  for (const r of solidBlocks()) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const len = alongX ? r.x1 - r.x0 : r.z1 - r.z0;
    const n = Math.max(1, Math.round(len / 14));
    for (let i = 0; i < n; i++) {
      const a = (alongX ? r.x0 : r.z0) + (len * i) / n;
      const b = (alongX ? r.x0 : r.z0) + (len * (i + 1)) / n;
      const part: Rect = alongX ? { x0: a, x1: b, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: a, z1: b };
      const short = Math.min(part.x1 - part.x0, part.z1 - part.z0);
      const clipped: Rect = { x0: Math.max(part.x0, -H + 0.3), x1: Math.min(part.x1, H - 0.3), z0: Math.max(part.z0, -H + 0.3), z1: Math.min(part.z1, H - 0.3) };
      hippedRoof(p.dull, clipped, TOP, Math.min(2.2, short * 0.32), ROOFS[Math.floor(rnd() * ROOFS.length)], i === 0 || i === n - 1 ? 0.04 : 0);
      if (rnd() < 0.7 && short > 3) {
        const cx = (part.x0 + part.x1) / 2 + (rnd() - 0.5) * (part.x1 - part.x0) * 0.4;
        const cz = (part.z0 + part.z1) / 2 + (rnd() - 0.5) * (part.z1 - part.z0) * 0.4;
        p.dull.block(cx - 0.35, TOP, cz - 0.3, cx + 0.35, TOP + Math.min(2.2, short * 0.32) + 0.7, cz + 0.3, 0x7d4a3a, 0.03);
        p.metal.box(cx - 0.12, TOP + Math.min(2.2, short * 0.32) + 0.7, cz - 0.1, cx + 0.12, TOP + Math.min(2.2, short * 0.32) + 0.95, cz + 0.1, 0x3a3634);
      }
    }
  }
}
