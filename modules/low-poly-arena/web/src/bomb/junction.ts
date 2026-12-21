import { PISTOL, RIFLE } from '../combat.ts';
import { paneBox, PALETTE, type Ramp, type Spawn, type World } from '../world.ts';
import { barrier, container, crate, isOpenIn, merge, perimeter, pillar, solidBlocksOf, solidFromOpen, stack, stairs, type Part, type Rect } from '../mapkit/parts.ts';
import { compile } from '../mapkit/spec.ts';
import type { BombLayout, Hold, Site, Spot3 } from './layout.ts';
import { bank, lift, railing, slab, storey } from './junctionparts.ts';

// Kestrel Junction, a rail town for the 5v5 mode: attackers start in the town to the south, defenders in the depot to the north, and the railway runs on an embankment between them.
export const JUNCTION_MAP = 6;
export const JUNCTION_HALF = 70;
const H = JUNCTION_HALF;
// The embankment top and every upper floor.
export const UP = 3;
const SLAB = 0.3;
const BLOCK_H = 7.5;
const WALL_H = 10;

export const COLORS = {
  brick: 0x9a5a44, stone: 0x8e8a80, plaster: 0xc9bc9e, timber: 0x6b4a33, slate: 0x4c5560, floor: 0x7d6a55, bank: 0x847a6c, iron: 0x3f464e, shed: 0x8a7f6c,
  wagon: 0x6e3b32, wagonB: 0x3d5a6e, coal: 0x2d2c2b, sleeper: 0x5a4636,
};

// Where the railway crosses: the embankment strip, and the two places it bridges a way underneath.
export const EMBANKMENT: Rect = { x0: -H, x1: H, z0: -18, z1: -6 };
export const BRIDGE: Rect = { x0: -66, x1: -56, z0: -18, z1: -6 };
export const SUBWAY: Rect = { x0: 22, x1: 26, z0: -18, z1: -6 };

// The buildings a body can go into.
export const STATION: Rect = { x0: -16, x1: 12, z0: -6, z1: 8 };
export const SIGNAL_BOX: Rect = { x0: -40, x1: -28, z0: -44, z1: -32 };
export const SHED: Rect = { x0: 40, x1: H, z0: -62, z1: -38 };
export const TERRACE: Rect = { x0: -38, x1: -16, z0: -32, z1: -18 };
export const OFFICE: Rect = { x0: 40, x1: 48, z0: -46, z1: -38 };
export const DOCK: Rect = { x0: 48, x1: H, z0: -62, z1: -56 };
export const LOCO: Rect = { x0: -66, x1: -56, z0: -40.5, z1: -37.5 };
export const TOWER: Rect = { x0: -H, x1: -66, z0: -41, z1: -37 };
export const COAL_STAGE: Rect = { x0: -H, x1: -64, z0: -62, z1: -46 };
// The lamp store's end wall on the terrace, which keeps the terrace from looking straight down the square.
export const GABLE: Rect = { x0: -18, x1: -16, z0: -32, z1: -19.5 };
export const BALCONY: Rect = { x0: -43, x1: -40, z0: -42, z1: -34 };

