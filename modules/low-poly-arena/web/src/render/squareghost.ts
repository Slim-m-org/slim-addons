import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { SQ_WALL_H } from '../survival/square.ts';
import { blk, cellHash, type Slab } from './squaredetail.ts';
import type { Parts } from './night/kit.ts';

// What a wall with no building behind it shows: the marks a gone neighbour left, or a town wall with its buttresses, never a shop front.
const BAY = 6;
const PAPER = [0x7c6a58, 0x6b7466, 0x7a5f5a, 0x626b78, 0x84775a];
const SOOT = 0x1d1916;
const BRICK = 0x7a4a3c;
// How far a pilaster stands off the wall: more and a shot at the wall foot meets a drawn face that is not solid.
const PILASTER = 0.07;

interface Frame { alongX: boolean; from: number; to: number; mid: number; half: number }

const frameOf = (b: Slab): Frame => {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  return alongX ? { alongX, from: b.x0, to: b.x1, mid: (b.z0 + b.z1) / 2, half: (b.z1 - b.z0) / 2 } : { alongX, from: b.z0, to: b.z1, mid: (b.x0 + b.x1) / 2, half: (b.x1 - b.x0) / 2 };
};

// A box on a face: u along it, v up it, standing `d` off the wall.
const onFace = (p: Parts, f: Frame, side: number, u0: number, u1: number, y0: number, y1: number, d: number, hex: number): void => {
  const o = f.mid + side * f.half;
  const lo = Math.min(o, o + side * d);
  const hi = Math.max(o, o + side * d);
  if (f.alongX) blk(p.dull, u0, y0, lo, u1, y1, hi, hex);
  else blk(p.dull, lo, y0, u0, hi, y1, u1, hex);
};

// Whether a bay of a wall face carries the marks of a house; the other bays keep a few blind windows.
export const hasScar = (alongX: boolean, fixed: number, bay: number, side: number): boolean => cellHash(alongX ? bay : fixed + side, alongX ? fixed + side : bay) % 2 === 0;

// Wallpaper where two rooms were, the stubs of the floor between them, a soot-black flue and the stepped line of a roof.
export function ghostFace(p: Parts, b: Slab, side: -1 | 1): void {
  const f = frameOf(b);
  const fixed = Math.round(f.mid * 10);
  for (let a = Math.floor(f.from / BAY) * BAY; a < f.to; a += BAY) {
    if (!hasScar(f.alongX, fixed, Math.round(a / BAY), side)) continue;
    const h = cellHash(a, fixed + side);
    const u0 = Math.max(a + 0.3, f.from);
    const u1 = Math.min(a + BAY - 0.3, f.to);
    if (u1 - u0 < 2.4) continue;
    onFace(p, f, side, u0, u1, 0.3, 2.9, 0.02, PAPER[h % 5]);
    onFace(p, f, side, u0, u1, 3.3, 5.9 - (h % 3) * 0.3, 0.02, PAPER[(h + 2) % 5]);
    for (let u = u0 + 0.2; u < u1 - 0.2; u += 0.55) onFace(p, f, side, u, u + 0.14, 2.9, 3.28, 0.09, 0x4a382a);
    onFace(p, f, side, u0, u1, 3.28, 3.34, 0.04, 0x3a2c20);
    const flue = u0 + (u1 - u0) * (0.3 + (h % 3) * 0.2);
    onFace(p, f, side, flue, flue + 0.55, 0.3, SQ_WALL_H - 0.4, 0.03, SOOT);
    onFace(p, f, side, flue - 0.15, flue + 0.7, 0.3, 1.1, 0.045, 0x2a2520);
    for (let i = 0; i < 5; i++) {
      const y0 = 5.4 + i * 0.4 - (h % 3) * 0.3;
      if (y0 >= SQ_WALL_H - 0.1) continue;
      onFace(p, f, side, u0 + i * 0.5, u0 + i * 0.5 + 0.5, y0, Math.min(SQ_WALL_H - 0.1, y0 + 0.5), 0.04, BRICK);
    }
  }
}

// An old town wall seen from the square: a pilaster at each bay's edge, a stone band, and a blind arch between the pilasters.
export function rampartFace(p: Parts, b: Slab, side: -1 | 1): void {
  const f = frameOf(b);
  const fixed = Math.round(f.mid * 10);
  for (let a = Math.floor(f.from / BAY) * BAY; a <= f.to; a += BAY) {
    const u0 = Math.max(a - 0.4, f.from);
    const u1 = Math.min(a + 0.4, f.to);
    if (u1 - u0 > 0.3) {
      onFace(p, f, side, u0, u1, 0, SQ_WALL_H - 0.3, PILASTER, 0x6e7078);
      onFace(p, f, side, u0 - 0.1, u1 + 0.1, SQ_WALL_H - 0.5, SQ_WALL_H - 0.3, PILASTER + 0.015, 0x8a8c92);
    }
    const c0 = Math.max(a + 1.1, f.from + 0.4);
    const c1 = Math.min(a + BAY - 1.1, f.to - 0.4);
    if (c1 - c0 > 1.6 && cellHash(a, fixed + side) % 3 !== 0) {
      onFace(p, f, side, c0, c1, 0.6, 3.6, 0.015, 0x4d5057);
      onFace(p, f, side, c0 + 0.12, c1 - 0.12, 0.6, 3.4, 0.03, 0x34373d);
    }
  }
  onFace(p, f, side, f.from, f.to, 3.0, 3.14, 0.08, 0x8a8c92);
}

// The top of a town wall: a row of merlons, some of them broken off.
export function battlements(p: Parts, b: Slab): void {
  const f = frameOf(b);
  const rnd = mulberry32(Math.round(f.mid * 100 + f.from));
  const t = f.half * 2;
  for (let u = f.from + 0.3; u < f.to - 1; u += 2.2) {
    if (rnd() < 0.22) continue;
    const w = 1 + rnd() * 0.3;
    const top = SQ_WALL_H + 0.8 + rnd() * 0.4;
    if (f.alongX) blk(p.dull, u, SQ_WALL_H, f.mid - t / 2, u + w, top, f.mid + t / 2, 0x73757c, 0.02);
    else blk(p.dull, f.mid - t / 2, SQ_WALL_H, u, f.mid + t / 2, top, u + w, 0x73757c, 0.02);
  }
}
