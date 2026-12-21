import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GATE_HALF, SITES, type Site } from '../bomb/map.ts';
import type { World } from '../world.ts';
import type { GeoBuilder } from './geo.ts';
import { dressGate, floorTint } from './gatedress.ts';
import { arenaBuildings } from './arenamesh.ts';
import { meshesOf, newParts, type MapMeshes, type Parts } from './kit/parts.ts';
import { tiles } from './mapmesh.ts';

type Pt = [number, number];

// Letters as strokes in a box one unit tall, so the same shape is painted on the floor and lit on a wall.
const poly = (pts: Pt[]): Pt[][] => pts.slice(1).map((q, i) => [pts[i], q]);
const LETTERS: Record<string, Pt[][]> = {
  A: [...poly([[0, 0], [0.36, 1], [0.72, 0]]), ...poly([[0.15, 0.36], [0.57, 0.36]])],
  B: [...poly([[0, 0], [0, 1], [0.5, 1], [0.58, 0.9], [0.58, 0.6], [0.5, 0.52], [0, 0.52]]), ...poly([[0.5, 0.52], [0.64, 0.44], [0.64, 0.1], [0.54, 0], [0, 0]])],
};
const LETTER_W = 0.72;
const STROKE = 0.13;

// A quad turned to face `want`, whichever order its corners came in.
function facingQuad(g: GeoBuilder, c: number[][], want: number[], color: Color): void {
  const [a, b, d] = [c[0], c[1], c[2]];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const ok = n[0] * want[0] + n[1] * want[1] + n[2] * want[2] > 0;
  if (ok) g.quad(c[0], c[1], c[2], c[3], color);
  else g.quad(c[3], c[2], c[1], c[0], color);
}

// Draws a letter on a plane: `place` turns letter units into a point of the world, `normal` is the way the plane faces.
function letter(g: GeoBuilder, ch: string, place: (u: number, v: number) => number[], normal: number[], color: Color): void {
  const h = STROKE / 2;
  const strokes = LETTERS[ch] ?? [];
  for (const [[u0, v0], [u1, v1]] of strokes) {
    const len = Math.hypot(u1 - u0, v1 - v0);
    const du = (u1 - u0) / len;
    const dv = (v1 - v0) / len;
    facingQuad(g, [place(u0 - dv * h, v0 + du * h), place(u1 - dv * h, v1 + du * h), place(u1 + dv * h, v1 - du * h), place(u0 + dv * h, v0 - du * h)], normal, color);
  }
  // A square joint at each vertex, so a turn is filled and a free end is square without a spike.
  const k = h;
  const joints = new Set(strokes.flatMap((st) => st.map((q) => q.join(','))));
  for (const key of joints) {
    const [cu, cv] = key.split(',').map(Number);
    for (const [sx, sy] of [[1, 0]]) {
      const [ex, ey, fx, fy] = [sx * k, sy * k, -sy * k, sx * k];
      facingQuad(g, [place(cu - ex - fx, cv - ey - fy), place(cu + ex - fx, cv + ey - fy), place(cu + ex + fx, cv + ey + fy), place(cu - ex + fx, cv - ey + fy)], normal, color);
    }
  }
}

// A letter painted on the floor, readable for somebody walking north.
function floorLetter(p: Parts, ch: string, cx: number, cz: number, size: number, hex: number): void {
  const y = 0.012;
  const place = (u: number, v: number): number[] => [cx + (u - LETTER_W / 2) * size, y, cz - (v - 0.5) * size];
  letter(p.dull, ch, place, [0, 1, 0], new Color(hex).multiplyScalar(0.85));
}

// The edge of a site: dashes of its colour and dark paint along each side, like the warning paint on the arena deck, and a bracket at each corner.
function siteBorder(p: Parts, s: Site): void {
  const { x0, x1, z0, z1 } = s.zone;
  const y = 0.01;
  const w = 0.3;
  const c = new Color(s.color).multiplyScalar(0.85);
  const dark = new Color(0x2a2e33);
  const flat = (a: number, b: number, e: number, f: number, k: Color): void => facingQuad(p.dull, [[a, y, b], [a, y, f], [e, y, f], [e, y, b]], [0, 1, 0], k);
  const dash = 0.9;
  for (const [alongX, fixed0, fixed1, from, to] of [[true, z0, z0 + w, x0, x1], [true, z1 - w, z1, x0, x1], [false, x0, x0 + w, z0, z1], [false, x1 - w, x1, z0, z1]] as const) {
    for (let t = from, i = 0; t < to - 1e-6; t += dash, i++) {
      const u = Math.min(to, t + dash);
      const k = i % 2 ? dark : c;
      if (alongX) flat(t, fixed0, u, fixed1, k);
      else flat(fixed0, t, fixed1, u, k);
    }
  }
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const sx = cx === x0 ? 1 : -1;
    const sz = cz === z0 ? 1 : -1;
    flat(Math.min(cx, cx + sx * 1.6), Math.min(cz, cz + sz * 1.6), Math.max(cx, cx + sx * 1.6), Math.max(cz, cz + sz * 1.6), c);
  }
}

