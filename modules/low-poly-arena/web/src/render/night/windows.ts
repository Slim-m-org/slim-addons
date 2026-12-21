import { Color } from 'three';
import type { GeoBuilder } from '../geo.ts';
import { lit, shell, type Parts } from './kit.ts';

// A wall face a window is put on: the wall runs along x when `alongX`, its plane is at `o`, and it looks towards `side`.
export interface Face { alongX: boolean; o: number; side: 1 | -1 }
export type WindowKind = 'plain' | 'lit' | 'half' | 'shutters' | 'boarded' | 'broken';
export interface WindowSpec { u: number; half: number; v0: number; v1: number; kind: WindowKind; trim: number; glass: number; warm: number }

const GLINT = 0x7f9cc4;
const GRIME = 0x1a1612;
const SHUTTER = 0x4c6a5a;
const BOARD = 0x5e4630;

type Put = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, hex: number, g?: GeoBuilder) => void;

// Puts boxes on a face by their place along it, their height and how far they stand off the wall: the side against the wall is never drawn.
function putOn(f: Face, defaultGeo: GeoBuilder): Put {
  return (u0, u1, v0, v1, d0, d1, hex, g = defaultGeo) => {
    const a = f.o + f.side * d0;
    const b = f.o + f.side * d1;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const back = f.side > 0 ? 0 : 1;
    if (f.alongX) shell(g, [u0, v0, lo, u1, v1, hi], hex, [back ? 'z1' : 'z0']);
    else shell(g, [lo, v0, u0, hi, v1, u1], hex, [back ? 'x1' : 'x0']);
  };
}

// A board across the opening at a slant: a prism whose front is a parallelogram.
function slant(f: Face, g: GeoBuilder, a: [number, number], b: [number, number], thick: number, d0: number, d1: number, hex: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n: [number, number] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  const pts = [[a[0] + n[0] * thick, a[1] + n[1] * thick], [b[0] + n[0] * thick, b[1] + n[1] * thick], [b[0] - n[0] * thick, b[1] - n[1] * thick], [a[0] - n[0] * thick, a[1] - n[1] * thick]];
  const at = (q: number[], d: number): number[] => (f.alongX ? [q[0], q[1], f.o + f.side * d] : [f.o + f.side * d, q[1], q[0]]);
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.inside = at(mid, (d0 + d1) / 2);
  const c = new Color(hex);
  g.quad(at(pts[0], d1), at(pts[1], d1), at(pts[2], d1), at(pts[3], d1), c);
  for (let i = 0; i < 4; i++) g.quad(at(pts[i], d0), at(pts[(i + 1) % 4], d0), at(pts[(i + 1) % 4], d1), at(pts[i], d1), c.clone().multiplyScalar(0.8 + 0.1 * i));
  g.inside = null;
}

// A flat pane on the face: one quad, for glass has no thickness worth drawing.
function pane(f: Face, g: GeoBuilder, u0: number, u1: number, v0: number, v1: number, hex: number): void {
  const at = (u: number, v: number): number[] => (f.alongX ? [u, v, f.o + f.side * 0.012] : [f.o + f.side * 0.012, v, u]);
  g.inside = at((u0 + u1) / 2, (v0 + v1) / 2).map((q, i) => q - (f.alongX ? (i === 2 ? f.side : 0) : (i === 0 ? f.side : 0)));
  g.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), new Color(hex));
  g.inside = null;
}

// A window with a frame, a sill and a pane that is dark glass, lit from inside, shuttered, boarded over or broken.
export function windowOn(p: Parts, f: Face, w: WindowSpec): void {
  const dull = putOn(f, p.dull);
  const { u, half, v0, v1 } = w;
  const u0 = u - half;
  const u1 = u + half;
  const mid = (v0 + v1) / 2;
  const glowing = w.kind === 'lit' || w.kind === 'half';
  if (glowing) {
    const from = w.kind === 'half' ? u : u0;
    pane(f, p.glow, from, u1, v0, mid, lit(w.warm, 0.5));
    pane(f, p.glow, from, u1, mid, v1, lit(w.warm, 0.9));
    if (w.kind === 'half') pane(f, p.glow, u0, u, v0, v1, lit(w.glass, 0.075));
  } else if (w.kind === 'boarded') pane(f, p.dull, u0, u1, v0, v1, GRIME);
  else pane(f, p.glow, u0, u1, v0, v1, lit(w.glass, 0.075));
  if (w.kind === 'plain' && w.glass % 3 === 0) slant(f, p.glow, [u0 + 0.25 * half, v0 + 0.08], [u0 + 0.9 * half, v1 - 0.08], 0.03, 0.012, 0.016, lit(GLINT, 0.2));
  const bar = 0.06;
  const out = 0.045;
  dull(u0 - bar, u0, v0, v1 + bar, 0, out, w.trim);
  dull(u1, u1 + bar, v0, v1 + bar, 0, out, w.trim);
  dull(u0, u1, v1, v1 + bar, 0, out, w.trim);
  dull(u0 - 0.1, u1 + 0.1, v0 - bar - 0.04, v0, 0, 0.09, w.trim);
  if (w.kind !== 'shutters' && w.kind !== 'boarded') dull(u - 0.018, u + 0.018, v0, v1, 0.012, 0.03, w.trim);
  if (w.kind === 'shutters') {
    for (const [a, b] of [[u0 - 0.16, u - 0.02], [u + 0.02, u1 + 0.16]]) {
      dull(a, b, v0 - 0.04, v1 + 0.04, 0.03, 0.08, SHUTTER);
      for (let k = 1; k < 5; k++) dull(a + 0.02, b - 0.02, v0 - 0.04 + ((v1 - v0 + 0.08) * k) / 5, v0 - 0.02 + ((v1 - v0 + 0.08) * k) / 5, 0.08, 0.1, new Color(SHUTTER).multiplyScalar(0.7).getHex());
    }
  } else if (w.kind === 'boarded') {
    for (const [a, b] of [[0.18, 0.18], [0.52, 0.5], [0.84, 0.86]] as const) dull(u0 - 0.12, u1 + 0.12, v0 + (v1 - v0) * a, v0 + (v1 - v0) * a + 0.15, 0.05, 0.1 + b * 0.02, BOARD);
    slant(f, p.dull, [u0 - 0.1, v0 + 0.1], [u1 + 0.1, v1 - 0.1], 0.07, 0.1, 0.14, new Color(BOARD).multiplyScalar(1.15).getHex());
  } else if (w.kind === 'broken') {
    for (const [a, b] of [[0.1, 0.95], [0.9, 0.9]] as const) slant(f, p.dull, [u0 + a * half * 2, v1], [u0 + b * half * 2 - 0.08, v1 - 0.28], 0.025, 0.012, 0.03, new Color(w.glass).multiplyScalar(2.2).getHex());
  }
}
