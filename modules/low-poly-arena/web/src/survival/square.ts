// Tramway Square: a hillside market village at dusk, open to the sky. Walls stand on odd multiples of 0.75, and every gap is centred on the 1.5 m grid the nav graph uses.
import { LMG, MARKSMAN, SHOTGUN, SMG, TRIAD } from '../combat.ts';
import { CRATE_COST, NO_GATE, QUEST_ROPE, UPGRADES, type Door, type LayoutDef, type Lamp, type Opening, type Station, type StationKind, type Trap, type Vent } from './layoutdef.ts';

export const SQUARE_ID = 4;
export const SQ_EDGE_X = 30.75;
export const SQ_EDGE_Z = 18.75;
// Walls stand well above what a jump and a mantle reach from the highest roof or stall (about 5.7 m).
export const SQ_WALL_H = 7;
// The avenue between the two market wings, and the wall across it that shuts off the north terrace.
export const AVENUE_X = 14.25;
export const BAND_Z = -9.75;

const A_SQUARE = 0;
const A_TERRACE = 1;
const A_WEST = 2;
const A_EAST = 3;

type Site = [number, number, number, number, number];
const south = (area: number, xs: number[]): Site[] => xs.map((x) => [area, x, SQ_EDGE_Z, 0, -1]);
const north = (area: number, xs: number[]): Site[] => xs.map((x) => [area, x, -SQ_EDGE_Z, 0, 1]);
const west = (area: number, zs: number[]): Site[] => zs.map((z) => [area, -SQ_EDGE_X, z, 1, 0]);
const east = (area: number, zs: number[]): Site[] => zs.map((z) => [area, SQ_EDGE_X, z, -1, 0]);

const SITES: Site[] = [
  ...south(A_SQUARE, [-10.5, -4.5, 4.5, 10.5]), ...north(A_TERRACE, [-10.5, 10.5]),
  ...north(A_WEST, [-19.5]), ...west(A_WEST, [-9, 4.5]), ...south(A_WEST, [-19.5]),
  ...north(A_EAST, [19.5]), ...east(A_EAST, [-9, 4.5]), ...south(A_EAST, [19.5]),
];

const OPENINGS: Opening[] = SITES.map(([area, x, z, dx, dz], id) => ({ id, area, x, z, dx, dz }));

// The second door of a pair is opened by the first, so a gate across the avenue is as wide as the street.
const DOORS: Door[] = [
  { id: 0, x: -AVENUE_X, z: 7.5, alongX: false, cost: 750, label: 'West market', with: [1], span: 4.5 },
  { id: 1, x: -AVENUE_X, z: -4.5, alongX: false, cost: 0, label: 'West market', auto: true, span: 4.5 },
  { id: 2, x: AVENUE_X, z: 7.5, alongX: false, cost: 1000, label: 'Depot', with: [3], span: 4.5 },
  { id: 3, x: AVENUE_X, z: -4.5, alongX: false, cost: 0, label: 'Depot', auto: true, span: 4.5 },
  { id: 4, x: 0, z: BAND_Z, alongX: true, cost: 1250, label: 'Terrace', span: 4.5 },
  { id: 5, x: -AVENUE_X, z: -14.25, alongX: false, cost: 0, label: 'West lane', auto: true, span: 3, between: [A_TERRACE, A_WEST] },
  { id: 6, x: AVENUE_X, z: -14.25, alongX: false, cost: 0, label: 'Depot lane', auto: true, span: 3, between: [A_TERRACE, A_EAST] },
];

// No gate stands in the way of the tram that takes them home.
const GARAGE = NO_GATE;
const AREA_DOORS: number[][] = [[], [4], [0], [2]];

function areaAt(x: number, z: number): number {
  if (x < -AVENUE_X) return A_WEST;
  if (x > AVENUE_X) return A_EAST;
  return z < BAND_Z ? A_TERRACE : A_SQUARE;
}

const TRAPS: Trap[] = [
  { id: 0, name: 'Rail current', text: 'shocks the ground around the tram', cost: 450, cooldown: 40, secs: 3, x0: 4.5, z0: -6, x1: 12, z1: 12, dps: 110, slow: 0, shock: true },
];

const st = (id: number, kind: StationKind, x: number, z: number, yaw: number, cost: number, item: number, label: string, y = 0): Station => ({ id, kind, x, z, y, yaw, cost, item, label });
const W = Math.PI / 2;
const TERRACE_Y = 1.8;

