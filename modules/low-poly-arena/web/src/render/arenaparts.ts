import type { Box } from '../world.ts';
import type { Parts } from './kit/parts.ts';

const DARK = 0x2b3038;
const CYAN = 0x4fe6ff;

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
