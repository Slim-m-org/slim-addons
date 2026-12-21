import { PISTOL, RIFLE } from '../combat.ts';
import { PALETTE, type Spawn, type World } from '../world.ts';
import { barrier, container, crate, merge, perimeter, pillar, solidBlocksOf, solidFromOpen, isOpenIn, stack, type Part, type Rect } from '../mapkit/parts.ts';
import { compile } from '../mapkit/spec.ts';

// Quarry Gate, a walled depot for the 5v5 mode: attackers start south, defenders north, site A is north-west and B north-east.
export const BOMB_MAP = 5;
export const GATE_HALF = 40;
const WALL_H = 7;
const BLOCK_H = 5.5;

export type { Rect };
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

export const isOpen = (x: number, z: number): boolean => isOpenIn(OPEN, x, z);

// Solid blocks for everything that is not floor.
export const solidBlocks = (): Rect[] => solidBlocksOf(OPEN, H);

// Cover: on the sites, in the lanes and down the middle, so no straight line is longer than it needs to be.
function cover(): Part {
  const P = PALETTE;
  return merge(
    container({ x0: -33.2, x1: -30.8, z0: -30, z1: -23.5 }, 2.4, P.containerRed),
    stack(-25, -24), crate(-37.5, -15.5),
    barrier({ x0: -24, x1: -20, z0: -33.6, z1: -33 }),
    crate(-20, -20, 2, P.crateLite),
    pillar(26, -22), pillar(31, -30),
    stack(29.5, -25),
    container({ x0: 19.5, x1: 26, z0: -37.4, z1: -35 }, 2.4, P.container),
    barrier({ x0: 36.4, x1: 37, z0: -28, z1: -24 }),
    barrier({ x0: -5, x1: -1.5, z0: 6, z1: 6.6 }),
    barrier({ x0: 1.5, x1: 5, z0: -2, z1: -1.4 }),
    crate(3, 19), crate(-3, -20), crate(-37.4, 20),
    stack(-29.6, -6),
    container({ x0: 31, x1: 33.4, z0: 10, z1: 16 }, 2.4, P.container),
    crate(37.6, 22), crate(24, 30), crate(-10, -36.5), crate(10, -36.5), crate(-22, 35), crate(22, 35),
  );
}

// The covered east hall: a roof between the blocks on either side.
export const HALL: Rect = { x0: 29, x1: 35, z0: -2, z1: 6 };

export function buildGate(): World {
  const hall: Part = { boxes: [{ ...HALL, y0: 3.6, y1: 4.0, color: PALETTE.gantry, tag: 'roof' }], ramps: [] };
  return compile({
    rules: { id: BOMB_MAP, name: 'Quarry Gate', loadout: [RIFLE, PISTOL], scoreLimit: 999, matchMs: 3600000, duel: false, sight: 70, spawnFar: 30, navSpacing: 2, navHalf: H - 2 },
    half: H,
    parts: [perimeter(H, WALL_H, 1.5, PALETTE.wall), solidFromOpen(OPEN, H, BLOCK_H, PALETTE.bunker), hall, cover()],
    spawns: [...ATTACK_SPAWNS, ...DEFEND_SPAWNS],
  });
}