// A ring round the bomb spot with a tick at each quarter, so where to plant is clear from across the site.
function plantRing(p: Parts, s: Site): void {
  const c = new Color(s.color).multiplyScalar(0.85);
  const y = 0.011;
  const [r0, r1] = [3.3, 3.5];
  const at = (k: number, t: number): number[] => [s.at.x + Math.cos(t) * k, y, s.at.z + Math.sin(t) * k];
  const n = 40;
  for (let i = 0; i < n; i++) {
    if (i % 10 === 0) continue;
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    facingQuad(p.dull, [at(r0, a), at(r1, a), at(r1, b), at(r0, b)], [0, 1, 0], c);
  }
  for (let q = 0; q < 4; q++) {
    const t = (q * Math.PI) / 2;
    facingQuad(p.dull, [at(r0 - 0.5, t - 0.04), at(r1 + 0.3, t - 0.04), at(r1 + 0.3, t + 0.04), at(r0 - 0.5, t + 0.04)], [0, 1, 0], c);
  }
}

// A lit board on a wall: `along` is the wall's direction, `out` the way it faces.
function wallSign(p: Parts, ch: string, at: number[], along: Pt, out: Pt, hex: number): void {
  const size = 3.4;
  const half = size * 0.62;
  const [x, y, z] = at;
  const off = 0.04;
  const bx = x + out[0] * off;
  const bz = z + out[1] * off;
  const ex = Math.abs(along[0]) * half + Math.abs(out[0]) * off;
  const ez = Math.abs(along[1]) * half + Math.abs(out[1]) * off;
  p.dull.box(bx - ex, y - half, bz - ez, bx + ex, y + half, bz + ez, 0x23272d);
  const rim = new Color(hex).multiplyScalar(1.2);
  const face = off * 2 + 0.01;
  const corner = (u: number, v: number): number[] => [x + out[0] * face + along[0] * u, y + v, z + out[1] * face + along[1] * u];
  const lip = 0.12;
  for (const [u0, v0, u1, v1] of [[-half, half - lip, half, half], [-half, -half, half, -half + lip], [-half, -half, -half + lip, half], [half - lip, -half, half, half]]) {
    facingQuad(p.glow, [corner(u0, v0), corner(u1, v0), corner(u1, v1), corner(u0, v1)], [out[0], 0, out[1]], rim);
  }
  const place = (u: number, v: number): number[] => corner((u - LETTER_W / 2) * size, (v - 0.5) * size);
  letter(p.glow, ch, place, [out[0], 0, out[1]], new Color(hex).multiplyScalar(1.6));
}

// Lane paint pointing the way: the letter of the site at the mouth of each lane that leads to it.
const LANE_MARKS: Array<{ ch: string; x: number; z: number }> = [
  { ch: 'A', x: -33.5, z: 20 },
  { ch: 'B', x: 33.5, z: 20 },
  { ch: 'A', x: -11, z: -14.5 },
  { ch: 'B', x: 11, z: -14.5 },
];

export function buildGateMeshes(world: World): MapMeshes {
  const rnd = mulberry32(7);
  const p = newParts();
  tiles(p, world.half, rnd, floorTint);
  arenaBuildings(p, world, false, SITES.flatMap((s) => [[s.at.x, -GATE_HALF], [Math.sign(s.at.x) * GATE_HALF, s.at.z]] as Array<[number, number]>));
  dressGate(p);
  SITES.forEach((s) => {
    siteBorder(p, s);
    plantRing(p, s);
    floorLetter(p, s.name, s.at.x, s.at.z, 5, s.color);
    const back = -GATE_HALF + 0.005;
    wallSign(p, s.name, [s.at.x, 4.2, back], [1, 0], [0, 1], s.color);
    const side = Math.sign(s.at.x) * (GATE_HALF - 0.005);
    wallSign(p, s.name, [side, 4.2, s.at.z], [0, Math.sign(s.at.x)], [-Math.sign(s.at.x), 0], s.color);
  });
  for (const m of LANE_MARKS) floorLetter(p, m.ch, m.x, m.z, 2.6, SITES[m.ch === 'A' ? 0 : 1].color);
  return meshesOf(p);
}
