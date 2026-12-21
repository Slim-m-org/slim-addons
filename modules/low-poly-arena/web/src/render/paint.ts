import { BufferAttribute, BufferGeometry } from 'three';
import { groundAt, type Box, type World } from '../world.ts';
import type { Finish } from './looks.ts';

// Upright faces within this height of the ground get cut once, so that the contact shade has vertices to sit on.
const BAND = 0.9;
// A neighbour closer than this darkens the face that looks at it.
const REACH = 1.3;
// Grid cell edge, in metres, for the neighbour lists.
const CELL = 2;
// Only faces at least this tall are cut; shorter ones already have vertices near the ground.
const TALL = 2.2;
// ... and at least this many square metres, so a plank is left alone.
const BIG = 1.5;
// Neighbours only darken what is within a player's reach; the upper storeys are left to the sun.
const HEAD = 3.5;
const NONE: Box[] = [];

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const TABLE = 32;
const table = new Float32Array(TABLE * TABLE * TABLE);
let state = 0x9e3779b9;
for (let i = 0; i < table.length; i++) {
  state = Math.imul(state ^ (state >>> 15), 0x85ebca6b) + 0x7f4a7c15;
  table[i] = ((state ^ (state >>> 13)) >>> 0) / 4294967296;
}

// Value noise in 0..1 that varies over about `size` metres and repeats every 32 of them; `seed` shifts it.
function noise(x: number, y: number, z: number, size: number, seed: number): number {
  const u = x / size + seed * 7.31;
  const v = y / size + seed * 3.17;
  const w = z / size + seed * 5.53;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const k = Math.floor(w);
  let fu = u - i;
  let fv = v - j;
  let fw = w - k;
  fu = fu * fu * (3 - 2 * fu);
  fv = fv * fv * (3 - 2 * fv);
  fw = fw * fw * (3 - 2 * fw);
  const m = TABLE - 1;
  const i0 = i & m;
  const i1 = (i + 1) & m;
  const j0 = (j & m) * TABLE;
  const j1 = ((j + 1) & m) * TABLE;
  const k0 = (k & m) * TABLE * TABLE;
  const k1 = ((k + 1) & m) * TABLE * TABLE;
  const a = table[k0 + j0 + i0] + (table[k0 + j0 + i1] - table[k0 + j0 + i0]) * fu;
  const b = table[k0 + j1 + i0] + (table[k0 + j1 + i1] - table[k0 + j1 + i0]) * fu;
  const c = table[k1 + j0 + i0] + (table[k1 + j0 + i1] - table[k1 + j0 + i0]) * fu;
  const d = table[k1 + j1 + i0] + (table[k1 + j1 + i1] - table[k1 + j1 + i0]) * fu;
  const lo = a + (b - a) * fv;
  return lo + (c + (d - c) * fv - lo) * fw;
}

// Cuts one flat triangle (nine numbers a vertex: position, normal, colour) at a height, returning what lies below and what lies above.
function cut(v: number[][], level: number): { low: number[][]; high: number[][] } {
  const low: number[][] = [];
  const high: number[][] = [];
  for (let i = 0; i < 3; i++) {
    const a = v[i];
    const b = v[(i + 1) % 3];
    (a[1] < level ? low : high).push(a);
    if ((a[1] < level) !== (b[1] < level)) {
      const t = (level - a[1]) / (b[1] - a[1]);
      const m = a.map((x, k) => x + (b[k] - x) * t);
      m[1] = level;
      low.push(m);
      high.push(m);
    }
  }
  return { low, high };
}

interface Soup { pos: Float32Array; nor: Float32Array; col: Float32Array }

// Whether the triangle at `i` is a big upright face standing on the ground, and so worth cutting; `level` receives the height of the cut.
function wantsCut(s: Soup, i: number, world: World, level: number[]): boolean {
  const { pos, nor } = s;
  if (Math.abs(nor[i + 1]) >= 0.5) return false;
  const lo = Math.min(pos[i + 1], pos[i + 4], pos[i + 7]);
  const hi = Math.max(pos[i + 1], pos[i + 4], pos[i + 7]);
  if (hi - lo < TALL) return false;
  const ux = pos[i + 3] - pos[i];
  const uy = pos[i + 4] - pos[i + 1];
  const uz = pos[i + 5] - pos[i + 2];
  const vx = pos[i + 6] - pos[i];
  const vy = pos[i + 7] - pos[i + 1];
  const vz = pos[i + 8] - pos[i + 2];
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  if (cx * cx + cy * cy + cz * cz < BIG * BIG * 4) return false;
  level[0] = groundAt(world, (pos[i] + pos[i + 3] + pos[i + 6]) / 3, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3) + BAND;
  return lo < level[0] - 0.5 && lo > level[0] - BAND - 0.4;
}

