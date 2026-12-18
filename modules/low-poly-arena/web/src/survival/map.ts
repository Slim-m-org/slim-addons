import { addRamp, indexBoxes, type Box, type LiveGates, type Ramp, type Spawn, type World } from '../world.ts';
import { BOARDS, DOORS, FIELD_HALF, GAP_H, GAP_W, HALL_SPAWNS, LOFT_Y, OPENINGS, ROOF_Y, SLAT_H, SURVIVAL_MAP, WALL_H, WALL_T, doorGap, gateOfOpening, openingGap } from './layout.ts';

// Colours double as the kind of thing a box is, so the mesh builder knows what to draw.
export const KIND = {
  wall: 0x6a5744, lintel: 0x5a4a3a, roof: 0x4a4540, door: 0x35505f, slat: 0x8b6b45, bench: 0x7b6246, stove: 0x2c2f33, crate: 0x8a6b3c,
  drum: 0x3f6f8c, shelf: 0x5d4a38, bunk: 0x6b5a4e, gen: 0x57642a, mast: 0x9aa3ad, screen: 0xe6e8ea, plain: 0x777777, loft: 0x5f5a52, rail: 0x9a8a4a, ramp: 0x7a7468, stack: 0x6e7f8a,
} as const;

export interface Rock { x: number; z: number; w: number; d: number; h: number }

export const ROCKS: Rock[] = [
  { x: -10.5, z: -6.5, w: 2.4, d: 1.8, h: 1.3 }, { x: 0, z: -9, w: 2, d: 1.6, h: 1.1 }, { x: 8, z: -9.5, w: 2.6, d: 2, h: 1.5 }, { x: 17, z: -10.5, w: 2.2, d: 2.2, h: 1.2 },
  { x: -9.8, z: 3.6, w: 1.6, d: 1.6, h: 0.9 }, { x: 19.5, z: 12.5, w: 2.4, d: 1.8, h: 1.4 }, { x: 19.4, z: 5.2, w: 2.2, d: 2, h: 1.3 }, { x: -8, z: 15.5, w: 2.8, d: 2, h: 1.6 },
  { x: -15, z: 12, w: 2, d: 2, h: 1.1 }, { x: 14, z: 17, w: 2.6, d: 2.2, h: 1.5 }, { x: -2, z: 17, w: 1.8, d: 1.4, h: 1 }, { x: -17, z: -12, w: 2.4, d: 2, h: 1.4 },
];

export const MAST = { x: -16, z: -5 };
export const SCREEN = { x: 8.4, z: 9.2 };

function walls(boxes: Box[]): void {
  const t = WALL_T;
  const gapsAlongX = (z: number): number[] => [...OPENINGS.filter((o) => o.z === z && o.dx === 0).map((o) => o.x), ...DOORS.filter((d) => d.z === z && d.alongX).map((d) => d.x)];
  const gapsAlongZ = (x: number): number[] => [...OPENINGS.filter((o) => o.x === x && o.dz === 0).map((o) => o.z), ...DOORS.filter((d) => d.x === x && !d.alongX).map((d) => d.z)];
  const run = (fixed: number, from: number, to: number, gaps: number[], alongX: boolean): void => {
    const cuts = [...gaps].sort((a, b) => a - b);
    let at = from - t / 2;
    const put = (a: number, b: number, y0: number, y1: number, color: number): void => {
      if (b - a < 0.01) return;
      boxes.push(alongX ? { x0: a, x1: b, z0: fixed - t / 2, z1: fixed + t / 2, y0, y1, color } : { x0: fixed - t / 2, x1: fixed + t / 2, z0: a, z1: b, y0, y1, color });
    };
    for (const c of cuts) {
      put(at, c - GAP_W / 2, 0, WALL_H, KIND.wall);
      put(c - GAP_W / 2, c + GAP_W / 2, GAP_H, WALL_H, KIND.lintel);
      at = c + GAP_W / 2;
    }
    put(at, to + t / 2, 0, WALL_H, KIND.wall);
  };
  run(-5.25, -6.75, 15.75, gapsAlongX(-5.25), true);
  run(3.75, -6.75, 15.75, gapsAlongX(3.75), true);
  run(12.75, -6.75, 15.75, gapsAlongX(12.75), true);
  run(-6.75, -5.25, 12.75, gapsAlongZ(-6.75), false);
  run(6.75, -5.25, 12.75, gapsAlongZ(6.75), false);
  run(15.75, -5.25, 12.75, gapsAlongZ(15.75), false);
}

function gates(boxes: Box[]): void {
  for (const d of DOORS) boxes.push({ ...doorGap(d), y0: 0, y1: GAP_H, color: KIND.door, gate: d.id });
  for (const o of OPENINGS) {
    const g = openingGap(o);
    const thin = 0.16;
    const slab = o.dx === 0 ? { x0: g.x0, x1: g.x1, z0: o.z - thin / 2, z1: o.z + thin / 2 } : { x0: o.x - thin / 2, x1: o.x + thin / 2, z0: g.z0, z1: g.z1 };
    for (let i = 0; i < BOARDS; i++) boxes.push({ ...slab, y0: i * SLAT_H, y1: (i + 1) * SLAT_H, color: KIND.slat, gate: gateOfOpening(o.id), slat: i });
  }
}