// The ground everybody walks on at street level; everything outside these, the embankment and the buildings, is a town block.
export const OPEN: readonly Rect[] = [
  { x0: -12, x1: 12, z0: -68, z1: -54 },
  { x0: -42, x1: -12, z0: -68, z1: -62 },
  { x0: 12, x1: H, z0: -68, z1: -62 },
  { x0: -H, x1: -38, z0: -66, z1: -18 },
  SIGNAL_BOX,
  { x0: -28, x1: -16, z0: -38, z1: -32 },
  TERRACE,
  { x0: -16, x1: 16, z0: -50, z1: -18 },
  { x0: -6, x1: 6, z0: -54, z1: -50 },
  { x0: 18, x1: 34, z0: -34, z1: -18 },
  { x0: 34, x1: H, z0: -38, z1: -18 },
  { x0: 34, x1: 40, z0: -62, z1: -38 },
  SHED,
  EMBANKMENT,
  STATION,
  { x0: -26, x1: 18, z0: 8, z1: 30 },
  { x0: -6, x1: 6, z0: 30, z1: 54 },
  { x0: -12, x1: 12, z0: 54, z1: 68 },
  { x0: -56, x1: -6, z0: 40, z1: 48 },
  { x0: -56, x1: -46, z0: 22, z1: 48 },
  { x0: -66, x1: -46, z0: 18, z1: 26 },
  { x0: -66, x1: -56, z0: -6, z1: 26 },
  { x0: -56, x1: -26, z0: 12, z1: 18 },
  { x0: 12, x1: 48, z0: 56, z1: 64 },
  { x0: 40, x1: 48, z0: 20, z1: 64 },
  { x0: 22, x1: 48, z0: 12, z1: 20 },
  { x0: 18, x1: 22, z0: 20, z1: 26 },
  { x0: 20, x1: 28, z0: -6, z1: 20 },
  { x0: 31, x1: 37, z0: -6, z1: 12 },
];

export const isOpen = (x: number, z: number): boolean => isOpenIn(OPEN, x, z);
export const solidBlocks = (): Rect[] => solidBlocksOf(OPEN, H);

export const SITES: readonly Site[] = [
  { name: 'A', zone: { x0: -62, x1: -46, z0: -60, z1: -42 }, at: { x: -54, z: -51 }, color: 0xe0a62a },
  { name: 'B', zone: { x0: 50, x1: 66, z0: -54, z1: -42 }, at: { x: 58, z: -48 }, color: 0x35c0d6 },
];

const row = (z: number, toward: number): Spawn[] => [-8, -4, 0, 4, 8].map((x) => ({ x, y: 0, z, yaw: Math.atan2(x, z - toward) }));
export const ATTACK_SPAWNS: readonly Spawn[] = [...row(60, 40), ...row(64, 40)];
export const DEFEND_SPAWNS: readonly Spawn[] = [...row(-60, -40), ...row(-64, -40)];
export const SPAWN_CENTRES = [{ x: 0, z: 62 }, { x: 0, z: -62 }];

const at3 = (x: number, z: number, y = 0): Spot3 => (y ? { x, y, z } : { x, z });

// Two on each site, one on the platform over the middle; the second A hold is the signal box window.
const HOLDS: readonly Hold[] = [
  { at: at3(-56, -56), look: { x: -61, z: -20 } },
  { at: at3(60, -50), look: { x: 56, z: -38 } },
  { at: at3(-6, -34), look: { x: 0, z: -18 } },
  { at: at3(-36, -38, UP), look: { x: -60, z: -22 } },
  { at: at3(45, -43, UP), look: { x: 56, z: -38 } },
];

export const JUNCTION_LAYOUT: BombLayout = {
  map: JUNCTION_MAP, sites: SITES, attack: ATTACK_SPAWNS, defend: DEFEND_SPAWNS, centres: SPAWN_CENTRES, holds: HOLDS, rotates: [[2, 4, 1], [2, 3, 0]],
  stages: [{ x: -61, z: 4 }, { x: 24, z: 8 }],
  flanks: [at3(-22, -12, UP), at3(44, -12, UP)],
  threatReach: 24,
  calls: [at3(-61, -12), at3(24, -12)],
};

// The railway: a bank three metres high with a road bridge over A long and a subway towards B.
function embankment(): Part {
  const c = COLORS.bank;
  const spans: Rect[] = [
    { x0: -H, x1: BRIDGE.x0, z0: -18, z1: -6 },
    { x0: BRIDGE.x1, x1: SUBWAY.x0, z0: -18, z1: -6 },
    { x0: SUBWAY.x1, x1: H, z0: -18, z1: -6 },
  ];
  const deckTop = slab([BRIDGE, SUBWAY], UP, 0.4, COLORS.stone, 'roof');
  const edge = [
    railing(-17.8, BRIDGE.x0, BRIDGE.x1, true, UP), railing(-6.2, BRIDGE.x0, BRIDGE.x1, true, UP),
    railing(-17.8, -H, BRIDGE.x0, true, UP), railing(-17.8, BRIDGE.x1, -38, true, UP), railing(-17.8, -16, -2.5, true, UP), railing(-17.8, 2.5, 34, true, UP), railing(-17.8, 34, 59, true, UP), railing(-17.8, 65, H, true, UP),
    railing(-6.2, -56, STATION.x0, true, UP), railing(-6.2, STATION.x1, 30.5, true, UP), railing(-6.2, 37.5, H, true, UP),
  ];
  return merge(bank(spans, UP, c), deckTop, ...edge);
}

