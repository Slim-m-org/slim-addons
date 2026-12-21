import { Color } from 'three';
import type { World } from '../world.ts';
import type { GeoBuilder } from './geo.ts';
import type { MapMeshes, Parts } from './kit/parts.ts';
import { separate } from './separate.ts';

export type { MapMeshes, Parts };

const DARK = 0x2b3038;

export function wedge(g: GeoBuilder, r: World['ramps'][number], hex: number): void {
  const base = new Color(hex);
  const { x0, x1, z0, z1, yHi, yLo } = r;
  const p = (x: number, y: number, z: number): number[] => [x, y, z];
  g.inside = [(x0 + x1) / 2, yLo + (yHi - yLo) * 0.3, (z0 + z1) / 2];
  const side = base.clone().multiplyScalar(0.85);
  if (r.axis === 'z') {
    const hz = r.hiAt;
    const lz = r.hiAt === z0 ? z1 : z0;
    g.quad(p(x0, yHi, hz), p(x0, yLo, lz), p(x1, yLo, lz), p(x1, yHi, hz), base);
    for (const x of [x0, x1]) g.tri(p(x, yLo, hz), p(x, yLo, lz), p(x, yHi, hz), side);
    g.quad(p(x0, yLo, hz), p(x0, yHi, hz), p(x1, yHi, hz), p(x1, yLo, hz), side);
  } else {
    const hx = r.hiAt;
    const lx = r.hiAt === x0 ? x1 : x0;
    g.quad(p(hx, yHi, z0), p(hx, yHi, z1), p(lx, yLo, z1), p(lx, yLo, z0), base);
    for (const z of [z0, z1]) g.tri(p(hx, yLo, z), p(hx, yHi, z), p(lx, yLo, z), side);
    g.quad(p(hx, yLo, z0), p(hx, yLo, z1), p(hx, yHi, z1), p(hx, yHi, z0), side);
  }
  g.inside = null;
}

// Treads across a ramp, and a kerb along each side.
export function rampTrim(p: Parts, r: World['ramps'][number], rails: number): void {
  const along = r.axis;
  const lo = along === 'z' ? (r.hiAt === r.z0 ? r.z1 : r.z0) : r.hiAt === r.x0 ? r.x1 : r.x0;
  const len = Math.abs(lo - r.hiAt);
  const sign = Math.sign(lo - r.hiAt);
  const [s0, s1] = along === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
  const n = Math.round(len / 0.62);
  const y = (t: number): number => r.yHi + (r.yLo - r.yHi) * t;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const c = r.hiAt + sign * len * t;
    const h = y(t);
    if (along === 'z') p.metal.box(s0 + 0.15, h - 0.04, c - 0.035, s1 - 0.15, h + 0.018, c + 0.035, rails);
    else p.metal.box(c - 0.035, h - 0.04, s0 + 0.15, c + 0.035, h + 0.018, s1 - 0.15, rails);
  }
  for (const s of [s0 + 0.05, s1 - 0.05]) {
    const a = along === 'z' ? [s, r.yHi - 0.02, r.hiAt] : [r.hiAt, r.yHi - 0.02, s];
    const b = along === 'z' ? [s, r.yLo - 0.02, lo] : [lo, r.yLo - 0.02, s];
    p.metal.bar(a, b, 0.05, 0.05, 6, rails);
  }
}

// Concrete tiles over the whole map, with a drain grate here and there.
export function tiles(p: Parts, half: number, rnd: () => number, tint?: (x: number, z: number) => [number, number, number], grateAt: (x: number, z: number) => boolean = () => true): void {
  const n = 16;
  const s = (half * 2) / n;
  const gap = 0.025;
  const base = new Color(0x8f8d86);
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number, c: Color): void => p.dull.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c);
  flat(-half, -half, half, half, -0.02, new Color(0x3d3c39));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = -half + i * s;
      const z0 = -half + j * s;
      const tile = base.clone().multiplyScalar(0.92 + rnd() * 0.15);
      const t = tint?.(x0 + s / 2, z0 + s / 2);
      if (t) tile.multiply(new Color(t[0], t[1], t[2]));
      flat(x0 + gap, z0 + gap, x0 + s - gap, z0 + s - gap, 0, tile);
      if (rnd() < 0.12 && grateAt(x0 + s / 2, z0 + s / 2)) {
        const cx = x0 + s / 2;
        const cz = z0 + s / 2;
        p.metal.block(cx - 0.45, -0.02, cz - 0.45, cx + 0.45, 0.012, cz + 0.45, 0x5d6165, 0.01);
        for (let k = -3; k <= 3; k++) p.metal.box(cx - 0.36, 0.012, cz + k * 0.11 - 0.025, cx + 0.36, 0.016, cz + k * 0.11 + 0.025, DARK);
      }
    }
  }
}

// Trim drawn flush with a wall flickers against it, so every map goes through this once.
export function apart(m: MapMeshes): MapMeshes {
  separate([m.dull, m.metal, m.glow]);
  return m;
}
