import { Color } from 'three';
import type { Box, World } from '../world.ts';
import { RIM_FACE, SLAB } from '../yard.ts';
import { armLamp as lamp } from './kit/lamp.ts';
import { C, flat, mix, tone, type Parts, type Rnd } from './yardparts.ts';

// Salt floor: crust plates with cracks between them, and the sides of the slab where a channel cuts it.
export function slabTop(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, z0, z1 } = b;
  p.dull.block(x0, b.y0, z0, x1, b.y1 - 0.03, z1, 0xa89a80, 0.01);
  const n = 1.5;
  const nx = Math.max(1, Math.round((x1 - x0) / n));
  const nz = Math.max(1, Math.round((z1 - z0) / n));
  const gap = 0.025;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = x0 + ((x1 - x0) * i) / nx;
      const c = z0 + ((z1 - z0) * j) / nz;
      const hot = Math.sin(a * 0.31) * Math.cos(c * 0.27);
      const hex = mix(tone(0xe0cda6, r, 0.16), 0xefd6b0, Math.max(0, hot) * 0.5);
      flat(p.dull, a + gap, c + gap, a + (x1 - x0) / nx - gap, c + (z1 - z0) / nz - gap, SLAB, hex);
    }
  }
}

// Paint and stains on the floor, edge angle on the channels, and the scattered grit of a working yard.
export function decals(p: Parts, world: World, r: Rnd): void {
  const y = SLAB + 0.006;
  for (const [x0, x1, z0, z1] of [[-19, 9, 15, 17.4], [8, 10.4, -22, -6]] as const) {
    flat(p.dull, x0, z0, x1, z1, 0.004, 0xe3d8c0);
    const sx = x1 - x0 > z1 - z0;
    // Brine in the channel: a darker, shiny strip down the middle.
    if (sx) p.metal.quad([x0 + 3.5, 0.02, z0 + 0.35], [x0 + 3.5, 0.02, z1 - 0.35], [x1 - 3.5, 0.02, z1 - 0.35], [x1 - 3.5, 0.02, z0 + 0.35], new Color(0x6fa6a0));
    else p.metal.quad([x0 + 0.35, 0.02, z0 + 3.5], [x0 + 0.35, 0.02, z1 - 3.5], [x1 - 0.35, 0.02, z1 - 3.5], [x1 - 0.35, 0.02, z0 + 3.5], new Color(0x6fa6a0));
    for (const [a, c] of sx ? [[z0 - 0.14, z0], [z1, z1 + 0.14]] : [[x0 - 0.14, x0], [x1, x1 + 0.14]]) {
      p.metal.block(sx ? x0 : a, SLAB - 0.02, sx ? a : z0, sx ? x1 : c, SLAB + 0.05, sx ? c : z1, C.tinDark, 0.02);
    }
    for (let t = 0; t < (sx ? x1 - x0 : z1 - z0) - 0.5; t += 0.9) {
      const hex = Math.round(t / 0.9) % 2 ? C.hazard : 0x2a2622;
      if (sx) for (const z of [z0 - 0.4, z1 + 0.14]) flat(p.dull, x0 + t, z, x0 + t + 0.45, z + 0.26, y, hex);
      else for (const x of [x0 - 0.4, x1 + 0.14]) flat(p.dull, x, z0 + t, x + 0.26, z0 + t + 0.45, y, hex);
    }
  }
  // Tyre tracks and oil, laid where traffic would run.
  for (const x of [-3.2, -2.5, 2.4, 3.1]) flat(p.dull, x, -23.6, x + 0.28, -9, y, 0xb9ac92);
  for (const z of [-12.7, -12.0, 11.6, 12.3]) flat(p.dull, 11, z, 24, z + 0.26, y, 0xb9ac92);
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * 44;
    const z = (r() - 0.5) * 44;
    const s = 0.3 + r() * 0.5;
    const hex = i % 3 === 0 ? 0x2b2824 : i % 3 === 1 ? 0xefe8d6 : 0xb5a07c;
    if (world.query(x, z, x, z).some((b) => b.y1 > SLAB + 0.1 && b.x0 < x + s && b.x1 > x && b.z0 < z + s && b.z1 > z)) continue;
    if ((x > -19 && x < 9 && z > 14.5 && z < 18) || (x > 7.5 && x < 11 && z > -22.5 && z < -5.5)) continue;
    flat(p.dull, x, z, x + s * 1.3, z + s, y, hex);
  }
  // Painted lanes and arrows in front of the stairs.
  for (let t = -20; t < 20; t += 1.6) {
    flat(p.dull, t, -22.9, t + 0.7, -22.78, y, 0xd8cfb8);
    flat(p.dull, -23.1, t, -22.98, t + 0.7, y, 0xd8cfb8);
  }
  for (const [ax, az] of [[0, 18.2], [0, 20]]) {
    p.dull.quad([ax - 0.55, y, az + 0.4], [ax + 0.55, y, az + 0.4], [ax, y, az - 0.5], [ax, y, az - 0.5], new Color(C.hazard));
    flat(p.dull, ax - 0.16, az + 0.4, ax + 0.16, az + 1.0, y, C.hazard);
  }
}

