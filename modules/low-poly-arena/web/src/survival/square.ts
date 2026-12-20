// Tramway Square: a hillside market village at dusk, open to the sky. Walls stand on odd multiples of 0.75, and every gap is centred on the 1.5 m grid the nav graph uses.
import { CRATE_COST, LAMP_COST, POWER_COST, UPGRADES, type Door, type LayoutDef, type Lamp, type Opening, type Station, type StationKind, type Steam, type Trap, type Vent } from './layoutdef.ts';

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
  ...south(A_SQUARE, [-10.5, -4.5, 4.5, 10.5]), ...north(A_TERRACE, [-7.5, 0, 7.5]),
  ...north(A_WEST, [-25.5, -19.5]), ...south(A_WEST, [-25.5, -19.5]), ...west(A_WEST, [-9, 4.5, 12]),
  ...north(A_EAST, [19.5, 25.5]), ...south(A_EAST, [16.5, 19.5]), ...east(A_EAST, [-9, 4.5, 12]),
];

const OPENINGS: Opening[] = SITES.map(([area, x, z, dx, dz], id) => ({ id, area, x, z, dx, dz }));

// The second door of a pair is opened by the first, so a gate across the avenue is as wide as the street.
const DOORS: Door[] = [
  { id: 0, x: -AVENUE_X, z: 6.75, alongX: false, cost: 750, label: 'West market gate', with: [1], span: 9 },
  { id: 1, x: -AVENUE_X, z: -3.75, alongX: false, cost: 0, label: 'West market gate', auto: true, span: 9 },
  { id: 2, x: AVENUE_X, z: 6.75, alongX: false, cost: 1000, label: 'Depot gate', with: [3], span: 9 },
  { id: 3, x: AVENUE_X, z: -3.75, alongX: false, cost: 0, label: 'Depot gate', auto: true, span: 9 },
  { id: 4, x: -3, z: BAND_Z, alongX: true, cost: 1250, label: 'Terrace gate', with: [5] },
  { id: 5, x: 3, z: BAND_Z, alongX: true, cost: 0, label: 'Terrace gate', auto: true },
  { id: 6, x: SQ_EDGE_X, z: -3, alongX: false, cost: 0, label: 'Tram depot gate', auto: true },
];

const GARAGE = 6;
const AREA_DOORS: number[][] = [[], [4, 5], [0, 1], [2, 3]];

function areaAt(x: number, z: number): number {
  if (x < -AVENUE_X) return A_WEST;
  if (x > AVENUE_X) return A_EAST;
  return z < BAND_Z ? A_TERRACE : A_SQUARE;
}

const TRAPS: Trap[] = [
  { id: 0, name: 'Boiler jets', text: 'scalds the south side of the square', cost: 350, cooldown: 30, secs: 4, x0: -9, z0: 10.5, x1: 9, z1: 16.5, dps: 70, slow: 0 },
  { id: 1, name: 'Rail current', text: 'shocks the ground around the tram', cost: 450, cooldown: 40, secs: 3, x0: 4.5, z0: -6, x1: 12, z1: 12, dps: 110, slow: 0 },
  { id: 2, name: 'Oil slick', text: 'slows every foe in the depot yard', cost: 300, cooldown: 35, secs: 8, x0: 15, z0: -18, x1: 30, z1: 18, dps: 8, slow: 0.4 },
];

const st = (id: number, kind: StationKind, x: number, z: number, yaw: number, cost: number, item: number, label: string, y = 0): Station => ({ id, kind, x, z, y, yaw, cost, item, label });
const W = Math.PI / 2;
const TERRACE_Y = 1.8;

