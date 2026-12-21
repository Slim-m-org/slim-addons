import { Color } from 'three';
import type { Box } from '../../world.ts';
import type { GeoBuilder } from '../geo.ts';
import type { Parts } from './parts.ts';

const DARK = 0x2b3038;

// The plane of a wall face and the way it looks, for what is fixed to it: `at` is the coordinate on `axis`, `out` the side the room is on.
export interface Plane { axis: 'x' | 'z'; at: number; out: 1 | -1 }

// A box standing `deep` off the plane, from `gap` away from it (a negative gap sinks it into the wall); `a0..a1` runs along the wall.
export function faceBox(g: GeoBuilder, f: Plane, a0: number, a1: number, y0: number, y1: number, deep: number, hex: number, gap = 0.01): void {
  const near = f.at + f.out * gap;
  const far = f.at + f.out * (gap + deep);
  const [d0, d1] = [Math.min(near, far), Math.max(near, far)];
  if (f.axis === 'z') g.box(a0, y0, d0, a1, y1, d1, hex);
  else g.box(d0, y0, a0, d1, y1, a1, hex);
}

export function faceBlock(g: GeoBuilder, f: Plane, a0: number, a1: number, y0: number, y1: number, deep: number, hex: number, cut: number, shade = 0, gap = 0.01): void {
  const near = f.at + f.out * gap;
  const far = f.at + f.out * (gap + deep);
  const [d0, d1] = [Math.min(near, far), Math.max(near, far)];
  if (f.axis === 'z') g.block(a0, y0, d0, a1, y1, d1, hex, cut, shade);
  else g.block(d0, y0, a0, d1, y1, a1, hex, cut, shade);
}

// Seven-segment digits, laid on a plane as thin boxes, for bay and tank numbers.
const SEGS: Record<string, number> = { 0: 0x77, 1: 0x24, 2: 0x5d, 3: 0x6d, 4: 0x2e, 5: 0x6b, 6: 0x7b, 7: 0x25, 8: 0x7f, 9: 0x6f };

// A digit `s` tall, its lower left corner (as somebody facing the plane sees it) at `a` along the wall and `y` up it; painted flat, two triangles a stroke.
export function faceDigit(g: GeoBuilder, f: Plane, d: number, a: number, y: number, s: number, hex: number, gap = 0.01): void {
  const mask = SEGS[d];
  const t = s * 0.16;
  const w = s * 0.6;
  const dir = f.axis === 'z' ? f.out : -f.out;
  const depth = f.at + f.out * gap;
  const colour = new Color(hex);
  const keep = g.inside;
  g.inside = f.axis === 'z' ? [a, y, f.at - f.out * 10] : [f.at - f.out * 10, y, a];
  const at = (u: number, v: number): number[] => (f.axis === 'z' ? [a + dir * u, y + v, depth] : [depth, y + v, a + dir * u]);
  const bar = (u0: number, v0: number, u1: number, v1: number): void => g.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), colour);
  const h = s;
  if (mask & 0x01) bar(0, h - t, w, h);
  if (mask & 0x02) bar(0, h / 2 + t / 2, t, h - t / 2);
  if (mask & 0x04) bar(w - t, h / 2 + t / 2, w, h - t / 2);
  if (mask & 0x08) bar(0, h / 2 - t / 2, w, h / 2 + t / 2);
  if (mask & 0x10) bar(0, t / 2, t, h / 2 - t / 2);
  if (mask & 0x20) bar(w - t, t / 2, w, h / 2 - t / 2);
  if (mask & 0x40) bar(0, 0, w, t);
  g.inside = keep;
}

// One painted band per corner of the arena, so people can say where they are.
const BANDS = [0xd08a2e, 0x2a8f86, 0xb4532a, 0x3f78a8];

// A concrete wall or bank in the same poured panels as the outer wall, with a kick plate at its foot and a cap along its top.
export function concreteWall(p: Parts, b: Box, parapet: boolean): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const h = y1 - y0;
  p.dull.box(x0, y0, z0, x1, y1, z1, parapet ? 0x9b9c98 : 0x83868a);
  const e = 0.02;
  const foot = y0 < 0.01 && h > 0.9;
  if (foot) p.metal.box(x0 - e, 0, z0 - e, x1 + e, 0.3, z1 + e, DARK);
  if (h <= 0.9) return;
  p.metal.box(x0 - e, y1 - 0.12, z0 - e, x1 + e, y1, z1 + e, parapet ? 0x565d65 : 0x6a7077);
  const lo = y0 + (foot ? 0.42 : 0.08);
  const hi = y1 - 0.22;
  if (hi - lo < 0.5) return;
  const band = h > 2 ? BANDS[(x0 + x1 > 0 ? 1 : 0) + (z0 + z1 > 0 ? 2 : 0)] : 0;
  for (const alongX of [true, false]) {
    const from = alongX ? x0 : z0;
    const len = alongX ? x1 - x0 : z1 - z0;
    if (len < 0.8) continue;
    const n = Math.max(1, Math.round(len / 2));
    for (const side of [0, 1]) {
      const at = alongX ? (side ? z1 : z0) : side ? x1 : x0;
      const out: 1 | -1 = side ? 1 : -1;
      const plane: Plane = { axis: alongX ? 'z' : 'x', at, out };
      const put = (a: number, c: number, ya: number, yb: number, deep: number, hex: number, shade: number): void => faceBlock(p.dull, plane, a, c, ya, yb, deep, hex, 0.015, shade, -0.02);
      for (let i = 0; i < n; i++) {
        const a = from + (len * i) / n + 0.05;
        const c = from + (len * (i + 1)) / n - 0.05;
        const tone = (((i + side) * 5) % 4) * 0.025 - 0.04;
        put(a, c, lo, hi, 0.03, 0x9a9b98, tone);
        if (band) put(a, c, hi - 0.34, hi - 0.16, 0.04, band, tone);
      }
    }
  }
}