// The station: a ticket hall at street level and a waiting floor level with the platform, joined by a stair in the middle.
function station(): Part {
  const r = STATION;
  const c = COLORS.brick;
  const up: Ramp = { x0: -2.4, x1: 2.4, z0: -3, z1: 6, axis: 'z', hiAt: -3, yHi: UP, yLo: 0, color: COLORS.timber };
  return merge(
    storey({ rect: r, base: 0, h: UP, color: c, sides: { z1: [{ at: -10, kind: 'door', w: 2 }, { at: -5, kind: 'window', w: 1.6 }, { at: 0, kind: 'window', w: 1.6 }, { at: 6, kind: 'door', w: 2 }, { at: 10, kind: 'window', w: 1.4 }], x0: [{ at: 2, kind: 'window', w: 1.4 }], x1: [{ at: 2, kind: 'window', w: 1.4 }] } }),
    storey({ rect: r, base: UP, h: 3.2, color: c, top: true, sides: { z1: [{ at: -12, kind: 'window', w: 1.6 }, { at: -6, kind: 'window', w: 1.6 }, { at: 6, kind: 'window', w: 1.6 }, { at: 10, kind: 'window', w: 1.4 }], z0: [{ at: -10, kind: 'window', w: 1.6 }, { at: 0, kind: 'door', w: 2 }, { at: 8, kind: 'door', w: 2 }], x0: [{ at: 2, kind: 'window', w: 1.4 }], x1: [{ at: 2, kind: 'window', w: 1.4 }] } }),
    slab([{ x0: r.x0, x1: -2.4, z0: r.z0, z1: r.z1 }, { x0: 2.4, x1: r.x1, z0: r.z0, z1: r.z1 }, { x0: -2.4, x1: 2.4, z0: r.z0, z1: -3 }], UP, SLAB, COLORS.floor, 'deck'),
    slab([r], UP + 3.5, SLAB, COLORS.slate, 'roof'),
    stairs(up),
    railing(-2.6, -3, 7.8, false, UP), railing(2.6, -3, 7.8, false, UP),
    barrier({ x0: -14, x1: -9, z0: -2.6, z1: -1.9 }, 1.1, COLORS.timber), cap({ x0: -14, x1: -9, z0: -2.6, z1: -1.9 }, 1.1),
    crate(8, -3, 1.4, COLORS.timber), crate(-13, 5.4, 1.2, COLORS.timber),
  );
}

// The signal box over site A: a lever room upstairs with a window and a balcony looking across the yard, and a stair along its north wall.
function signalBox(): Part {
  const r = SIGNAL_BOX;
  const c = COLORS.brick;
  const up: Ramp = { x0: -38, x1: -29, z0: -44, z1: -41, axis: 'x', hiAt: -38, yHi: UP, yLo: 0, color: COLORS.timber };
  return merge(
    storey({ rect: r, base: 0, h: UP, color: c, sides: { x0: [{ at: -38, kind: 'door', w: 2 }], x1: [{ at: -34, kind: 'door', w: 2 }], z0: [], z1: [] } }),
    storey({ rect: r, base: UP, h: 3, color: c, top: true, sides: { x0: [{ at: -40, kind: 'door', w: 2 }, { at: -36, kind: 'window', w: 3 }], x1: [{ at: -36, kind: 'window', w: 1.6 }], z1: [{ at: -34, kind: 'door', w: 2 }], z0: [{ at: -34, kind: 'window', w: 1.6 }] } }),
    slab([{ x0: r.x0, x1: r.x1, z0: -41, z1: r.z1 }, { x0: r.x0, x1: -38, z0: r.z0, z1: -41 }], UP, SLAB, COLORS.floor, 'deck'),
    slab([r], UP + 3.3, SLAB, COLORS.slate, 'roof'),
    stairs(up),
    railing(-42.8, -41.8, -34.2, false, UP),
    slab([BALCONY], UP, SLAB, COLORS.timber, 'deck'),
    railing(-41.8, -43, -40, true, UP), railing(-34.2, -43, -40, true, UP),
    barrier({ x0: -36, x1: -32, z0: -39.4, z1: -38.8 }, 1.1, COLORS.iron),
  );
}

