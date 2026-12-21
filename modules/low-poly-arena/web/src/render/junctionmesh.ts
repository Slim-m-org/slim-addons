import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { kindOf } from '../boxkind.ts';
import { COAL_STAGE, COLORS, EMBANKMENT, isOpen, JUNCTION_HALF, LOCO, SITES, STATION, TOWER, UP } from '../bomb/junction.ts';
import type { Material } from '../mapsurface.ts';
import type { Box, World } from '../world.ts';
import { dressBox } from './arenamesh.ts';
import { junctionDress } from './junctiondress.ts';
import { bankWalls, hut, loco, trackBed, wagon } from './junctionrail.ts';
import { hippedRoof, townFronts, townRoofs } from './junctiontown.ts';
import { meshesOf, newParts, type MapMeshes, type Parts } from './kit/parts.ts';
import { rampTrim, tiles, wedge } from './mapmesh.ts';
import { floorLetter, plantRing, siteBorder, wallSign } from './sitepaint.ts';

const H = JUNCTION_HALF;
const IRON = 0x2c3137;
const STONE_TRIM = 0xb3a993;
const HUT_COLORS = new Set([COLORS.iron, COLORS.brick, COLORS.sleeper]);

// What Kestrel Junction's boxes and streets are made of, for footsteps and dust.
export const JUNCTION_MATERIAL: Material = {
  ofBox(b) {
    const k = kindOf(b);
    if (b.tag === 'deck' && b.color !== COLORS.stone) return 'wood';
    if (k === 'container' || k === 'rail' || k === 'roof' || b.color === COLORS.iron) return 'metal';
    return k === 'crate' ? 'wood' : 'stone';
  },
  ground: () => 'stone',
};

// Street setts in the town, sooty ground in the engine yard, and swept concrete round the depot.
function floorTint(x: number, z: number): [number, number, number] {
  if (z > -6) return [1.05, 0.96, 0.86];
  if (x < -38) return [0.78, 0.76, 0.74];
  if (x > 34) return [0.94, 0.97, 1.0];
  return [0.9, 0.9, 0.9];
}

const inside = (b: Box, r: { x0: number; x1: number; z0: number; z1: number }): boolean => b.x0 >= r.x0 - 0.01 && b.x1 <= r.x1 + 0.01 && b.z0 >= r.z0 - 0.01 && b.z1 <= r.z1 + 0.01;

// A wall of a building: brick or plaster in its own colour, with a stone sill under each window and a stone head over each opening.
function wall(p: Parts, b: Box): void {
  p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color);
  if (b.tag === 'sill') p.dull.box(b.x0 - 0.03, b.y1 - 0.08, b.z0 - 0.04, b.x1 + 0.03, b.y1, b.z1 + 0.04, STONE_TRIM);
  if (b.tag === 'lintel' && b.y1 - b.y0 > 0.3) p.dull.box(b.x0, b.y0, b.z0 - 0.02, b.x1, b.y0 + 0.22, b.z1 + 0.02, STONE_TRIM);
}

// A floor of boards over joists: the deck seen from under it is dark timber, its top laid in planks.
function boards(p: Parts, b: Box): void {
  const under = Math.min(0.03, (b.y1 - b.y0) / 4);
  p.dull.box(b.x0, b.y0 + under, b.z0, b.x1, b.y1, b.z1, b.color === COLORS.timber ? 0x5e4430 : 0x6e5a46);
  p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y0 + under, b.z1, 0x2a211a);
  const alongX = b.x1 - b.x0 < b.z1 - b.z0;
  const span = alongX ? b.z1 - b.z0 : b.x1 - b.x0;
  for (let a = 0.9; a < span - 0.1; a += 0.9) {
    if (alongX) p.dull.box(b.x0, b.y1, b.z0 + a - 0.015, b.x1, b.y1 + 0.004, b.z0 + a + 0.015, 0x4a3a2c);
    else p.dull.box(b.x0 + a - 0.015, b.y1, b.z0, b.x0 + a + 0.015, b.y1 + 0.004, b.z1, 0x4a3a2c);
  }
}

// A railing in black iron: a flat top rail, a middle bar and posts, none of them a plate a shot would stop on.
function ironRail(p: Parts, b: Box): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const m = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const put = (a: number, c: number, y0: number, y1: number, w: number): void => {
    if (alongX) p.metal.box(b.x0 + a, y0, m - w, b.x0 + c, y1, m + w, IRON);
    else p.metal.box(m - w, y0, b.z0 + a, m + w, y1, b.z0 + c, IRON);
  };
  put(0, len, b.y1 - 0.06, b.y1, 0.05);
  put(0, len, b.y0 + (b.y1 - b.y0) * 0.5 - 0.02, b.y0 + (b.y1 - b.y0) * 0.5 + 0.02, 0.02);
  const n = Math.max(1, Math.round(len / 1.5));
  for (let i = 0; i <= n; i++) put(Math.max(0, (len * i) / n - 0.035), Math.min(len, (len * i) / n + 0.035), b.y0, b.y1 - 0.06, 0.035);
}

