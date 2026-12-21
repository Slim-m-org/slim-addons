import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { DOORS, EDGE_X, EDGE_Z, FIELD_HALF, GAP_H, GAP_W, OPENINGS, WALL_H, activateLayout, openingGap, doorSpan } from '../survival/layout.ts';
import { additions } from './stationmesh2.ts';
import { FENCE_H, KIND } from '../survival/map.ts';
import { dress, townExtras } from './townmesh.ts';
import { GeoBuilder } from './geo.ts';
import type { MapMeshes } from './mapmesh.ts';
import { buildSquareMeshes, isSquare } from './squaremesh.ts';
import { lampsMesh, stations } from './night/furniture.ts';
import { IRON, SNOW, shell, styleOf, type Parts, type Rect4, type Slab, type Style } from './night/kit.ts';
import { boards, courses, groundTiles, paving } from './night/surface.ts';

export type { Parts, Slab } from './night/kit.ts';
export { courses } from './night/surface.ts';

const SNOW_SHADE = 0xb9c6dc;
const FRAME = 0x45372b;

function ground(p: Parts, rnd: () => number): void {
  const base = new Color(SNOW);
  const dusk = new Color(SNOW_SHADE);
  groundTiles(p, FIELD_HALF, () => base.clone().lerp(dusk, 0.15 + rnd() * 0.3).multiplyScalar(0.96 + rnd() * 0.06));
}

// What each place is floored with: planks, flagstones, cobbles or dock boards.
type Floor = { r: Rect4; hex: number; shade: number; kind: 'plank' | 'flag' | 'dock' | 'cobble' };
const FLOORS: Floor[] = [
  { r: [-12.6, 0.6, 8.4, 24.6], hex: 0x6f5a42, shade: 1, kind: 'plank' }, { r: [0.9, 12.6, 8.4, 24.6], hex: 0x5d5a55, shade: 0.9, kind: 'flag' },
  { r: [-12.6, -0.9, -24.6, -8.4], hex: 0x7a7c82, shade: 0.95, kind: 'flag' }, { r: [-0.6, 12.6, -24.6, -8.4], hex: 0x6f5a42, shade: 0.86, kind: 'plank' },
  { r: [-12.6, 12.6, -8.1, 8.1], hex: 0x9a9fa8, shade: 0.9, kind: 'cobble' }, { r: [13.05, EDGE_X - 0.2, -EDGE_Z + 0.2, EDGE_Z - 0.2], hex: 0x6a5a4a, shade: 0.8, kind: 'dock' },
];

function floors(p: Parts, rnd: () => number): void {
  for (const f of FLOORS) {
    if (f.kind === 'flag' || f.kind === 'cobble') paving(p, f.r, 0.012, 1.5, f.hex, f.shade, rnd, 0);
    else boards(p, f.r, 0.012, f.hex, f.shade, 0.3, f.kind === 'dock' ? 'z' : 'x');
  }
}

// A palisade: vertical posts side by side with a rail across.
function palisade(p: Parts, b: Slab, rnd: () => number, style: Style): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const n = Math.max(1, Math.round(len / 0.32));
  for (let i = 0; i < n; i++) {
    const a = (alongX ? b.x0 : b.z0) + (len * i) / n;
    const top = b.y1 - rnd() * 0.12;
    const shade = style.jitter(rnd);
    if (alongX) p.dull.block(a, b.y0, b.z0 - 0.04, a + len / n, top, b.z1 + 0.04, KIND.fence, 0.025, shade);
    else p.dull.block(b.x0 - 0.04, b.y0, a, b.x1 + 0.04, top, a + len / n, KIND.fence, 0.025, shade);
  }
  if (b.y1 - b.y0 < 1) return;
  for (const y of [0.6, b.y1 - 0.8]) p.dull.block(b.x0 - 0.07, y, b.z0 - 0.07, b.x1 + 0.07, y + 0.12, b.z1 + 0.07, FRAME, 0.02);
}

function posts(p: Parts, b: Slab): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const count = Math.max(2, Math.round(len / 2.4) + 1);
  for (let i = 0; i < count; i++) {
    const c = (alongX ? b.x0 : b.z0) + (len * i) / (count - 1);
    if (alongX) p.dull.block(c - 0.08, 0, b.z0 - 0.04, c + 0.08, WALL_H, b.z1 + 0.04, FRAME, 0.02);
    else p.dull.block(b.x0 - 0.04, 0, c - 0.08, b.x1 + 0.04, WALL_H, c + 0.08, FRAME, 0.02);
  }
}