// The goods shed is site B: one tall hall with a loading dock along the back, an office with a gallery over the floor, and skylights in the roof.
function shed(): Part {
  const r = SHED;
  const c = COLORS.shed;
  const roofH = 7;
  const strips: Rect[] = [];
  for (let x = r.x0; x < r.x1; x += 6) strips.push({ x0: x, x1: Math.min(r.x1, x + 4.5), z0: r.z0, z1: r.z1 });
  const office = OFFICE;
  const up: Ramp = { x0: 40.2, x1: 43, z0: -55, z1: -46, axis: 'z', hiAt: -46, yHi: UP, yLo: 0, color: COLORS.timber };
  const dock: Ramp = { x0: 48, x1: 52, z0: -56, z1: -52, axis: 'z', hiAt: -56, yHi: 1.2, yLo: 0, color: COLORS.stone };
  return merge(
    storey({ rect: r, base: 0, h: roofH, color: c, top: true, sides: { z1: [{ at: 44, kind: 'door', w: 2 }, { at: 50, kind: 'window', w: 2 }, { at: 56, kind: 'door', w: 4, head: 3.4 }, { at: 63, kind: 'window', w: 2 }], x0: [{ at: -58, kind: 'door', w: 2 }, { at: -50, kind: 'window', w: 1.6 }], z0: [{ at: 44, kind: 'door', w: 2 }, { at: 58, kind: 'window', w: 2, sill: 2 }] } }),
    slab(strips, roofH + 0.3, 0.3, COLORS.slate, 'roof'),
    storey({ rect: office, base: 0, h: UP, color: COLORS.plaster, sides: { z0: [{ at: 46, kind: 'door', w: 2 }], x1: [{ at: -42, kind: 'window', w: 1.6 }] } }),
    slab([office], UP, SLAB, COLORS.floor, 'deck'),
    railing(47.8, -46, -38.2, false, UP), railing(-45.8, 43.2, 48, true, UP),
    stairs(up),
    bank([DOCK], 1.2, COLORS.stone, 'deck'),
    stairs(dock),
    stack(60, -44, 1.6, COLORS.timber, COLORS.sleeper), crate(54, -51, 1.6, COLORS.timber), crate(63, -52, 1.4, COLORS.sleeper),
    container({ x0: 52, x1: 58, z0: -46.4, z1: -44 }, 2.4, COLORS.wagonB),
    barrier({ x0: 61, x1: 66, z0: -40.6, z1: -40 }, 1.1, COLORS.iron),
    crate(66, -60, 1.6, COLORS.timber), crate(56, -59.2, 1.6, COLORS.timber),
  );
}

// Site A: the engine yard, with a locomotive standing on the turntable road, a coal stage, and stacks of sleepers.
function engineYard(): Part {
  const coalUp: Ramp = { x0: -70, x1: -64, z0: -46, z1: -42, axis: 'z', hiAt: -46, yHi: 1.2, yLo: 0, color: COLORS.stone };
  return merge(
    loco(), hut(TOWER, 7.6, 0, COLORS.iron),
    bank([COAL_STAGE], 1.2, COLORS.stone, 'deck'),
    stairs(coalUp),
    stack(-58, -55, 1.8, COLORS.sleeper, COLORS.timber), crate(-48, -58, 1.8, COLORS.sleeper), crate(-50, -47, 1.6, COLORS.coal),
    barrier({ x0: -56, x1: -51, z0: -62.6, z1: -62 }, 1.1, COLORS.iron),
    stack(-44, -26, 1.8, COLORS.sleeper, COLORS.timber), crate(-64, -24, 1.8, COLORS.sleeper), crate(-48, -22, 1.6, COLORS.coal),
    pillar(-60, -27, 6, 1.4, COLORS.iron), hut({ x0: -55, x1: -51, z0: -30, z1: -28 }, 2.6, 0, COLORS.sleeper),
  );
}