// The pit wall: salt strata, with timber shoring, plates, ladders and a lit gantry run, and a sand lip on top.
// `reachable` says a spot on the wall has floor close under it, where a lamp would stand in the way of whoever walks there.
export function rim(p: Parts, half: number, r: Rnd, reachable: (x: number, y: number, z: number) => boolean = () => false): void {
  const h = 9.6;
  const layers: Array<[number, number]> = [];
  for (let y = 0; y < h; ) {
    const t = 0.35 + r() * 0.8;
    layers.push([y, Math.min(h, y + t)]);
    y += t;
  }
  const hexes = [0xe2d6bd, 0xd2bc98, 0xc59d78, 0xdccdb0, 0xb78b66, 0xe8e0cc, 0xcfa987];
  for (let side = 0; side < 4; side++) {
    // Each wall is built as if along +z at the low x side, then turned.
    const turn = (u: number, y: number, d: number): number[] => {
      const k = [[-half + d, u], [half - d, -u], [-u, -half + d], [u, half - d]][side];
      return [k[0], y, k[1]];
    };
    const put = (g: typeof p.dull, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, hex: number, cut = 0.02): void => {
      const a = turn(u0, y0, d0);
      const b = turn(u1, y1, d1);
      g.block(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), hex, cut);
    };
    const seg = 3;
    for (let u = -half; u < half; u += seg) {
      for (const [y0, y1] of layers) {
        put(p.dull, u, u + seg - 0.02, y0, y1 - 0.01, -1.6, RIM_FACE, tone(hexes[Math.floor(r() * hexes.length)], r, 0.14), 0.05);
      }
    }
    // Shoring: a post every six metres with a cross beam and a plate.
    for (let u = -half + 3; u < half; u += 6) {
      put(p.metal, u - 0.14, u + 0.14, 0, h - 0.4, RIM_FACE, RIM_FACE + Math.min(0.18, 0.05), 0x6a4b30, 0.02);
      put(p.metal, u - 0.5, u + 0.5, 2.6, 2.75, RIM_FACE, RIM_FACE + Math.min(0.14, 0.05), 0x6a4b30, 0.02);
      put(p.metal, u - 0.5, u + 0.5, 6.2, 6.35, RIM_FACE, RIM_FACE + Math.min(0.14, 0.05), 0x6a4b30, 0.02);
      put(p.metal, u + 0.3, u + 1.7, 3.2, 5.0, RIM_FACE, RIM_FACE + Math.min(0.1, 0.05), tone(C.tin, r, 0.2), 0.02);
      for (let y = 3.3; y < 5.0; y += 0.28) put(p.metal, u + 0.3, u + 1.7, y, y + 0.1, RIM_FACE, RIM_FACE + Math.min(0.14, 0.05), tone(C.rust, r, 0.2), 0.01);
    }
    // A pipe run and a strip of lamps along the wall.
    put(p.metal, -half, half, 4.1, 4.4, RIM_FACE, RIM_FACE + Math.min(0.35, 0.05), 0x6d5f52, 0.12);
    for (let u = -half + 1.5; u < half; u += 6) {
      const at = turn(u, 4.9, RIM_FACE + 0.05);
      const inward = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
      if (!reachable(at[0] + inward[0] * 0.5, 4.9, at[2] + inward[1] * 0.5)) lamp(p, at[0], 4.9, at[2], inward[0], inward[1]);
    }
    // A ladder up to the lip.
    const lu = [-8, 11, -15, 6][side];
    for (const dx of [0, 0.5]) put(p.metal, lu + dx, lu + dx + 0.05, 0, h - 0.2, RIM_FACE, RIM_FACE + Math.min(0.1, 0.05), C.steel, 0.01);
    for (let y = 0.3; y < h - 0.3; y += 0.32) put(p.metal, lu, lu + 0.55, y, y + 0.04, RIM_FACE, RIM_FACE + Math.min(0.12, 0.05), C.steel, 0.005);
  }
  // The lip: a band of sand and warning posts.
  const o = half + 2;
  p.dull.block(-o, h - 0.05, -o, o, h + 0.1, -half + 0.8, 0xd6bf94, 0.12);
  p.dull.block(-o, h - 0.05, half - 0.8, o, h + 0.1, o, 0xd6bf94, 0.12);
  p.dull.block(-o, h - 0.05, -half + 0.8, -half + 0.8, h + 0.1, half - 0.8, 0xd6bf94, 0.12);
  p.dull.block(half - 0.8, h - 0.05, -half + 0.8, o, h + 0.1, half - 0.8, 0xd6bf94, 0.12);
}
