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

// A concrete wall or bank, with a kick plate at its foot and a cap along its top.
export function concreteWall(p: Parts, b: Box, hex: number): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const body = new Color(hex).multiplyScalar(0.96).getHex();
  p.dull.box(x0, y0, z0, x1, y1, z1, body);
  const e = 0.02;
  if (y0 < 0.01 && y1 - y0 > 0.9) p.metal.box(x0 - e, 0, z0 - e, x1 + e, 0.3, z1 + e, DARK);
  if (y1 - y0 > 0.9) p.dull.box(x0 - e, y1 - 0.12, z0 - e, x1 + e, y1, z1 + e, new Color(hex).multiplyScalar(1.12).getHex());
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
