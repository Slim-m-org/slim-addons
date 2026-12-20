import { OPENINGS, STATIONS } from '../survival/layout.ts';
import { HOUSES, WRECK } from '../survival/squaremap.ts';
import type { Parts } from './stationmesh.ts';

const WAX = 0xe6dcc0;
const FLAME = 0xffc060;
const STAVE = 0x4e3a28;
const HOOP = 0x2a2d31;
const SHEET = 0x8a867a;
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

// A pale slab of fog four metres outside a window, so that what stands in the gap is a dark shape on a lighter ground.
function fogCard(p: Parts, o: (typeof OPENINGS)[number]): void {
  const x = o.x - o.dx * 4;
  const z = o.z - o.dz * 4;
  if (o.dz !== 0) p.glow.box(x - 1.3, 0.1, z - 0.02, x + 1.3, 2.7, z + 0.02, 0x4a5568, -0.15);
  else p.glow.box(x - 0.02, 0.1, z - 1.3, x + 0.02, 2.7, z + 1.3, 0x4a5568, -0.15);
}

// The bell rope hangs in the tower from an iron hook, with a wooden pull at its end.
function rope(p: Parts): void {
  for (const s of STATIONS) {
    if (s.kind !== 'quest' || s.item !== 0) continue;
    const out = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
    const x = s.x + out[0] * 0.5;
    const z = s.z + out[1] * 0.5;
    p.metal.bar([x, 3.4, z], [x, 3.0, z], 0.07, 0.07, 6, 0x23272c);
    p.dull.bar([x, 3.0, z], [x, 1.1, z], 0.032, 0.032, 6, 0x8a7448);
    p.dull.bar([x, 1.45, z], [x, 1.1, z], 0.07, 0.05, 6, 0x6f5c3a);
    p.dull.block(x - 0.07, 0.86, z - 0.07, x + 0.07, 1.1, z + 0.07, 0x4a3a28, 0.01);
  }
}

// A red lantern on an iron arm in each outer quarter.
function lanterns(p: Parts): void {
  for (const s of STATIONS) {
    if (s.kind !== 'quest' || s.item === 0) continue;
    const out = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
    const y = s.y > 0 ? s.y : 1.7;
    const bx = s.x + out[0] * 0.38;
    const bz = s.z + out[1] * 0.38;
    p.metal.bar([s.x, y + 0.45, s.z], [bx, y + 0.45, bz], 0.025, 0.025, 6, 0x23272c);
    p.metal.bar([bx, y + 0.45, bz], [bx, y + 0.3, bz], 0.012, 0.012, 4, 0x23272c);
    p.metal.block(bx - 0.1, y + 0.27, bz - 0.1, bx + 0.1, y + 0.31, bz + 0.1, 0x23272c, 0.01);
    p.metal.block(bx - 0.1, y - 0.04, bz - 0.1, bx + 0.1, y, bz + 0.1, 0x23272c, 0.01);
    p.glow.box(bx - 0.075, y, bz - 0.075, bx + 0.075, y + 0.27, bz + 0.075, 0xe01808, 0);
  }
}

// The generator is a diesel set against the north wall of the terrace: a body, a fuel drum and an exhaust.
function generator(p: Parts): void {
  const s = STATIONS.find((q) => q.kind === 'power');
  if (!s) return;
  const y = s.y;
  const z = s.z - 0.2;
  p.metal.block(s.x - 2.9, y, z - 0.4, s.x - 1.3, y + 0.95, z + 0.4, 0x3a4a30, 0.03);
  p.metal.block(s.x - 2.95, y + 0.95, z - 0.45, s.x - 1.25, y + 1.02, z + 0.45, 0x23272c, 0.02);
  p.metal.bar([s.x - 2.6, y + 1.02, z], [s.x - 2.6, y + 1.9, z], 0.07, 0.06, 6, 0x23272c);
  p.metal.bar([s.x - 1.0, y, z], [s.x - 1.0, y + 0.8, z], 0.28, 0.28, 8, 0x5a2a1c);
  p.metal.block(s.x - 2.4, y + 0.35, z + 0.4, s.x - 1.5, y + 0.62, z + 0.43, 0x23272c, 0.005);
}

// What makes the town somebody's place: candles on the sills, barrels against the houses, the sheeted dead by the wreck. None of it blocks anything.
export function props(p: Parts, rnd: () => number): void {
  rope(p);
  lanterns(p);
  generator(p);
  OPENINGS.forEach((o) => fogCard(p, o));
  OPENINGS.forEach((o, i) => {
    const n = i % 3 === 0 ? 3 : 2;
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
