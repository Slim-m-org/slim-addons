import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GATE_HALF, SITES, type Site } from '../bomb/map.ts';
import type { World } from '../world.ts';
import { GeoBuilder } from './geo.ts';
import { dressGate, floorTint } from './gatedress.ts';
import { arenaBuildings, tiles, type MapMeshes, type Parts } from './mapmesh.ts';

type Pt = [number, number];

// Letters as strokes in a box one unit tall, so the same shape is painted on the floor and lit on a wall.
const LETTERS: Record<string, Pt[][]> = {
  A: [[[0, 0], [0.36, 1]], [[0.36, 1], [0.72, 0]], [[0.16, 0.38], [0.56, 0.38]]],
  B: [
    [[0, 0], [0, 1]], [[0, 1], [0.44, 1]], [[0.44, 1], [0.6, 0.88]], [[0.6, 0.88], [0.6, 0.66]], [[0.6, 0.66], [0.44, 0.53]], [[0.44, 0.53], [0, 0.53]],
    [[0.44, 0.53], [0.68, 0.4]], [[0.68, 0.4], [0.68, 0.14]], [[0.68, 0.14], [0.5, 0]], [[0.5, 0], [0, 0]],
  ],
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
  for (const [[u0, v0], [u1, v1]] of LETTERS[ch] ?? []) {
    const len = Math.hypot(u1 - u0, v1 - v0);
    const du = (u1 - u0) / len;
    const dv = (v1 - v0) / len;
    const [a0, b0, a1, b1] = [u0 - du * h, v0 - dv * h, u1 + du * h, v1 + dv * h];
    facingQuad(g, [place(a0 - dv * h, b0 + du * h), place(a1 - dv * h, b1 + du * h), place(a1 + dv * h, b1 - du * h), place(a0 + dv * h, b0 - du * h)], normal, color);
  }
}

// A letter painted on the floor, readable for somebody walking north.
function floorLetter(p: Parts, ch: string, cx: number, cz: number, size: number, hex: number): void {
  const y = 0.012;
  const place = (u: number, v: number): number[] => [cx + (u - LETTER_W / 2) * size, y, cz - (v - 0.5) * size];
  letter(p.dull, ch, place, [0, 1, 0], new Color(hex).multiplyScalar(0.85));
}

// The edge of a site in its colour with short dark stripes, like the warning paint on the arena deck.
function siteBorder(p: Parts, s: Site): void {
  const { x0, x1, z0, z1 } = s.zone;
  const y = 0.01;
  const w = 0.3;
  const c = new Color(s.color).multiplyScalar(0.85);
  const flat = (a: number, b: number, e: number, f: number): void => facingQuad(p.dull, [[a, y, b], [a, y, f], [e, y, f], [e, y, b]], [0, 1, 0], c);
  flat(x0, z0, x1, z0 + w);
  flat(x0, z1 - w, x1, z1);
  flat(x0, z0, x0 + w, z1);
  flat(x1 - w, z0, x1, z1);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const sx = cx === x0 ? 1 : -1;
    const sz = cz === z0 ? 1 : -1;
    flat(Math.min(cx, cx + sx * 1.6), Math.min(cz, cz + sz * 1.6), Math.max(cx, cx + sx * 1.6), Math.max(cz, cz + sz * 1.6));
  }
}

// A lit board on a wall: `along` is the wall's direction, `out` the way it faces.
function wallSign(p: Parts, ch: string, at: number[], along: Pt, out: Pt, hex: number): void {
  const size = 3.4;
  const half = size * 0.62;
  const [x, y, z] = at;
  const off = 0.08;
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
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  tiles(p, world.half, rnd, floorTint);
  arenaBuildings(p, world, false);
  dressGate(p);
  SITES.forEach((s) => {
    siteBorder(p, s);
    floorLetter(p, s.name, s.at.x, s.at.z, 5, s.color);
    const back = -GATE_HALF + 0.03;
    wallSign(p, s.name, [s.at.x, 4.2, back], [1, 0], [0, 1], s.color);
    const side = Math.sign(s.at.x) * (GATE_HALF - 0.03);
    wallSign(p, s.name, [side, 4.2, s.at.z], [0, Math.sign(s.at.x)], [-Math.sign(s.at.x), 0], s.color);
  });
  for (const m of LANE_MARKS) floorLetter(p, m.ch, m.x, m.z, 2.6, SITES[m.ch === 'A' ? 0 : 1].color);
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
