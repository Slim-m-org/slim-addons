import { GATE_HALF, isOpen, solidBlocks, type Rect } from '../bomb/map.ts';
import type { GeoBuilder } from './geo.ts';
import type { Parts } from './kit/parts.ts';

// Each part of Quarry Gate has its own paint and floor tone, so a player can say where they are by colour alone.
export type Area = 'attack' | 'defend' | 'mid' | 'a' | 'b' | 'west' | 'east';

export function areaOf(x: number, z: number): Area {
  if (z > 26) return 'attack';
  if (z < -26 && Math.abs(x) <= 14) return 'defend';
  if (Math.abs(x) <= 5) return 'mid';
  if (z < -12) return x < 0 ? 'a' : 'b';
  return x < 0 ? 'west' : 'east';
}

interface Paint { band: number; trim: number; floor: [number, number, number] }

const PAINT: Record<Area, Paint> = {
  attack: { band: 0x9c6034, trim: 0x5e3115, floor: [1.1, 0.94, 0.82] },
  defend: { band: 0x4b6fb0, trim: 0x27395c, floor: [0.84, 0.94, 1.12] },
  mid: { band: 0x56627a, trim: 0x2d3444, floor: [0.74, 0.76, 0.8] },
  a: { band: 0xb98a3e, trim: 0x6b4f1e, floor: [1.1, 1.0, 0.8] },
  b: { band: 0x3a8c92, trim: 0x1f4f55, floor: [0.8, 1.0, 1.06] },
  west: { band: 0x7d8a5a, trim: 0x3c4429, floor: [0.94, 1.02, 0.86] },
  east: { band: 0x9e4a3c, trim: 0x4d231c, floor: [1.04, 0.9, 0.86] },
};

// A floor tile's colour is multiplied by this for the part of the map it lies in.
export const floorTint = (x: number, z: number): [number, number, number] => PAINT[areaOf(x, z)].floor;

const CELL = 4;
const PIPE = 0x59616b;
const DARK = 0x2b3038;
const LAMP = 0xffe2b0;

// Draws on one open face of a block: `a0..a1` runs along the wall, and `out` is the way the face looks.
interface Face { axis: 'x' | 'z'; at: number; out: 1 | -1; a0: number; a1: number }

function box(g: GeoBuilder, f: Face, a0: number, a1: number, y0: number, y1: number, deep: number, hex: number, gap = 0.03): void {
  const near = f.at + f.out * gap;
  const far = f.at + f.out * (gap + deep);
  const [d0, d1] = [Math.min(near, far), Math.max(near, far)];
  if (f.axis === 'z') g.box(a0, y0, d0, a1, y1, d1, hex);
  else g.box(d0, y0, a0, d1, y1, a1, hex);
}

// One run of open wall: a kick plate, a painted band in panels, a dark trim line, and a few things fixed to it.
function dressRun(p: Parts, f: Face, paint: Paint, seed: number): void {
  const len = f.a1 - f.a0;
  box(p.metal, f, f.a0, f.a1, 0, 0.42, 0.09, DARK);
  box(p.dull, f, f.a0, f.a1, 2.6, 2.72, 0.1, paint.trim);
  const cells = Math.max(1, Math.round(len / CELL));
  for (let i = 0; i < cells; i++) {
    const c0 = f.a0 + (len * i) / cells;
    const c1 = f.a0 + (len * (i + 1)) / cells;
    if ((i + seed) % 3 !== 2) box(p.dull, f, c0 + 0.25, c1 - 0.25, 1.0, 2.45, 0.07, paint.band);
    else if (c1 - c0 > 2.4) hatch(p, f, (c0 + c1) / 2, paint);
    if ((i + seed) % 4 === 1) lamp(p, f, (c0 + c1) / 2);
    if ((i + seed) % 5 === 3) vent(p, f, (c0 + c1) / 2);
  }
  if (len >= 8) pipe(p, f, f.a0 + 0.4, f.a1 - 0.4);
}

// A dark door set into the wall with a lit frame.
function hatch(p: Parts, f: Face, at: number, paint: Paint): void {
  box(p.metal, f, at - 0.95, at + 0.95, 0, 2.5, 0.08, 0x3a4047);
  box(p.dull, f, at - 0.8, at + 0.8, 0, 2.35, 0.14, 0x20242a);
  box(p.glow, f, at - 0.85, at + 0.85, 2.38, 2.46, 0.16, paint.band);
}

function lamp(p: Parts, f: Face, at: number): void {
  box(p.metal, f, at - 0.35, at + 0.35, 3.5, 3.7, 0.2, 0x474d54);
  box(p.glow, f, at - 0.25, at + 0.25, 3.53, 3.67, 0.23, LAMP);
}

function vent(p: Parts, f: Face, at: number): void {
  box(p.metal, f, at - 0.8, at + 0.8, 3.0, 3.9, 0.1, 0x50575e);
  for (let k = 0; k < 5; k++) box(p.metal, f, at - 0.68, at + 0.68, 3.1 + k * 0.16, 3.18 + k * 0.16, 0.13, DARK);
}

// A pipe run high on the wall, out of everybody's way, held on small brackets.
function pipe(p: Parts, f: Face, a0: number, a1: number): void {
  box(p.metal, f, a0, a1, 4.1, 4.3, 0.22, PIPE);
  for (let a = a0 + 1; a < a1; a += 3.5) box(p.metal, f, a - 0.08, a + 0.08, 3.95, 4.45, 0.26, DARK);
}

// The open faces of one block, cut into runs; a face with floor beside it only in part is split where the floor stops.
function openFaces(r: Rect): Face[] {
  const faces: Array<Omit<Face, 'a0' | 'a1'> & { from: number; to: number }> = [
    { axis: 'z', at: r.z0, out: -1, from: r.x0, to: r.x1 },
    { axis: 'z', at: r.z1, out: 1, from: r.x0, to: r.x1 },
    { axis: 'x', at: r.x0, out: -1, from: r.z0, to: r.z1 },
    { axis: 'x', at: r.x1, out: 1, from: r.z0, to: r.z1 },
  ];
  const out: Face[] = [];
  for (const f of faces) {
    const step = 1;
    let start: number | null = null;
    for (let a = f.from; a < f.to - 1e-6; a += step) {
      const mid = a + step / 2;
      const probe = f.at + f.out * 0.6;
      const open = f.axis === 'z' ? isOpen(mid, probe) : isOpen(probe, mid);
      if (open && start === null) start = a;
      if ((!open || a + step >= f.to - 1e-6) && start !== null) {
        const end = open ? Math.min(f.to, a + step) : a;
        if (end - start >= 2) out.push({ axis: f.axis, at: f.at, out: f.out, a0: start + 0.15, a1: end - 0.15 });
        start = null;
      }
    }
  }
  return out;
}

// Paint, doors, lamps, vents and pipework along every wall that has floor in front of it. Only thin trim stands out of a wall, so nothing here changes where anybody can walk.
export function dressGate(p: Parts): void {
  solidBlocks().forEach((r, n) => {
    for (const f of openFaces(r)) {
      if (Math.abs(f.at) >= GATE_HALF) continue;
      const mid = (f.a0 + f.a1) / 2;
      const [x, z] = f.axis === 'z' ? [mid, f.at + f.out] : [f.at + f.out, mid];
      dressRun(p, f, PAINT[areaOf(x, z)], n);
    }
  });
}
