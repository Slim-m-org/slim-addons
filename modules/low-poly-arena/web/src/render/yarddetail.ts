import { Color } from 'three';
import { L1, L2, SLAB } from '../yard.ts';
import { armLamp as lamp } from './kit/lamp.ts';
import { faceDigit, type Plane } from './kit/wall.ts';
import { C, type Parts } from './yardparts.ts';

// Over this a rider or a walker cannot be standing, so what hangs up here is never drawn where a body could be.
const MAST_TOP = L1 + 3.05;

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
  p.metal.bar([x, y - 3, z], [x, y + 0.3, z], 0.025, 0.02, 5, C.steel);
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
    p.metal.bar([x, L1, z], [x, MAST_TOP, z], 0.025, 0.025, 6, C.steel);
    lamp(p, x, MAST_TOP - 0.1, z, -Math.sign(x), -Math.sign(z), 3.4);
    lamp(p, x, MAST_TOP - 0.1, z, -Math.sign(x), 0, 3.4);
  }
  wire(p, [-7, MAST_TOP - 0.1, -7], [-24, 8.2, -14], 0.6, 7);
  wire(p, [7, MAST_TOP - 0.1, -7], [12.5, 7.4, -16], 0.3, 4);
  wire(p, [7, MAST_TOP - 0.1, 7], [24, 8.4, 9], 0.7, 7);
  wire(p, [-7, MAST_TOP - 0.1, 7], [-18, 8.4, 18], 0.6, 5);
  wire(p, [4, L2 + 1.2, 4], [24, 8.8, 17], 1.4, 6);
  flag(p, 12.9, 8.6, -22.4, 0xb04830, 1);
  flag(p, -2.5, L2 + 3.6, 3.7, 0xd0a040, -1);
  flag(p, -23, L1 + 3.5, -4, 0x3f7a78, 1);
  // Numbers: bay numbers on the dock and a tag on the first tank wall.
  const tag = (d: number, a: number, y: number, at: number, out: 1 | -1, s: number): void => faceDigit(p.dull, { axis: 'z', at, out } as Plane, d, a, y, s, C.cream, 0);
  for (const [i, x] of [[1, 16], [2, 19.2], [3, 22.2]] as const) tag(i, x, SLAB + 0.1, 9.01, 1, 0.5);
  tag(7, 11 + 0.3, SLAB + 1.1, 20.4, -1, 0.5);
  tag(4, -12 + 0.36, SLAB + 1.3, -10.01, -1, 0.6);
  // Caution signs on the kiln base, in two colours.
  for (const x of [-1.6, 1.0]) p.dull.box(x, SLAB + 0.35, 2.55, x + 0.6, SLAB + 0.8, 2.56, C.hazard);
}
