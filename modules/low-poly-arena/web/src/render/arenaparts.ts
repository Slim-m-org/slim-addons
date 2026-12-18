import { Color } from 'three';
import type { Box } from '../world.ts';
import type { GeoBuilder } from './geo.ts';

interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }

const DARK = 0x2b3038;
const CYAN = 0x4fe6ff;
const BOARD = 0xa9713d;
const FRAME = 0x83532b;

// A plain crate for the stacks you climb: boards, corner posts and bands, in a tenth of the triangles of the slatted one.
export function crateLite(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = 0.1;
  p.dull.box(x0 + 0.03, y0, z0 + 0.03, x1 - 0.03, y1, z1 - 0.03, BOARD);
  for (const x of [x0, x1 - w]) for (const z of [z0, z1 - w]) p.dull.box(x, y0, z, x + w, y1, z + w, FRAME);
  const bands = [y0, ...(y1 - y0 > 1.5 ? [(y0 + y1) / 2 - w / 2] : []), y1 - w];
  for (const y of bands) {
    p.dull.box(x0 + w, y, z0, x1 - w, y + w, z0 + 0.05, FRAME);
    p.dull.box(x0 + w, y, z1 - 0.05, x1 - w, y + w, z1, FRAME);
    p.dull.box(x0, y, z0 + w, x0 + 0.05, y + w, z1 - w, FRAME);
    p.dull.box(x1 - 0.05, y, z0 + w, x1, y + w, z1 - w, FRAME);
  }
}

// One wall or the roof of a container that is open at both ends: a plate, ribs along it, and a frame on the ends.
export function containerShell(p: Parts, b: Box, hex: number): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const body = new Color(hex).multiplyScalar(0.85).getHex();
  const frame = new Color(hex).multiplyScalar(0.62).getHex();
  const roof = y1 - y0 < Math.min(x1 - x0, z1 - z0);
  const alongZ = z1 - z0 > x1 - x0;
  p.metal.box(x0 + 0.02, y0 + 0.02, z0 + 0.02, x1 - 0.02, y1 - 0.02, z1 - 0.02, body);
  const len = alongZ ? z1 - z0 : x1 - x0;
  const n = Math.round(len / 0.45);
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) * len) / n;
    const h = 0.07;
    if (alongZ) p.metal.box(x0, y0 + (roof ? 0 : 0.14), z0 + c - h, x1, y1 - (roof ? 0 : 0.14), z0 + c + h, body, 0.06);
    else p.metal.box(x0 + c - h, y0 + (roof ? 0 : 0.14), z0, x0 + c + h, y1 - (roof ? 0 : 0.14), z1, body, 0.06);
  }
  const f = 0.16;
  if (alongZ) for (const z of [z0, z1 - f]) p.metal.box(x0, y0, z, x1, y1, z + f, frame);
  else for (const x of [x0, x1 - f]) p.metal.box(x, y0, z0, x + f, y1, z1, frame);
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
      const out = side ? 1 : -1;
      const put = (a: number, c: number, ya: number, yb: number, deep: number, hex: number, shade: number): void => {
        const [d0, d1] = [Math.min(at - out * 0.02, at + out * deep), Math.max(at - out * 0.02, at + out * deep)];
        if (alongX) p.dull.block(a, ya, d0, c, yb, d1, hex, 0.015, shade);
        else p.dull.block(d0, ya, a, d1, yb, c, hex, 0.015, shade);
      };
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

const BARK = 0x5d4631;
const WOOD = 0x8f6b45;
const MOSS = 0x5f7a37;

// A fallen trunk you can crawl through: pale wood inside and at the ends, bark strips around the outside, moss on top.
export function hollowLog(p: Parts, x: number, z: number, alongX: boolean, ground: number): void {
  const half = 3.2;
  const put = (a0: number, a1: number, y0: number, y1: number, hex: number, l0 = -half, l1 = half, cut = 0.02, shade = 0): void => {
    if (alongX) p.dull.block(x + l0, ground + y0, z + a0, x + l1, ground + y1, z + a1, hex, cut, shade);
    else p.dull.block(x + a0, ground + y0, z + l0, x + a1, ground + y1, z + l1, hex, cut, shade);
  };
  put(0.5, 0.98, -0.5, 1.4, WOOD);
  put(-0.98, -0.5, -0.5, 1.4, WOOD);
  put(-0.9, 0.9, 1.25, 1.86, WOOD);
  // Each strip is cut into plates of its own length, so the bark does not line up.
  const strip = (a0: number, a1: number, y0: number, y1: number, k: number): void => {
    const cuts = [-half + 0.07 + (k % 3) * 0.05, -1.4 + ((k * 7) % 5) * 0.3, 1.1 + ((k * 3) % 5) * 0.25, half - 0.07 - (k % 2) * 0.08];
    for (let i = 0; i < 3; i++) put(a0, a1, y0, y1, BARK, cuts[i], cuts[i + 1] - 0.03, 0.05, (((k + i) * 5) % 7) * 0.035 - 0.1);
  };
  [[-0.5, 0.15, 1.09], [0.15, 0.62, 1.11], [0.62, 1.08, 1.12], [1.08, 1.5, 1.1], [1.5, 1.95, 1.08]].forEach(([y0, y1, out], k) => {
    strip(0.86, out, y0, y1, k);
    strip(-out, -0.86, y0, y1, k + 3);
  });
  [[-1.09, -0.66, 1.97], [-0.66, -0.26, 2], [-0.26, 0.14, 2.02], [0.14, 0.54, 2], [0.54, 1.09, 1.98]].forEach(([a0, a1, top], k) => strip(a0, a1, 1.78, top, k + 1));
  put(-0.45, 0.3, 1.9, 2.04, MOSS, -2.2, -0.9, 0.05);
  put(0, 0.62, 1.88, 2.03, MOSS, 0.5, 1.9, 0.05, -0.05);
}

// A platform: plates with seams on top, beams under it and a lit strip round the edge.
export function gantrySlab(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.dull.box(x0, y0, z0, x1, y1 - 0.04, z1, 0x565c70);
  p.dull.box(x0, y1 - 0.04, z0, x1, y1, z1, 0x7b8196);
  const n = Math.round((x1 - x0) / 1.25);
  for (let i = 1; i < n; i++) {
    p.metal.box(x0 + ((x1 - x0) * i) / n - 0.02, y1 - 0.04, z0, x0 + ((x1 - x0) * i) / n + 0.02, y1, z1, DARK);
    p.metal.box(x0, y1 - 0.04, z0 + ((z1 - z0) * i) / n - 0.02, x1, y1, z0 + ((z1 - z0) * i) / n + 0.02, DARK);
  }
  for (let i = 0; i <= n; i++) {
    const c = x0 + ((x1 - x0) * i) / n;
    p.metal.box(Math.max(x0, c - 0.1), y0, z0, Math.min(x1, c + 0.1), y0 + 0.14, z1, 0x3e4452);
  }
  p.metal.box(x0, y0, z0, x1, y0 + 0.14, z0 + 0.14, 0x3e4452);
  p.metal.box(x0, y0, z1 - 0.14, x1, y0 + 0.14, z1, 0x3e4452);
  p.glow.box(x0 + 0.4, y0 + 0.2, z0, x1 - 0.4, y0 + 0.26, z0 + 0.03, CYAN, 0.9);
  p.glow.box(x0, y0 + 0.2, z0 + 0.4, x0 + 0.03, y0 + 0.26, z1 - 0.4, CYAN, 0.9);
}