// yaw 0 faces north (-z), PI faces south, PI/2 faces west and -PI/2 faces east: it is the way the stand faces, away from its wall.
const STATIONS: Station[] = [
  st(0, 'wall', 0, 18.45, 0, 800, 4, 'Wasp SMG'),
  st(1, 'ammo', -7.5, 18.45, 0, 250, 0, 'Ammo'),
  st(2, 'wall', -5.6, -9.35, Math.PI, 500, 1, 'Scatter'),
  st(3, 'bench', -6, 16.5, 0, UPGRADES[3].cost, 3, UPGRADES[3].name),
  st(4, 'ammo', 10.4, -9.35, Math.PI, 250, 0, 'Ammo'),
  st(5, 'crate', 13.85, 15.4, W, CRATE_COST, 0, 'Mystery crate'),
  st(6, 'lamp', 1.5, 0, W, LAMP_COST, 0, 'Lamp'),
  st(7, 'forge', -12.6, 15.75, -W, 0, 0, 'Whetstone'),
  st(8, 'trap', 9, 17, 0, TRAPS[0].cost, 0, TRAPS[0].name),
  st(9, 'trap', 5.2, -9.35, Math.PI, TRAPS[1].cost, 1, TRAPS[1].name),
  st(10, 'wall', -3.75, -18.45, Math.PI, 1000, 5, 'Heron Marksman'),
  st(11, 'power', 3.75, -18.45, Math.PI, POWER_COST, 0, 'Generator'),
  st(12, 'bench', -9.75, -14.25, 0, UPGRADES[2].cost, 2, UPGRADES[2].name, TERRACE_Y),
  st(13, 'plate', 7.5, -10.2, 0, 1500, 0, 'Iron straps'),
  st(14, 'ammo', -13.85, -11.25, -W, 250, 0, 'Ammo'),
  st(15, 'wall', -30.35, -3, -W, 1200, 2, 'Longbow Sniper'),
  st(16, 'bench', -20.25, -15.45, Math.PI, UPGRADES[1].cost, 1, UPGRADES[1].name),
  st(17, 'wall', -30.35, 8.25, -W, 1800, 6, 'Bulwark LMG'),
  st(18, 'bench', -21, 13.95, 0, UPGRADES[4].cost, 4, UPGRADES[4].name),
  st(19, 'wall', -22.5, 18.45, 0, 450, 7, 'Kestrel Blade'),
  st(20, 'wall', 30.35, 8.25, W, 1000, 11, 'Triad'),
  st(21, 'wall', 22.5, -18.45, Math.PI, 1800, 12, 'Anvil'),
  st(22, 'bench', 22.5, -15.45, Math.PI, UPGRADES[0].cost, 0, UPGRADES[0].name),
  st(23, 'wall', 22.5, 18.45, 0, 1200, 13, 'Hush Crossbow'),
  st(24, 'wall', 30.35, -6.75, W, 1500, 14, 'Spindle'),
  st(25, 'trap', 14.65, 14.7, -W, TRAPS[2].cost, 2, TRAPS[2].name),
];

// A crawler scales the outer wall, crosses its top and drops into the street on the far side.
const VENTS: Vent[] = [
  { id: 0, area: A_SQUARE, base: [0, 20.1], edge: [0, 18.75], hatch: [0, 16] },
  { id: 1, area: A_TERRACE, base: [3.75, -20.1], edge: [3.75, -18.75], hatch: [3.75, -16] },
  { id: 2, area: A_WEST, base: [-32.1, -3], edge: [-30.75, -3], hatch: [-28, -3] },
  { id: 3, area: A_EAST, base: [32.1, 3], edge: [30.75, 3], hatch: [28, 3] },
];

// The cracked main under the square: three vents along the cut past the tram, one after another, and one on the west lane.
const STEAM: Steam[] = [
  { x: 4.9, z: -1.5, r: 1.9, every: 9, on: 3, offset: 0, dps: 38 },
  { x: 4.9, z: 4.5, r: 1.9, every: 9, on: 3, offset: 3, dps: 38 },
  { x: -8.25, z: 2.25, r: 1.9, every: 9, on: 3, offset: 6, dps: 38 },
];

const lamp = (x: number, z: number, power = 16, y = 3.9): Lamp => ({ x, y, z, color: 0xffb25c, power, reach: 19, warm: true, pole: true });
const fire = (x: number, y: number, z: number, power = 14, color = 0xff8a3a): Lamp => ({ x, y, z, color, power, reach: 15, warm: true, fire: true });
// The first four are the street lamps, the fifth is the tower's lantern; the rest are braziers, a burning stall and the glow of rooms.
const LAMPS: Lamp[] = [
  lamp(-12, 15), lamp(12, 15), lamp(-12, -7.5), lamp(12, -7.5),
  { x: 0, y: 12.5, z: 0, color: 0xcfe6ff, power: 26, reach: 34, warm: false },
  lamp(0, -14.25, 13), lamp(-30, -3, 13), lamp(29.5, -3, 13),
  fire(-11, 0.9, 1.5), fire(11.5, 0.9, 1.5), fire(10.9, 1.8, -15, 18), fire(-21, 1.4, 10.5, 12), fire(21.75, 1.4, 12, 12),
  { x: -23, y: 2.2, z: -11, color: 0xffc477, power: 10, reach: 11, warm: true },
  { x: 24, y: 2.4, z: -12, color: 0x9be3b0, power: 8, reach: 10, warm: true },
];

export const SQUARE: LayoutDef = {
  id: SQUARE_ID, name: 'Tramway Square', fieldHalf: 42, wallH: SQ_WALL_H, edgeX: SQ_EDGE_X, edgeZ: SQ_EDGE_Z,
  areaNames: ['the square', 'the terrace', 'the west market', 'the depot yard'], areaDoors: AREA_DOORS, areaAt,
  openings: OPENINGS, doors: DOORS, garage: GARAGE, traps: TRAPS, stations: STATIONS, vents: VENTS, steam: STEAM,
  exitPad: { x: 35.25, z: -3, r: 2.4 }, tower: { x: 0, z: 0, half: 3 }, lamps: LAMPS, towerLamp: 4,
  hallSpawns: [[-4.5, 15], [-1.5, 15.75], [1.5, 15], [4.5, 15.75], [-3, 12.75], [3, 12.75]], spawnFocus: [0, 3],
  dimStart: false, snow: false,
};