function furniture(boxes: Box[]): void {
  const put = (cx: number, cz: number, w: number, d: number, h: number, color: number, y0 = 0): void => void boxes.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h, color });
  // The hall: a long bench and a table in the middle to run around, a stove and a shelf in the corners.
  put(0, -4.75, 3, 0.8, 0.95, KIND.bench);
  put(-5.8, 1, 0.9, 0.9, 1.2, KIND.stove);
  put(-6.2, -3.9, 0.7, 0.6, 1.6, KIND.shelf);
  put(-1.5, 0, 2, 1, 0.9, KIND.bench);
  put(2.4, -1.2, 1.6, 1.4, 0.95, KIND.bench);
  // The bunkhouse.
  put(8.4, -3.9, 1.6, 1.4, 1.1, KIND.bunk);
  put(13.9, 2.4, 1.5, 1.4, 1.1, KIND.bunk);
  put(11.3, 0, 1.6, 1, 0.85, KIND.bench);
  put(9.9, -1.8, 1.4, 1.4, 1.1, KIND.bunk);
  // The shed: the generator, a work table to circle, a drum.
  put(-5.2, 5.0, 2.2, 1.2, 1.3, KIND.gen);
  put(1.4, 7.6, 2.6, 0.8, 0.9, KIND.bench);
  put(-4.4, 7.6, 0.7, 0.7, 1, KIND.drum);
  put(-4.5, 11.9, 0.7, 0.7, 1, KIND.drum);
  // The cold store: stacked crates with aisles between them.
  put(10.6, 7.6, 2.4, 1.4, 1.6, KIND.stack);
  put(13.4, 9.4, 1.4, 2.2, 1.6, KIND.stack);
  put(9.35, 10.6, 1.2, 1.2, 1.2, KIND.crate);
  put(14.4, 6.1, 1.2, 1.2, 1.2, KIND.crate);
  put(MAST.x, MAST.z, 0.9, 0.9, 14, KIND.mast);
  put(SCREEN.x, SCREEN.z, 0.7, 0.7, 1.5, KIND.screen);
}

// The loft over the south of the shed: a deck with a ramp up at each end of the shed's floor, and a rail on its open side.
export const LOFT = { x0: -3.3, x1: 6.45, z0: 10.5, z1: 12.6 };
export const RAMPS: Ramp[] = [
  { x0: -3.3, x1: -1.5, z0: 6.0, z1: 10.5, axis: 'z', hiAt: 10.5, yHi: LOFT_Y, yLo: 0, color: KIND.ramp },
  { x0: 4.6, x1: 6.45, z0: 6.0, z1: 10.5, axis: 'z', hiAt: 10.5, yHi: LOFT_Y, yLo: 0, color: KIND.ramp },
];

function loft(boxes: Box[]): void {
  boxes.push({ ...LOFT, y0: LOFT_Y - 0.2, y1: LOFT_Y, color: KIND.loft });
  boxes.push({ x0: -1.5, x1: 4.6, z0: LOFT.z0 - 0.06, z1: LOFT.z0, y0: LOFT_Y, y1: LOFT_Y + 1, color: KIND.rail, open: true });
  boxes.push({ x0: LOFT.x0 - 0.06, x1: LOFT.x0, z0: LOFT.z0, z1: LOFT.z1, y0: LOFT_Y, y1: LOFT_Y + 1, color: KIND.rail, open: true });
}

function outside(boxes: Box[]): void {
  const h = FIELD_HALF;
  for (const [x0, x1, z0, z1] of [[-h - 2, h + 2, -h - 2, -h], [-h - 2, h + 2, h, h + 2], [-h - 2, -h, -h, h], [h, h + 2, -h, h]]) boxes.push({ x0, x1, z0, z1, y0: -2, y1: 12, color: KIND.plain, hidden: true });
  for (const r of ROCKS) boxes.push({ x0: r.x - r.w * 0.42, x1: r.x + r.w * 0.42, z0: r.z - r.d * 0.42, z1: r.z + r.d * 0.42, y0: -1, y1: r.h * 0.85, color: KIND.plain, hidden: true });
  boxes.push({ x0: -7, x1: 16, z0: -5.4, z1: 13, y0: WALL_H, y1: ROOF_Y, color: KIND.roof });
}

// A fresh copy each time, because the gates are state: the host and every page keep their own.
export function buildStation(opts: { open?: boolean } = {}): World {
  const boxes: Box[] = [];
  walls(boxes);
  gates(boxes);
  furniture(boxes);
  loft(boxes);
  outside(boxes);
  const live: LiveGates = {
    doors: opts.open ? (1 << DOORS.length) - 1 : 0,
    boards: OPENINGS.map(() => (opts.open ? 0 : BOARDS)),
    apply(doors, boards) {
      live.doors = doors;
      for (let i = 0; i < live.boards.length; i++) live.boards[i] = boards[i] ?? 0;
    },
  };
  const solid = (b: Box): boolean => b.gate === undefined || (b.gate < DOORS.length ? (live.doors & (1 << b.gate)) === 0 : (b.slat as number) < live.boards[b.gate - DOORS.length]);
  const ramps: Ramp[] = [];
  for (const r of RAMPS) addRamp({ boxes, ramps }, r);
  const base = indexBoxes(boxes, FIELD_HALF);
  const spawns: Spawn[] = HALL_SPAWNS.map(([x, z]) => ({ x, y: 0, z, yaw: Math.atan2(-x, 6 - z) }));
  return {
    id: SURVIVAL_MAP, name: 'Frostline Station', loadout: [0, 1, 2], scoreLimit: 99999, matchMs: 3000000, duel: false, sight: 30, spawnFar: 12, navSpacing: 1.5, navRise: 0.8,
    boxes, ramps, spawns, pickups: [], ziplines: [], half: FIELD_HALF, terrain: null, forest: null, live,
    query: (a, b, c, d) => base.query(a, b, c, d).filter(solid),
    queryRay: (a, b, c, d, e) => base.queryRay(a, b, c, d, e).filter(solid),
  };
}