// yaw 0 faces north (-z), PI faces south, PI/2 faces west and -PI/2 faces east: it is the way the stand faces, away from its wall.
const STATIONS: Station[] = [
  st(0, 'wall', 0, 18.45, 0, 800, SMG, 'Wasp SMG'),
  st(1, 'wall', -6, -9.35, Math.PI, 500, SHOTGUN, 'Scatter'),
  st(2, 'ammo', -13.85, 1.5, -W, 250, 0, 'Ammo'),
  st(3, 'trap', 13.85, 1.5, W, TRAPS[0].cost, 0, TRAPS[0].name),
  st(4, 'power', 0, -18.45, Math.PI, 0, 0, 'Generator', TERRACE_Y),
  st(5, 'bench', 11.25, -10.2, 0, UPGRADES[0].cost, 0, UPGRADES[0].name),
  st(6, 'ammo', 5.25, -10.2, 0, 250, 0, 'Ammo'),
  st(7, 'wall', -10.5, -10.15, 0, 1000, MARKSMAN, 'Heron Marksman'),
  st(8, 'crate', -29.9, 0, -W, CRATE_COST, 0, 'Mystery crate'),
  st(9, 'wall', -22.5, 18.45, 0, 1000, TRIAD, 'Triad'),
  st(10, 'bench', -20.25, -15.45, Math.PI, UPGRADES[1].cost, 1, UPGRADES[1].name),
  st(11, 'wall', 30.35, 8.25, W, 1800, LMG, 'Bulwark LMG'),
  st(12, 'bench', 22.5, -15.45, Math.PI, UPGRADES[2].cost, 2, UPGRADES[2].name),
  st(13, 'forge', 21.75, 15.3, 0, 0, 0, 'Whetstone'),
  // Stopping the bell: the rope in the tower, and a red lantern in each of the outer quarters. They carry no price.
  st(14, 'quest', 2, 0, W, 0, QUEST_ROPE, 'Bell rope'),
  st(15, 'quest', -27.3, -14.25, -W, 0, 1, 'Red lantern', 2.4),
  st(16, 'quest', 30.35, -1.5, W, 0, 2, 'Red lantern'),
  st(17, 'quest', -12.75, -18.3, Math.PI, 0, 3, 'Red lantern'),
];

// A crawler scales the outer wall, crosses its top and drops into the street on the far side.
const VENTS: Vent[] = [
  { id: 0, area: A_SQUARE, base: [0, 20.1], edge: [0, 18.75], hatch: [0, 16] },
  { id: 1, area: A_TERRACE, base: [12.75, -20.1], edge: [12.75, -18.75], hatch: [12, -16.5] },
  { id: 2, area: A_WEST, base: [-32.1, -3], edge: [-30.75, -3], hatch: [-28, -3] },
  { id: 3, area: A_EAST, base: [32.1, 3], edge: [30.75, 3], hatch: [28, 3] },
];

const lamp = (x: number, z: number, power = 16, y = 3.9): Lamp => ({ x, y, z, color: 0xffb25c, power, reach: 19, warm: true, pole: true });
const fire = (x: number, y: number, z: number, power = 14, color = 0xff8a3a): Lamp => ({ x, y, z, color, power, reach: 15, warm: true, fire: true });
// The first four are the street lamps, the fifth is the tower's lantern; the rest are braziers and the glow of rooms.
const LAMPS: Lamp[] = [
  lamp(-12, 15), lamp(12, 15), lamp(-12, -7.5), lamp(12, -7.5),
  { x: 0, y: 12.5, z: 0, color: 0xcfe6ff, power: 26, reach: 34, warm: false },
  lamp(0, -14.25, 13), lamp(-30, -3, 13), lamp(29.5, -3, 13),
  fire(-11, 0.9, 1.5), fire(11.5, 0.9, 1.5), fire(-21, 1.4, 10.5, 12), fire(21.75, 1.4, 12, 12),
  { x: -23, y: 2.2, z: -11, color: 0xffc477, power: 10, reach: 11, warm: true },
  { x: 24, y: 2.4, z: -12, color: 0x9be3b0, power: 8, reach: 10, warm: true },
];

export const SQUARE: LayoutDef = {
  id: SQUARE_ID, name: 'Tramway Square', fieldHalf: 42, wallH: SQ_WALL_H, edgeX: SQ_EDGE_X, edgeZ: SQ_EDGE_Z,
  areaNames: ['the square', 'the terrace', 'the west market', 'the depot yard'], areaDoors: AREA_DOORS, areaAt,
  openings: OPENINGS, doors: DOORS, garage: GARAGE, traps: TRAPS, stations: STATIONS, vents: VENTS,
  exitPad: { x: 8.25, z: 12, r: 2.4 }, tower: { x: 0, z: 0, half: 3 }, lamps: LAMPS, towerLamp: 4,
  hallSpawns: [[-4.5, 15], [-1.5, 15.75], [1.5, 15], [4.5, 15.75], [-3, 12.75], [3, 12.75]], spawnFocus: [0, 3],
  dimStart: true, snow: false, padSecs: 20, nearEntry: true, bossAt: [0, -5.25],
  // The lamps fail on the seventh night and the ninth has no pause in it.
  specials: { 7: 2, 9: 3 }, breakMs: (next) => (next === 5 || next === 7 || next === 10 ? 30000 : 25000),
};
