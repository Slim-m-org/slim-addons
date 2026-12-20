import { PISTOL } from '../combat.ts';
import { addCentered, indexBoxes, PALETTE, paneRing, type Box, type Spawn, type World } from '../world.ts';

// Quarry Gate: a walled depot built for the 5v5 charge mode. Attackers start in the south, defenders in the north,
// and the two sites sit in the north-west (A) and north-east (B), joined by a long west lane, a covered east hall and a middle street.
export const BOMB_MAP = 5;
export const GATE_HALF = 40;
const WALL_H = 7;
const BLOCK_H = 5.5;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Site { name: string; zone: Rect; at: { x: number; z: number }; color: number }

export const SITES: readonly Site[] = [
  { name: 'A', zone: { x0: -34, x1: -22, z0: -32, z1: -20 }, at: { x: -28, z: -26 }, color: 0xe0a62a },
  { name: 'B', zone: { x0: 22, x1: 34, z0: -32, z1: -20 }, at: { x: 27, z: -27 }, color: 0x35c0d6 },
];

export const inZone = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const siteAt = (x: number, z: number): number => SITES.findIndex((s) => inZone(s.zone, x, z));

// Where each side's players appear, five abreast in two rows, each turned towards the mouth of the middle street.
const row = (z: number, toward: number): Spawn[] => [-8, -4, 0, 4, 8].map((x) => ({ x, y: 0, z, yaw: Math.atan2(x, z - toward) }));
export const ATTACK_SPAWNS: readonly Spawn[] = [...row(31, 22), ...row(35, 22)];
export const DEFEND_SPAWNS: readonly Spawn[] = [...row(-31, -22), ...row(-35, -22)];
export const SPAWN_CENTRES = [{ x: 0, z: 33 }, { x: 0, z: -33 }];

const H = GATE_HALF;

// The floor everybody walks on; everything outside these is solid block.
export const OPEN: readonly Rect[] = [
  { x0: -H, x1: H, z0: 26, z1: H },
  { x0: -H, x1: -27, z0: 4, z1: 26 },
  { x0: -34, x1: -27, z0: 0, z1: 4 },
  { x0: -H, x1: -27, z0: -12, z1: 0 },
  { x0: -H, x1: -17, z0: -H, z1: -12 },
  { x0: -5, x1: 5, z0: -26, z1: 26 },
  { x0: -14, x1: 14, z0: -H, z1: -26 },
  { x0: -17, x1: -14, z0: -34, z1: -28 },
  { x0: 14, x1: 17, z0: -34, z1: -28 },
  { x0: -17, x1: -5, z0: -17, z1: -12 },
  { x0: 5, x1: 17, z0: -17, z1: -12 },
  { x0: 27, x1: H, z0: 6, z1: 26 },
  { x0: 29, x1: 35, z0: -2, z1: 6 },
  { x0: 27, x1: H, z0: -12, z1: -2 },
  { x0: 17, x1: H, z0: -H, z1: -12 },
  { x0: 5, x1: 27, z0: 14, z1: 18 },
];

const isOpen = (x: number, z: number): boolean => OPEN.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

// Solid blocks for everything that is not floor: runs along x for each band of z, and equal runs of neighbouring bands merged.
export function solidBlocks(): Rect[] {
  const xs = [...new Set([-H, H, ...OPEN.flatMap((r) => [r.x0, r.x1])])].filter((v) => v >= -H && v <= H).sort((a, b) => a - b);
  const zs = [...new Set([-H, H, ...OPEN.flatMap((r) => [r.z0, r.z1])])].filter((v) => v >= -H && v <= H).sort((a, b) => a - b);
  const out: Rect[] = [];
  let prev: Rect[] = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    const runs: Rect[] = [];
    let start: number | null = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const solid = !isOpen((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
      if (solid && start === null) start = xs[i];
      if ((!solid || i + 2 === xs.length) && start !== null) {
        runs.push({ x0: start, x1: solid ? xs[i + 1] : xs[i], z0: zs[j], z1: zs[j + 1] });
        start = null;
      }
    }
    const next: Rect[] = [];
    for (const r of runs) {
      const above = prev.find((p) => p.x0 === r.x0 && p.x1 === r.x1 && p.z1 === r.z0);
      if (above) {
        above.z1 = r.z1;
        next.push(above);
      } else {
        out.push(r);
        next.push(r);
      }
    }
    prev = next;
  }
  return out;
}

