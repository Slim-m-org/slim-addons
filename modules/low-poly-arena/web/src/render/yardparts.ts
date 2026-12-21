import { Color } from 'three';
import type { Box } from '../world.ts';
import type { GeoBuilder } from './geo.ts';

import type { Parts, Rnd } from './kit/parts.ts';

export type { Parts, Rnd };

export const C = {
  rust: 0x9a4a2c, rustDark: 0x6d3320, ochre: 0xc3964a, teal: 0x4d7f78, blue: 0x3f5e7a, salt: 0xe6dec9, sand: 0xc7ab80, steel: 0x868c92,
  dark: 0x26231f, hazard: 0xe0a82c, concrete: 0xb0a690, tin: 0x9b9f9a, tinDark: 0x6c7074, wood: 0xa97c48, woodDark: 0x7a5530, lamp: 0xffd9a0, cream: 0xdbd0b4,
};

const shade = (hex: number, k: number): number => new Color(hex).multiplyScalar(k).getHex();
export const mix = (a: number, b: number, t: number): number => new Color(a).lerp(new Color(b), t).getHex();
export const tone = (hex: number, r: Rnd, spread = 0.12): number => shade(hex, 1 - spread / 2 + r() * spread);

// A flat quad facing up, at height y.
export function flat(g: GeoBuilder, x0: number, z0: number, x1: number, z1: number, y: number, hex: number): void {
  g.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], new Color(hex));
}

// Corrugated sheet standing on `y0`, running along x or z: slats alternate in depth and tone.
export function sheetFace(p: Parts, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, hex: number, r: Rnd, rusty = 0.4): void {
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const n = Math.max(2, Math.round(len / 0.26));
  const h = y1 - y0;
  for (let i = 0; i < n; i++) {
    const a = (len * i) / n;
    const c = (len * (i + 1)) / n - 0.012;
    const k = i % 2 ? 0.04 : -0.03;
    const wave = 0.5 + 0.5 * Math.sin(i * 0.55 + len);
    const lowRust = mix(hex, C.rust, rusty * (0.45 + 0.4 * wave));
    const split = y0 + h * (0.2 + 0.22 * wave);
    const col = tone(hex, r, 0.1);
    for (const [ya, yb, base] of [[y0, split, lowRust], [split, y1, col]] as const) {
      if (alongX) p.metal.block(x0 + a, ya, z0, x0 + c, yb, z1, base, 0.012, k);
      else p.metal.block(x0, ya, z0 + a, x1, yb, z0 + c, base, 0.012, k);
    }
  }
}

// A vertical streak of rust running down from a fixing, laid on a face.
function streak(g: GeoBuilder, x: number, y: number, z: number, along: 'x' | 'z', side: number, len: number, hex: number): void {
  const w = 0.07;
  const d = 0.012;
  if (along === 'x') g.box(x - w, y - len, z + side * d, x + w, y, z + side * (d + 0.006), hex);
  else g.box(x + side * d, y - len, z - w, x + side * (d + 0.006), y, z + w, hex);
}

export function sheetWall(p: Parts, b: Box, hex: number, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  p.dull.box(x0 + 0.02, y0, z0 + 0.02, x1 - 0.02, y1, z1 - 0.02, C.dark);
  sheetFace(p, x0, x1, z0, z1, y0 + 0.12, y1 - 0.1, hex, r, 0.5);
  p.metal.block(x0 - 0.03, y0, z0 - 0.03, x1 + 0.03, y0 + 0.14, z1 + 0.03, C.tinDark, 0.03);
  p.metal.block(x0 - 0.04, y1 - 0.1, z0 - 0.04, x1 + 0.04, y1 + 0.02, z1 + 0.04, C.tinDark, 0.03);
  const len = alongX ? x1 - x0 : z1 - z0;
  const posts = Math.max(2, Math.round(len / 2.4) + 1);
  for (let i = 0; i < posts; i++) {
    const t = (len * i) / (posts - 1);
    const lo = Math.min(Math.max(t - 0.07, 0), len - 0.14);
    if (alongX) p.metal.block(x0 + lo, y0, z0 - 0.05, x0 + lo + 0.14, y1, z1 + 0.05, C.steel, 0.025);
    else p.metal.block(x0 - 0.05, y0, z0 + lo, x1 + 0.05, y1, z0 + lo + 0.14, C.steel, 0.025);
    const mid = alongX ? x0 + lo + 0.07 : z0 + lo + 0.07;
    for (const s of [-1, 1]) {
      if (alongX) streak(p.dull, mid, y1 - 0.2, s > 0 ? z1 : z0, 'x', s, 0.8 + r() * 1.2, C.rustDark);
      else streak(p.dull, s > 0 ? x1 : x0, y1 - 0.2, mid, 'z', s, 0.8 + r() * 1.2, C.rustDark);
    }
  }
}

// Handrail panel: a solid kick sheet to the height of the box, a top pipe, and posts.
export function railPanel(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  // Bars, not a plate: shots and sight pass between them.
  const hex = mix(C.ochre, C.rust, 0.3 + r() * 0.3);
  for (const h of [0.36, 0.66]) {
    const y = y0 + (y1 - y0) * h;
    p.metal.bar(alongX ? [x0, y, mz] : [mx, y, z0], alongX ? [x1, y, mz] : [mx, y, z1], 0.026, 0.026, 6, hex);
  }
  p.metal.bar(alongX ? [x0, y1 - 0.05, mz] : [mx, y1 - 0.05, z0], alongX ? [x1, y1 - 0.05, mz] : [mx, y1 - 0.05, z1], 0.045, 0.045, 6, C.steel);
  const n = Math.max(2, Math.round(len / 1.1) + 1);
  for (let i = 0; i < n; i++) {
    const t = (len * i) / (n - 1);
    const c = alongX ? [x0 + t, mz] : [mx, z0 + t];
    p.metal.block(c[0] - 0.05, y0, c[1] - 0.05, c[0] + 0.05, y1, c[1] + 0.05, C.tinDark, 0.015);
  }
}

// A steel column: web and flanges on a plate, with bolts.
export function column(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = x1 - x0;
  p.metal.block(x0, y0, z0, x1, y1, z1, C.tinDark, 0.03);
  p.metal.block(x0 - 0.05, y0, z0 - 0.05, x1 + 0.05, y0 + 0.14, z1 + 0.05, C.dark, 0.03);
  if (y1 - y0 > 1) p.metal.block(x0 - 0.06, y1 - 0.14, z0 - 0.06, x1 + 0.06, y1, z1 + 0.06, C.dark, 0.03);
  for (const [cx, cz] of [[x0 - 0.04, z0 - 0.04], [x1 + 0.04, z0 - 0.04], [x0 - 0.04, z1 + 0.04], [x1 + 0.04, z1 + 0.04]]) p.metal.box(cx - 0.035, y0 + 0.14, cz - 0.035, cx + 0.035, y0 + 0.2, cz + 0.035, C.steel);
  // Flange ribs up the long faces.
  p.metal.block(x0 - 0.03, y0 + 0.14, z0 + w * 0.3, x0, y1 - 0.14, z1 - w * 0.3, C.steel, 0.01);
  p.metal.block(x1, y0 + 0.14, z0 + w * 0.3, x1 + 0.03, y1 - 0.14, z1 - w * 0.3, C.steel, 0.01);
}