// A slate roof slab, and over the station a hipped roof on top of it.
function roof(p: Parts, b: Box): void {
  p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x55595c);
  p.dull.box(b.x0 - 0.04, b.y1 - 0.135, b.z0 - 0.04, b.x1 + 0.04, b.y1 - 0.015, b.z1 + 0.04, 0x3f4549);
  if (inside(b, STATION) && b.y1 > UP + 1) hippedRoof(p.dull, STATION, b.y1, 2.4, 0x7a4636, 0.04);
}

// Everything the boxes stand for, each by what it is.
function boxes(p: Parts, world: World): void {
  const engine: Box[] = [];
  for (const b of world.boxes) {
    if (b.ramp || b.hidden || b.pane) continue;
    const k = kindOf(b);
    if (inside(b, LOCO) && b.y1 <= 3.7) engine.push(b);
    else if (k === 'perimeter') p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x6a5348, 0.05);
    else if (b.tag === 'wall' || b.tag === 'sill' || b.tag === 'lintel') wall(p, b);
    else if (b.tag === 'deck') boards(p, b);
    else if (b.tag === 'rail') ironRail(p, b);
    else if (b.tag === 'roof' && b.y1 > UP + 1) roof(p, b);
    else if (b.tag === 'roof') p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x8a8478);
    else if (k === 'container' && b.y0 >= UP - 0.01) wagon(p, b);
    else if (b.tag === 'block' && b.color === COLORS.plaster) p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x6f655a);
    else if (b.tag === 'block' && (b.color === COLORS.bank || b.color === COLORS.stone)) p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color);
    else if (b.tag === 'block' && inside(b, TOWER)) waterTower(p, b);
    else if (b.tag === 'block' && HUT_COLORS.has(b.color)) hut(p, b);
    else if (k === 'barrier') fence(p, b);
    else dressBox(p, b);
  }
  loco(p, engine);
}

// A low wall of railway sleepers stood on end, filling its box so a shot stops where the picture does.
function fence(p: Parts, b: Box): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const n = Math.max(1, Math.round(len / 0.26));
  for (let i = 0; i < n; i++) {
    const a = (len * i) / n;
    const c = (len * (i + 1)) / n;
    const top = b.y1 - (i % 3 === 1 ? 0.04 : 0);
    const hex = b.color === COLORS.iron ? 0x3a3f45 : i % 2 ? 0x4a3a2c : 0x3e3125;
    if (alongX) p.dull.block(b.x0 + a, b.y0, b.z0, b.x0 + c, top, b.z1, hex, 0.02);
    else p.dull.block(b.x0, b.y0, b.z0 + a, b.x1, top, b.z0 + c, hex, 0.02);
  }
}

// The water tower by the engine road: an iron tank on a brick base, with its spout swung out over the line.
function waterTower(p: Parts, b: Box): void {
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y0 + 4.2, b.z1, 0x8e4f3c, 0.04);
  p.metal.block(b.x0 - 0.1, b.y0 + 4.2, b.z0 - 0.1, b.x1 + 0.1, b.y1, b.z1 + 0.1, 0x3b4a4f, 0.05);
  for (let y = b.y0 + 4.6; y < b.y1; y += 0.8) p.metal.box(b.x0 - 0.14, y, b.z0 - 0.14, b.x1 + 0.14, y + 0.06, b.z1 + 0.14, 0x2a3337);
  const mid = (b.z0 + b.z1) / 2;
  p.metal.bar([b.x1, b.y0 + 5.2, mid], [b.x1 + 1.8, b.y0 + 4.6, mid], 0.14, 0.12, 8, 0x2a3337);
}

// The two sites: a painted border, a ring round the bomb spot, a big letter on the floor and a lit board on the wall behind.
function sites(p: Parts): void {
  const [a, b] = SITES;
  for (const s of SITES) {
    siteBorder(p, s);
    plantRing(p, s);
    floorLetter(p, s.name, s.at.x, s.at.z, 5, s.color);
  }
  wallSign(p, a.name, [a.at.x + 2, 4.2, -65.995], [1, 0], [0, 1], a.color);
  wallSign(p, b.name, [b.at.x - 4, 4.9, -37.845], [1, 0], [0, 1], b.color);
  floorLetter(p, 'A', COAL_STAGE.x0 + 3, -52, 2.6, a.color, 1.212);
}

export function buildJunctionMeshes(world: World): MapMeshes {
  const rnd = mulberry32(61);
  const p = newParts();
  tiles(p, H, rnd, floorTint, (x, z) => isOpen(x, z) && !SITES.some((s) => x > s.zone.x0 - 1 && x < s.zone.x1 + 1 && z > s.zone.z0 - 1 && z < s.zone.z1 + 1) && !(z > EMBANKMENT.z0 && z < EMBANKMENT.z1));
  boxes(p, world);
  for (const r of world.ramps) {
    wedge(p.dull, r, r.color ?? COLORS.stone);
    rampTrim(p, r, IRON);
  }
  bankWalls(p, rnd);
  trackBed(p);
  townFronts(p, rnd);
  townRoofs(p, rnd);
  junctionDress(p);
  sites(p);
  return meshesOf(p);
}