// Cuts the big upright faces that stand on the ground at BAND above it; the colours come back as a copy.
function split(src: Soup, world: World): Soup {
  const n = src.pos.length;
  const level = [0];
  let cuts = 0;
  for (let i = 0; i < n; i += 9) if (wantsCut(src, i, world, level)) cuts++;
  if (cuts === 0) return { pos: src.pos, nor: src.nor, col: src.col.slice() };
  const size = n + cuts * 18;
  const out = { pos: new Float32Array(size), nor: new Float32Array(size), col: new Float32Array(size) };
  let o = 0;
  const put = (v: number[]): void => {
    for (let k = 0; k < 3; k++) {
      out.pos[o + k] = v[k];
      out.nor[o + k] = v[3 + k];
      out.col[o + k] = v[6 + k];
    }
    o += 3;
  };
  for (let i = 0; i < n; i += 9) {
    if (!wantsCut(src, i, world, level)) {
      out.pos.set(src.pos.subarray(i, i + 9), o);
      out.nor.set(src.nor.subarray(i, i + 9), o);
      out.col.set(src.col.subarray(i, i + 9), o);
      o += 9;
      continue;
    }
    const vert = (c: number): number[] => [src.pos[i + c * 3], src.pos[i + c * 3 + 1], src.pos[i + c * 3 + 2], src.nor[i + c * 3], src.nor[i + c * 3 + 1], src.nor[i + c * 3 + 2], src.col[i + c * 3], src.col[i + c * 3 + 1], src.col[i + c * 3 + 2]];
    const { low, high } = cut([vert(0), vert(1), vert(2)], level[0]);
    for (const poly of [low, high]) for (let f = 1; f + 1 < poly.length; f++) [poly[0], poly[f], poly[f + 1]].forEach(put);
  }
  return { pos: out.pos.subarray(0, o), nor: out.nor.subarray(0, o), col: out.col.subarray(0, o) };
}

// What can darken a face: the boxes near a point, cached by grid cell.
class Neighbours {
  private readonly cells = new Map<number, Box[]>();

  constructor(private readonly world: World) {}

  private lastKey = NaN;
  private last: Box[] = [];

  near(x: number, z: number): Box[] {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const key = cx * 100003 + cz;
    if (key === this.lastKey) return this.last;
    let list = this.cells.get(key);
    if (!list) {
      list = this.world.query(cx * CELL - REACH, cz * CELL - REACH, (cx + 1) * CELL + REACH, (cz + 1) * CELL + REACH).filter((b) => !b.hidden && !b.ramp && !b.open && !b.pane && !b.people);
      this.cells.set(key, list);
    }
    this.lastKey = key;
    this.last = list;
    return list;
  }
}

// How shut in a point on a face is, 0 to 1: its neighbours standing close and the ground below it.
function shut(world: World, near: Neighbours, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const ground = groundAt(world, x, z);
  const h = y - ground;
  const floor = ny < 0.5 ? 1 - smooth(0, BAND, h) : 0;
  const px = x + nx * 0.04;
  const py = y + ny * 0.04;
  const pz = z + nz * 0.04;
  let wall = 0;
  for (const b of h < HEAD ? near.near(x, z) : NONE) {
    const dx = Math.min(b.x1, Math.max(b.x0, px)) - px;
    const dy = Math.min(b.y1, Math.max(b.y0, py)) - py;
    const dz = Math.min(b.z1, Math.max(b.z0, pz)) - pz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 0.001 || d >= REACH) continue;
    const facing = (nx * dx + ny * dy + nz * dz) / d;
    const open = Math.min(1, Math.max(0, 0.35 + 0.65 * facing));
    wall += (1 - d / REACH) ** 2 * open;
  }
  return 1 - (1 - floor * 0.8) * (1 - Math.min(1, wall) * 0.6);
}

export interface PaintResult { geometry: BufferGeometry; added: number }

// Paints a map's geometry: contact shade, grime low on upright faces, and a slow colour drift. Deterministic, and nothing is left to do per frame.
export function paintGeometry(source: BufferGeometry, world: World, finish: Required<Finish>, seed: number): PaintResult {
  const src: Soup = { pos: source.getAttribute('position').array as Float32Array, nor: source.getAttribute('normal').array as Float32Array, col: source.getAttribute('color').array as Float32Array };
  const { pos, nor, col } = finish.ao > 0 ? split(src, world) : { pos: src.pos, nor: src.nor, col: src.col.slice() };
  const count = pos.length / 3;
  const near = new Neighbours(world);
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const nx = nor[i * 3];
    const ny = nor[i * 3 + 1];
    const nz = nor[i * 3 + 2];
    let r = col[i * 3];
    let g = col[i * 3 + 1];
    let b = col[i * 3 + 2];
    const h = y - groundAt(world, x, z);
    if (finish.grime > 0 && ny < 0.6 && h < 0.7) {
      const dirt = finish.grime * (1 - smooth(0, 0.7, h)) * (0.55 + 0.9 * noise(x, y, z, 0.9, seed + 1));
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      const grey = Math.min(1, dirt * 0.8);
      const dark = 1 - 0.45 * dirt;
      r = (r + (lum - r) * grey) * dark;
      g = (g + (lum - g) * grey) * dark * 0.99;
      b = (b + (lum - b) * grey) * dark * 0.95;
    }
    if (finish.tint > 0) {
      const drift = (noise(x, y, z, 6, seed) - 0.5) * 2 * finish.tint;
      const warm = drift * 0.4;
      r *= 1 + drift + warm;
      g *= 1 + drift;
      b *= 1 + drift - warm;
    }
    if (finish.ao > 0) {
      const dark = 1 - finish.ao * shut(world, near, x, y, z, nx, ny, nz);
      r *= dark;
      g *= dark;
      b *= dark;
    }
    col[i * 3] = r;
    col[i * 3 + 1] = g;
    col[i * 3 + 2] = b;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new BufferAttribute(nor, 3));
  geometry.setAttribute('color', new BufferAttribute(col, 3));
  geometry.computeBoundingSphere();
  return { geometry, added: count - src.pos.length / 3 };
}