function walls(p: Parts, world: World, rnd: () => number, style: Style): void {
  for (const b of world.boxes) {
    if (b.gate !== undefined || b.hidden) continue;
    if (b.color === KIND.wall) {
      courses(p, b, b.color, rnd, 0.25, style);
      posts(p, b);
    } else if (b.color === KIND.stone) {
      courses(p, { ...b, x0: b.x0 - 0.02, x1: b.x1 + 0.02, z0: b.z0 - 0.02, z1: b.z1 + 0.02 }, b.color, rnd, 0.4, style, 0.02);
      posts(p, b);
    } else if (b.color === KIND.fence) palisade(p, b, rnd, style);
    else if (b.color === KIND.lintel) p.dull.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, FRAME, 0.03);
    else if (b.color === KIND.roof) roof(p, b);
    else dress(p, b, rnd, style);
  }
}

// A roof is a dark slab with a hand of snow on it and a beam under its edge; the snow stays thin enough to read as part of the solid below.
function roof(p: Parts, b: Slab): void {
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, 0x433b35, 0.05);
  p.dull.block(b.x0 + 0.05, b.y1, b.z0 + 0.05, b.x1 - 0.05, b.y1 + 0.06, b.z1 - 0.05, SNOW, 0.04);
  p.dull.block(b.x0, b.y0 - 0.04, b.z0, b.x1, b.y0 + 0.02, b.z1, FRAME, 0.015);
  const rnd = mulberry32(Math.round(b.x0 * 31 + b.z0 * 17));
  for (let i = 0; i < 18; i++) {
    const x = b.x0 + 0.5 + rnd() * (b.x1 - b.x0 - 1);
    const z = b.z0 + 0.5 + rnd() * (b.z1 - b.z0 - 1);
    p.dull.block(x - 0.5, b.y1 + 0.06, z - 0.4, x + 0.5, b.y1 + 0.09 + rnd() * 0.03, z + 0.4, SNOW, 0.03, 0.05);
  }
}

// The jambs and a header of every window gap, a drift of snow at its foot, and the steel frames of the doors.
export function frames(p: Parts): void {
  for (const o of OPENINGS) {
    const g = openingGap(o);
    const t = 0.1;
    if (o.dx === 0) {
      for (const s of [g.x0 - t, g.x1]) p.dull.block(s, 0, o.z - 0.19, s + t, GAP_H + 0.12, o.z + 0.19, FRAME, 0.015);
      p.dull.block(g.x0 - t, GAP_H, o.z - 0.19, g.x1 + t, GAP_H + 0.12, o.z + 0.19, FRAME, 0.015);
    } else {
      for (const s of [g.z0 - t, g.z1]) p.dull.block(o.x - 0.19, 0, s, o.x + 0.19, GAP_H + 0.12, s + t, FRAME, 0.015);
      p.dull.block(o.x - 0.19, GAP_H, g.z0 - t, o.x + 0.19, GAP_H + 0.12, g.z1 + t, FRAME, 0.015);
    }
    const out = o.dx === 0 ? [o.x, o.z - o.dz * 0.2] : [o.x - o.dx * 0.2, o.z];
    const hw = (o.dx === 0 ? GAP_W / 2 : 0.2);
    const hd = (o.dz === 0 ? GAP_W / 2 : 0.2);
    p.dull.block(out[0] - hw, 0, out[1] - hd, out[0] + hw, 0.1, out[1] + hd, SNOW, 0.04);
  }
  for (const d of DOORS) {
    const t = 0.1;
    const yard = Math.abs(d.x) > 33 || Math.abs(d.x) === 12.75;
    const h = yard && !d.alongX ? Math.max(GAP_H, FENCE_H - 0.6) : GAP_H;
    const w = doorSpan(d);
    if (d.alongX) for (const s of [d.x - w / 2 - t, d.x + w / 2]) shell(p.metal, [s, 0, d.z - 0.19, s + t, h + 0.1, d.z + 0.19], 0x2a3138, ['y0']);
    else for (const s of [d.z - w / 2 - t, d.z + w / 2]) shell(p.metal, [d.x - 0.19, 0, s, d.x + 0.19, h + 0.1, s + t], 0x2a3138, ['y0']);
    if (d.alongX) shell(p.metal, [d.x - w / 2 - t, h, d.z - 0.19, d.x + w / 2 + t, h + 0.1, d.z + 0.19], IRON);
    else shell(p.metal, [d.x - 0.19, h, d.z - w / 2 - t, d.x + 0.19, h + 0.1, d.z + w / 2 + t], IRON);
  }
}

export function buildStationMeshes(world: World): MapMeshes {
  activateLayout(world.id);
  if (isSquare()) return buildSquareMeshes(world);
  const rnd = mulberry32(2026);
  const style = styleOf(world.id);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  ground(p, rnd);
  floors(p, rnd);
  walls(p, world, rnd, style);
  frames(p);
  stations(p);
  lampsMesh(p);
  townExtras(p, rnd);
  additions(p, world, rnd);
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
