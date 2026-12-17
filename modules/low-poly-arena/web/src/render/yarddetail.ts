import { Color } from 'three';
import { L1, L2, SLAB } from '../yard.ts';
import { C, lamp, type Parts } from './yardparts.ts';

// Seven-segment digits, laid on a face as thin boxes, for bay and tank numbers.
const SEGS: Record<string, number> = { 0: 0x77, 1: 0x24, 2: 0x5d, 3: 0x6d, 4: 0x2e, 5: 0x6b, 6: 0x7b, 7: 0x25, 8: 0x7f, 9: 0x6f };

function digit(p: Parts, d: number, x: number, y: number, z: number, face: 'z+' | 'z-', s: number, hex: number): void {
  const mask = SEGS[d];
  const sign = face === 'z+' ? 1 : -1;
  const t = s * 0.16;
  const bar = (x0: number, y0: number, x1: number, y1: number): void => {
    p.dull.box(x + x0, y + y0, sign > 0 ? z : z - 0.006, x + x1, y + y1, sign > 0 ? z + 0.006 : z, hex);
  };
  const w = s * 0.6;
  const h = s;
  if (mask & 0x01) bar(0, h - t, w, h);
  if (mask & 0x02) bar(0, h / 2 + t / 2, t, h - t / 2);
  if (mask & 0x04) bar(w - t, h / 2 + t / 2, w, h - t / 2);
  if (mask & 0x08) bar(0, h / 2 - t / 2, w, h / 2 + t / 2);
  if (mask & 0x10) bar(0, t / 2, t, h / 2 - t / 2);
  if (mask & 0x20) bar(w - t, t / 2, w, h / 2 - t / 2);
  if (mask & 0x40) bar(0, 0, w, t);
}

function wire(p: Parts, a: number[], b: number[], sag: number, bulbs: number): void {
  const n = 14;
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
    p.metal.bar(prev, at, 0.012, 0.012, 4, C.dark, false);
    if (bulbs && i % Math.max(1, Math.round(n / bulbs)) === 0 && i < n) p.glow.box(at[0] - 0.06, at[1] - 0.14, at[2] - 0.06, at[0] + 0.06, at[1] - 0.04, at[2] + 0.06, C.lamp, 2.4);
    prev = at;
  }
}

function flag(p: Parts, x: number, y: number, z: number, hex: number, dir: number): void {
  p.metal.bar([x, y - 3, z], [x, y + 0.3, z], 0.04, 0.03, 5, C.steel);
  const c = new Color(hex);
  const pts = [0, 0.6, 1.2, 1.8].map((k, i) => [x + dir * k, y - 0.1 - i * 0.035 + (i % 2) * 0.12, z + (i % 2 ? 0.1 : -0.06)]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    p.dull.inside = null;
    p.dull.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] - 0.55, b[2]], [a[0], a[1] - 0.55, a[2]], c);
    p.dull.quad([a[0], a[1], a[2]], [a[0], a[1] - 0.55, a[2]], [b[0], b[1] - 0.55, b[2]], [b[0], b[1], b[2]], c);
  }
}

export function details(p: Parts): void {
  // Floodlights on the gallery corners and the roof corners, and strings of bulbs across the yard.
  for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
    p.metal.bar([x, L1, z], [x, L1 + 2.8, z], 0.06, 0.05, 6, C.steel);
    lamp(p, x, L1 + 2.7, z, -Math.sign(x), -Math.sign(z), 3.4);
    lamp(p, x, L1 + 2.7, z, -Math.sign(x), 0, 3.4);
  }
  wire(p, [-7, L1 + 2.7, -7], [-24, 6.2, -14], 0.9, 7);
  wire(p, [7, L1 + 2.7, -7], [12.5, L1 + 4.2, -16], 0.5, 4);
  wire(p, [7, L1 + 2.7, 7], [24, 6.4, 9], 1.1, 7);
  wire(p, [-7, L1 + 2.7, 7], [-18, 6.4, 18], 0.8, 5);
  wire(p, [4, L2 + 1.2, 4], [24, 8.8, 17], 1.4, 6);
  flag(p, 12.9, 8.6, -22.4, 0xb04830, 1);
  flag(p, -2.5, L2 + 3.6, 3.7, 0xd0a040, -1);
  flag(p, -23, L1 + 3.5, -4, 0x3f7a78, 1);
  // Numbers: bay numbers on the dock and a tag on the first tank wall.
  for (const [i, x] of [[1, 16], [2, 19.2], [3, 22.2]] as const) digit(p, i, x, SLAB + 0.1, 9.01, 'z+', 0.5, C.cream);
  digit(p, 7, 11, SLAB + 1.1, 20.4, 'z-', 0.5, C.cream);
  for (const [i, x, z] of [[4, -12, -10.01]] as const) digit(p, i, x, SLAB + 1.3, z, 'z-', 0.6, C.cream);
  // Caution signs on the kiln base, in two colours.
  for (const x of [-1.6, 1.0]) p.dull.box(x, SLAB + 0.35, 2.76, x + 0.6, SLAB + 0.8, 2.77, C.hazard);
}