// The terrace roofs of the lamp stores, level with the platform, from which the signal box is entered upstairs.
function terrace(): Part {
  return merge(bank([TERRACE], UP, COLORS.stone), railing(-37.8, -32, -18, false, UP), railing(-31.8, -28, -18, true, UP), hut(GABLE, 3.4, UP));
}

// The shunting engine: a frame, a long bonnet and a cab, with panes over it so nobody climbs onto it.
function loco(): Part {
  const r = LOCO;
  const boxes = [
    { ...r, y0: 0, y1: 1.2, color: COLORS.iron, tag: 'container' },
    { x0: r.x0 + 0.5, x1: r.x1 - 2.5, z0: r.z0 + 0.4, z1: r.z1 - 0.4, y0: 1.2, y1: 3, color: COLORS.wagon, tag: 'container' },
    { x0: r.x1 - 2.5, x1: r.x1, z0: r.z0, z1: r.z1, y0: 1.2, y1: 3.6, color: COLORS.wagon, tag: 'container' },
  ];
  return { boxes: [...boxes, paneBox(r.x0, r.x1, r.z0, r.z1, 1.2)], ramps: [] };
}

// Panes over a top nobody should stand on.
const cap = (r: Rect, y: number): Part => ({ boxes: [paneBox(r.x0, r.x1, r.z0, r.z1, y)], ramps: [] });

// A lamp hut or a relay cabinet: solid, taller than a jump reaches, standing on the floor `y`.
const hut = (r: Rect, h: number, y = 0, color: number = COLORS.brick): Part => ({ boxes: [{ ...r, y0: y, y1: y + h, color, tag: 'block' }, paneBox(r.x0, r.x1, r.z0, r.z1, y + h)], ramps: [] });

// What stands on the railway: wagons on both roads, and at three places a hut, a cabinet and a wagon staggered across the bank, so no line runs its whole length.
function railway(): Part {
  const wagon = (x0: number, x1: number, z0: number): Part => merge(lift(container({ x0, x1, z0, z1: z0 + 2.8 }, 2.6, x0 > 0 ? COLORS.wagonB : COLORS.wagon), UP), cap({ x0, x1, z0, z1: z0 + 2.8 }, UP + 2.6));
  return merge(
    wagon(-50, -42, -16.4), wagon(-40, -32, -16.4), wagon(-30, -22, -10.4), hut({ x0: -36, x1: -33, z0: -14, z1: -10 }, 2.6, UP, COLORS.iron), hut({ x0: -45, x1: -43, z0: -7.8, z1: -6 }, 2.6, UP),
    wagon(-14, -6, -16.4), hut({ x0: 4, x1: 7, z0: -14, z1: -10 }, 2.6, UP, COLORS.iron),
    wagon(12, 20, -10.4), wagon(30, 38, -16.4), wagon(40, 48, -16.4), hut({ x0: 26, x1: 29, z0: -14, z1: -10 }, 2.6, UP, COLORS.iron), hut({ x0: 44, x1: 46, z0: -7.8, z1: -6 }, 2.6, UP),
    hut({ x0: -26, x1: -24, z0: -18, z1: -16.2 }, 2.6, UP), hut({ x0: 22, x1: 24, z0: -18, z1: -16.2 }, 2.6, UP),
    lift(barrier({ x0: -10, x1: -6, z0: -11.6, z1: -11 }), UP), lift(crate(10, -14.4, 1.4, COLORS.timber), UP), lift(crate(-58, -12, 1.6, COLORS.sleeper), UP),
    lift(crate(56, -9, 1.6, COLORS.sleeper), UP), lift(barrier({ x0: -64, x1: -60, z0: -9.3, z1: -8.7 }), UP), lift(crate(62, -14, 1.6, COLORS.sleeper), UP),
  );
}

