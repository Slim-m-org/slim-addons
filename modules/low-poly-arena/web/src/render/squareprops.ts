import { OPENINGS } from '../survival/layout.ts';
import { HOUSES, WRECK } from '../survival/squaremap.ts';
import type { Parts } from './stationmesh.ts';

const WAX = 0xe6dcc0;
const FLAME = 0xffc060;
const STAVE = 0x4e3a28;
const HOOP = 0x2a2d31;
const SHEET = 0xb9b4a6;
const SILL = 0.6;

function candle(p: Parts, x: number, y: number, z: number, h: number): void {
  p.dull.block(x - 0.025, y, z - 0.025, x + 0.025, y + h, z + 0.025, WAX, 0.004);
  p.glow.box(x - 0.012, y + h, z - 0.012, x + 0.012, y + h + 0.04, z + 0.012, FLAME, 2.4);
}

function barrel(p: Parts, x: number, z: number, tall: number): void {
  p.dull.bar([x, 0, z], [x, tall, z], 0.31, 0.31, 8, STAVE);
  for (const y of [0.18, tall - 0.18]) p.metal.bar([x, y, z], [x, y + 0.04, z], 0.325, 0.325, 8, HOOP, false);
}

// A body under a sheet: a low lump with a pair of boots out of one end.
function sheeted(p: Parts, x: number, z: number, along: 'x' | 'z'): void {
  const [a, b] = along === 'x' ? [1, 0] : [0, 1];
  const at = (u: number, v: number): [number, number] => [x + a * u + b * v, z + b * u + a * v];
  const box = (u0: number, v0: number, u1: number, v1: number, y1: number, hex: number, g = p.dull): void => {
    const p0 = at(u0, v0);
    const p1 = at(u1, v1);
    g.block(Math.min(p0[0], p1[0]), 0, Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), y1, Math.max(p0[1], p1[1]), hex, 0.03);
  };
  box(-0.8, -0.25, 0.65, 0.25, 0.2, SHEET);
  box(-0.5, -0.2, 0.2, 0.2, 0.3, SHEET);
  box(0.65, -0.16, 0.9, -0.03, 0.1, 0x2a2420);
  box(0.65, 0.03, 0.9, 0.16, 0.1, 0x2a2420);
  box(-0.8, -0.05, -0.74, 0.05, 0.22, 0x6f2a22);
}

// What makes the town somebody's place: candles on the sills, barrels against the houses, the sheeted dead by the wreck. None of it blocks anything.
export function props(p: Parts, rnd: () => number): void {
  OPENINGS.forEach((o, i) => {
    const n = i % 2 === 0 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * 0.35 + (rnd() - 0.5) * 0.1;
      candle(p, o.x + (o.dx === 0 ? off : o.dx * 0.2 + 0.0), SILL, o.z + (o.dz === 0 ? off : o.dz * 0.2), 0.08 + rnd() * 0.1);
    }
  });
  for (const h of HOUSES) {
    barrel(p, h.x1 + 0.42, h.z1 + 0.42, 0.85);
    barrel(p, h.x0 - 0.42, h.z0 - 0.42, 0.7 + rnd() * 0.15);
  }
  const mid = (WRECK[2] + WRECK[3]) / 2;
  sheeted(p, WRECK[0] - 1.4, mid - 2.4, 'x');
  sheeted(p, WRECK[0] - 2, mid + 1.3, 'z');
}