const PERIMETER_T = 1.5;

function perimeter(boxes: Box[]): void {
  const t = PERIMETER_T;
  const c = PALETTE.wall;
  boxes.push({ x0: -H - t, x1: H + t, z0: -H - t, z1: -H, y0: 0, y1: WALL_H, color: c });
  boxes.push({ x0: -H - t, x1: H + t, z0: H, z1: H + t, y0: 0, y1: WALL_H, color: c });
  boxes.push({ x0: -H - t, x1: -H, z0: -H, z1: H, y0: 0, y1: WALL_H, color: c });
  boxes.push({ x0: H, x1: H + t, z0: -H, z1: H, y0: 0, y1: WALL_H, color: c });
  paneRing(boxes, H + t / 2, H + t / 2, t / 2, WALL_H - 0.5);
}

// A block against the outer wall runs on into it, so the two never share a face and fight over it.
const intoPerimeter = (r: Rect): Rect => {
  const out = (v: number): number => (Math.abs(v) === H ? v + Math.sign(v) * PERIMETER_T : v);
  return { x0: out(r.x0), x1: out(r.x1), z0: out(r.z0), z1: out(r.z1) };
};

const put = (b: Box[], x0: number, x1: number, z0: number, z1: number, y1: number, color: number, y0 = 0): void => {
  b.push({ x0, x1, z0, z1, y0, y1, color });
};

// Cover: on the sites, in the lanes and down the middle, so no straight line is longer than it needs to be.
function cover(b: Box[]): void {
  const P = PALETTE;
  put(b, -33.2, -30.8, -30, -23.5, 2.4, P.containerRed);
  addCentered(b, -25, -24, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -25, -24, 1.2, 1.2, 1.0, P.crateTeal, 1.0);
  addCentered(b, -37.5, -15.5, 1.8, 1.8, 1.0, P.crate);
  put(b, -24, -20, -33.6, -33, 1.1, P.concrete);
  put(b, -21, -19, -21, -19, 1.0, P.crateLite);
  addCentered(b, 26, -22, 1.6, 1.6, 5, P.pillar);
  addCentered(b, 31, -30, 1.6, 1.6, 5, P.pillar);
  addCentered(b, 29.5, -25, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, 29.5, -25, 1.2, 1.2, 1.0, P.crateTeal, 1.0);
  put(b, 19.5, 26, -37.4, -35, 2.4, P.container);
  put(b, 36.4, 37, -28, -24, 1.1, P.concrete);
  put(b, -5, -1.5, 6, 6.6, 1.1, P.concrete);
  put(b, 1.5, 5, -2, -1.4, 1.1, P.concrete);
  addCentered(b, 3, 19, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -3, -20, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -37.4, 20, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -29.6, -6, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -29.6, -6, 1.2, 1.2, 1.0, P.crateTeal, 1.0);
  put(b, 31, 33.4, 10, 16, 2.4, P.container);
  addCentered(b, 37.6, 22, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, 24, 30, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -10, -36.5, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, 10, -36.5, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, -22, 35, 1.8, 1.8, 1.0, P.crate);
  addCentered(b, 22, 35, 1.8, 1.8, 1.0, P.crate);
}

// The covered east hall: a roof between the blocks on either side.
export const HALL: Rect = { x0: 29, x1: 35, z0: -2, z1: 6 };

export function buildGate(): World {
  const boxes: Box[] = [];
  perimeter(boxes);
  for (const r of solidBlocks()) boxes.push({ ...intoPerimeter(r), y0: 0, y1: BLOCK_H, color: PALETTE.bunker });
  put(boxes, HALL.x0, HALL.x1, HALL.z0, HALL.z1, 4.0, PALETTE.gantry, 3.6);
  cover(boxes);
  return {
    id: BOMB_MAP, name: 'Quarry Gate', loadout: [0, PISTOL], scoreLimit: 999, matchMs: 3600000, duel: false, sight: 70, spawnFar: 30, navSpacing: 2, navHalf: H - 2,
    boxes, ramps: [], spawns: [...ATTACK_SPAWNS, ...DEFEND_SPAWNS], pickups: [], ziplines: [], half: H, terrain: null, forest: null, ...indexBoxes(boxes, H),
  };
}