// Cover in the middle and along the lanes, so no straight line is longer than a bot sees.
function cover(): Part {
  const P = PALETTE;
  const sq: Ramp = { x0: -2, x1: 2, z0: -30, z1: -18, axis: 'z', hiAt: -18, yHi: UP, yLo: 0, color: COLORS.stone };
  const bStair: Ramp = { x0: 60, x1: 64, z0: -30, z1: -18, axis: 'z', hiAt: -18, yHi: UP, yLo: 0, color: COLORS.stone };
  const goods: Ramp = { x0: 31, x1: 37, z0: -6, z1: 8, axis: 'z', hiAt: -6, yHi: UP, yLo: 0, color: COLORS.stone };
  return merge(
    stairs(sq), stairs(bStair), stairs(goods), railway(),
    container({ x0: -12, x1: -6, z0: -46, z1: -43.6 }, 2.4, P.container), stack(10, -40, 1.8), crate(-10, -26, 1.6), crate(10, -21, 1.4),
    pillar(10, -27, 8, 2.4, COLORS.iron), hut({ x0: -59, x1: -52, z0: 18, z1: 21 }, 3.2),
    barrier({ x0: 4, x1: 8, z0: -34.6, z1: -34 }),
    crate(28, -30, 1.8, COLORS.sleeper), stack(40, -24, 1.8), container({ x0: 44, x1: 46.4, z0: -34, z1: -28 }, 2.4, P.containerRed), crate(54, -28, 1.6), barrier({ x0: 62, x1: 66, z0: -33.6, z1: -33 }),
    crate(-61, 12, 1.8, COLORS.sleeper), barrier({ x0: -66, x1: -62, z0: 0.4, z1: 1 }), crate(-58, -2, 1.4),
    stack(-38, 15, 1.6), crate(-20, 20, 1.8), barrier({ x0: -4, x1: 0, z0: 18, z1: 18.6 }), crate(12, 26, 1.6), container({ x0: 8, x1: 14, z0: 14, z1: 16.4 }, 2.4, P.container),
    crate(24, 4, 1.6), stack(26, 16, 1.6), crate(44, 30, 1.8), barrier({ x0: 40, x1: 44, z0: 44, z1: 44.6 }), crate(30, 58, 1.6),
    crate(-30, 44, 1.6), stack(-50, 34, 1.8), crate(-3, 40, 1.4), crate(-8, -66, 1.6), crate(8, -66, 1.6),
    crate(36, -46, 1.6),
    hut({ x0: -31, x1: -29, z0: -68, z1: -65 }, 3.2), hut({ x0: -25, x1: -23, z0: -65, z1: -62 }, 3.2),
    hut({ x0: 27, x1: 29, z0: -65, z1: -62 }, 3.2), hut({ x0: 33, x1: 35, z0: -68, z1: -65 }, 3.2),
  );
}

// Panes over every roof, so the roofs drawn over the town blocks and buildings can be neither reached nor stood on.
function roofPanes(): Part {
  const roofs: Array<[Rect, number]> = [[STATION, UP + 3.5], [SIGNAL_BOX, UP + 3.3], [SHED, 7.3]];
  return merge(...solidBlocks().map((r) => cap(r, BLOCK_H)), ...roofs.map(([r, y]) => cap(r, y)));
}

export function buildJunction(): World {
  return compile({
    rules: { id: JUNCTION_MAP, name: 'Kestrel Junction', loadout: [RIFLE, PISTOL], scoreLimit: 999, matchMs: 3600000, duel: false, sight: 70, spawnFar: 30, navSpacing: 2, navHalf: H - 2 },
    half: H,
    parts: [perimeter(H, WALL_H, 1.5, PALETTE.wall), solidFromOpen(OPEN, H, BLOCK_H, COLORS.plaster), embankment(), station(), signalBox(), shed(), engineYard(), terrace(), cover(), roofPanes()],
    spawns: [...ATTACK_SPAWNS, ...DEFEND_SPAWNS],
  });
}
