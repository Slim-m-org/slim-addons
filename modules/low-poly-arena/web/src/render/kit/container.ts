import { Color } from 'three';
import type { Box } from '../../world.ts';
import type { GeoBuilder } from '../geo.ts';
import type { Parts, Rnd } from './parts.ts';

const shade = (hex: number, k: number): number => new Color(hex).multiplyScalar(k).getHex();
const mix = (a: number, b: number, t: number): number => new Color(a).lerp(new Color(b), t).getHex();
const STEEL = 0x868c92;
const RUST = 0x9a4a2c;
const CREAM = 0xdbd0b4;

// Corrugation: ribs across a box along its long side, `lo` and `hi` bounding them in the other axis.
function ribs(g: GeoBuilder, b: Box, alongX: boolean, n: number, half: number, y0: number, y1: number, hex: (i: number) => number, cut: number, shadeOf: number, inset = 0): void {
  const { x0, x1, z0, z1 } = b;
  const len = alongX ? x1 - x0 : z1 - z0;
  for (let i = 0; i < n; i++) {
    const c = inset + ((len - 2 * inset) * (i + 0.5)) / n;
    if (alongX) g.block(x0 + c - half, y0, z0 + 0.01, x0 + c + half, y1, z1 - 0.01, hex(i), cut, shadeOf);
    else g.block(x0 + 0.01, y0, z0 + c - half, x1 - 0.01, y1, z0 + c + half, hex(i), cut, shadeOf);
  }
}

// One wall or the roof of a container that is open at both ends: a plate, ribs along it, and a frame on the ends.
export function containerShell(p: Parts, b: Box, hex: number): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const body = shade(hex, 0.85);
  const frame = shade(hex, 0.62);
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

// A closed container: a body, worn ribs, a frame, door rods on both ends and a stencil.
export function closedContainer(p: Parts, b: Box, hex: number, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const wide = alongX ? z1 - z0 : x1 - x0;
  const body = shade(hex, 0.94 + r() * 0.12);
  p.metal.box(x0 + 0.06, y0 + 0.1, z0 + 0.06, x1 - 0.06, y1 - 0.06, z1 - 0.06, shade(body, 0.8));
  const worn = (): number => (r() < 0.22 ? mix(body, RUST, 0.6) : r() < 0.4 ? shade(body, 0.9) : body);
  ribs(p.metal, b, alongX, Math.round(len / 0.3), 0.07, y0 + 0.14, y1 - 0.04, worn, 0.035, 0.04, 0.12);
  const f = 0.14;
  const frame = shade(hex, 0.6);
  for (const x of [x0, x1 - f]) for (const z of [z0, z1 - f]) p.metal.block(x, y0, z, x + f, y1, z + f, frame, 0.02);
  for (const y of [y0, y1 - f]) {
    for (const z of [z0, z1 - f]) p.metal.block(x0 + f, y, z, x1 - f, y + f, z + f, frame, 0.02);
    for (const x of [x0, x1 - f]) p.metal.block(x, y, z0 + f, x + f, y + f, z1 - f, frame, 0.02);
  }
  for (const k of [0.3, 0.42, 0.58, 0.7]) {
    const o = wide * k;
    for (const s of [0, 1]) {
      const a = alongX ? [s ? x1 + 0.005 : x0 - 0.005, y0 + 0.18, z0 + o] : [x0 + o, y0 + 0.18, s ? z1 + 0.005 : z0 - 0.005];
      p.metal.bar(a, [a[0], y1 - 0.18, a[2]], 0.022, 0.022, 6, STEEL);
    }
  }
  const mid = (y1 + y0) / 2;
  if (alongX) p.dull.box(x0 + len * 0.2, mid + 0.2, z1 + 0.004, x0 + len * 0.55, mid + 0.5, z1 + 0.012, CREAM);
  else p.dull.box(x1 + 0.004, mid + 0.2, z0 + len * 0.2, x1 + 0.012, mid + 0.5, z0 + len * 0.55, CREAM);
}
