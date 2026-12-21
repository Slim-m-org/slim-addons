// Frostline Station: a frozen harbour town. Walls stand on odd multiples of 0.75 and every gap is centred on the 1.5 m grid the nav graph uses.
import { ANVIL, BLADE, HUSH, LMG, MARKSMAN, SHOTGUN, SMG, SNIPER, SPINDLE, TRIAD } from '../combat.ts';
import { CRATE_COST, LAMP_COST, POWER_COST, UPGRADES, type Door, type LayoutDef, type Lamp, type Opening, type Station, type StationKind, type Trap, type Vent } from './layoutdef.ts';

export const SURVIVAL_MAP = 3;
export const MAP_NAME = 'Frostline Station';
export const FIELD_HALF = 42;
// Above what a jump and a mantle reach from the highest crypt or deck, about 5.7 m.
export const WALL_H = 7;
export const ROOF_Y = WALL_H + 0.3;
export const LOFT_Y = 2.3;
export const BLUFF_Y = 2.1;
export const EDGE_X = 33.75;
export const EDGE_Z = 24.75;


export const AREA_NAMES = ['the boathouse', 'the square', 'the chapel', 'the cannery', 'the powerhouse', 'the quay', 'the churchyard', 'the lamp room'];
export const A_BOATHOUSE = 0;
export const A_SQUARE = 1;
export const A_CHAPEL = 2;
export const A_CANNERY = 3;
export const A_POWER = 4;
export const A_QUAY = 5;
export const A_YARD = 6;
export const A_LAMP = 7;

type Site = [number, number, number, number, number];
const north = (area: number, xs: number[]): Site[] => xs.map((x) => [area, x, -EDGE_Z, 0, 1]);
const south = (area: number, xs: number[]): Site[] => xs.map((x) => [area, x, EDGE_Z, 0, -1]);
const west = (area: number, zs: number[]): Site[] => zs.map((z) => [area, -EDGE_X, z, 1, 0]);
const east = (area: number, zs: number[]): Site[] => zs.map((z) => [area, EDGE_X, z, -1, 0]);

const SITES: Site[] = [
  ...south(A_BOATHOUSE, [-10.5, -6, -1.5]), ...south(A_POWER, [4.5, 9]), ...north(A_CHAPEL, [-9, -4.5]), ...north(A_CANNERY, [3, 9]),
  ...north(A_YARD, [-27, -18]), ...south(A_YARD, [-27, -18]), ...west(A_YARD, [-18, -6, 6, 18]),
  ...north(A_QUAY, [22.5, 28.5]), ...south(A_QUAY, [22.5, 28.5]), ...east(A_QUAY, [-15, -7.5, 7.5, 15]),
];

export const OPENINGS: Opening[] = SITES.map(([area, x, z, dx, dz], id) => ({ id, area, x, z, dx, dz }));

export const DOORS: Door[] = [
  { id: 0, x: -6, z: 8.25, alongX: true, cost: 750, label: 'Boathouse double door' },
  { id: 1, x: -6, z: -8.25, alongX: true, cost: 1000, label: 'Chapel door' },
  { id: 2, x: 6, z: -8.25, alongX: true, cost: 1250, label: 'Cannery door' },
  { id: 3, x: 12.75, z: 0, alongX: false, cost: 1250, label: 'Quay gate' },
  { id: 4, x: -12.75, z: 0, alongX: false, cost: 1250, label: 'Churchyard gate' },
  { id: 5, x: 0.75, z: 15, alongX: false, cost: 800, label: 'Powerhouse door' },
  { id: 6, x: -0.75, z: -15, alongX: false, cost: 1500, label: 'Vestry door' },
  { id: 7, x: 6, z: 8.25, alongX: true, cost: 1000, label: 'Boiler door' },
  { id: 8, x: EDGE_X, z: 0, alongX: false, cost: 0, label: 'Ferry gate', auto: true },
];
export const GARAGE = 8;
// A room is open when any door into it is; the lamp room shares the square's doors.
const AREA_DOORS: number[][] = [[], [0, 7], [1, 6], [2, 6], [5, 7], [3], [4], [0, 7]];

export const TRAPS: Trap[] = [
  { id: 0, name: 'Steam line', text: 'scalds the south side of the square', cost: 350, cooldown: 30, secs: 4, x0: -10.5, z0: 3.75, x1: 10.5, z1: 7.5, dps: 70, slow: 0 },
  { id: 1, name: 'Arc plates', text: 'shocks the floor of the chapel nave', cost: 450, cooldown: 40, secs: 3, x0: -10.5, z0: -20.25, x1: -2.25, z1: -11.25, dps: 110, slow: 0, shock: true },
  { id: 2, name: 'Chill vents', text: 'freezes the quay, slowing every foe on it', cost: 300, cooldown: 35, secs: 8, x0: 15, z0: -10.5, x1: 32, z1: 10.5, dps: 8, slow: 0.4 },
];

const st = (id: number, kind: StationKind, x: number, z: number, yaw: number, cost: number, item: number, label: string, y = 0): Station => ({ id, kind, x, z, y, yaw, cost, item, label });
const W = Math.PI / 2;

export const STATIONS: Station[] = [
  st(0, 'wall', -2.4, 8.5, Math.PI, 800, SMG, 'Wasp SMG'),
  st(1, 'ammo', -0.2, 22.2, 0, 250, 0, 'Ammo'),
  st(2, 'wall', -3.75, 24.5, 0, 450, BLADE, 'Kestrel Blade'),
  st(3, 'bench', -11.4, 16.5, W, UPGRADES[3].cost, 3, UPGRADES[3].name, LOFT_Y),
  st(4, 'wall', -9, 8.0, 0, 500, SHOTGUN, 'Scatter'),
  st(5, 'ammo', 9, 7.6, 0, 250, 0, 'Ammo'),
  st(6, 'wall', -1, -19.5, W, 1000, MARKSMAN, 'Heron Marksman'),
  st(7, 'bench', -4.5, -12, 0, UPGRADES[1].cost, 1, UPGRADES[1].name),
  st(8, 'bench', -11.4, -16.5, W, UPGRADES[4].cost, 4, UPGRADES[4].name, LOFT_Y),
  st(9, 'wall', -0.45, -21, -W, 1800, LMG, 'Bulwark LMG'),
  st(10, 'bench', 3, -12, 0, UPGRADES[2].cost, 2, UPGRADES[2].name),
  st(11, 'crate', 8.25, -18, 0, CRATE_COST, 0, 'Mystery crate'),
  st(12, 'forge', 3, 12, 0, 0, 0, 'Whetstone'),
  st(13, 'power', 9.3, 19.5, -W, POWER_COST, 0, 'Generator'),
  st(14, 'bench', 9, 12, 0, UPGRADES[0].cost, 0, UPGRADES[0].name),
  st(15, 'wall', -13, -16.5, W, 1200, SNIPER, 'Longbow Sniper'),
  st(16, 'lamp', 0, -1.5, Math.PI, LAMP_COST, 0, 'Lamp'),
  st(17, 'trap', -11.5, 5, 0, TRAPS[0].cost, 0, TRAPS[0].name),
  st(18, 'trap', -2, -10, 0, TRAPS[1].cost, 1, TRAPS[1].name),
  st(19, 'trap', 14, 5, 0, TRAPS[2].cost, 2, TRAPS[2].name),
  st(20, 'plate', -0.3, 11, 0, 1500, 0, 'Iron straps'),
  st(21, 'ammo', 14, -5, 0, 250, 0, 'Ammo'),
  st(22, 'wall', 6, -24.5, Math.PI, 1000, TRIAD, 'Triad'),
  st(23, 'wall', 6.75, 24.5, 0, 1800, ANVIL, 'Anvil'),
  st(24, 'wall', -6.75, -24.5, Math.PI, 1200, HUSH, 'Hush Crossbow'),
  st(25, 'wall', 3, 8.5, Math.PI, 1500, SPINDLE, 'Spindle'),
];

export const VENTS: Vent[] = [
  { id: 0, area: A_BOATHOUSE, base: [-3, 25.9], edge: [-3, 24.5], hatch: [-3, 21.75] },
  { id: 1, area: A_CHAPEL, base: [-3.2, -25.9], edge: [-3.2, -24.5], hatch: [-3.2, -21.75] },
  { id: 2, area: A_CANNERY, base: [2, -25.9], edge: [2, -24.5], hatch: [2, -21.75] },
  { id: 3, area: A_POWER, base: [7, 25.9], edge: [7, 24.5], hatch: [7, 21.75] },
];

export const EXIT_PAD = { x: 37.5, z: 0, r: 2.4 };
export const TOWER = { x: 0, z: 0, half: 3 };
export const HALL_SPAWNS: Array<[number, number]> = [[-4, 20.6], [-3.5, 15], [-2.4, 13.6], [-1.6, 14.8], [-4.5, 19], [-3.6, 12.6]];

export const SPAWN_FOCUS: [number, number] = [-4.2, 8.4];

const lamp = (x: number, z: number, warm: boolean, power = 13, y = warm ? 3.7 : 3.4, reach = 15): Lamp => ({ x, y, z, color: warm ? 0xffb25c : 0xcfe6ff, power, reach, warm });

const LAMPS: Lamp[] = [
  lamp(-6, 17, true, 15), lamp(7, 17, true, 13), lamp(-6.75, -16, true, 13), lamp(6, -16, true, 13),
  lamp(0, 0, false, 26, 12.5, 34), lamp(22, 0, false, 10), lamp(-22, 0, false, 10), lamp(9, 6, false, 8),
];

function areaAt(x: number, z: number): number {
  if (Math.abs(x) < TOWER.half && Math.abs(z) < TOWER.half) return A_LAMP;
  if (x < -12.75) return A_YARD;
  if (x > 12.75) return A_QUAY;
  if (z > 8.25) return x < 0.75 ? A_BOATHOUSE : A_POWER;
  if (z < -8.25) return x < -0.75 ? A_CHAPEL : A_CANNERY;
  return A_SQUARE;
}

export const FROSTLINE: LayoutDef = {
  id: SURVIVAL_MAP, name: MAP_NAME, fieldHalf: FIELD_HALF, wallH: WALL_H, edgeX: EDGE_X, edgeZ: EDGE_Z,
  areaNames: AREA_NAMES, areaDoors: AREA_DOORS, areaAt, openings: OPENINGS, doors: DOORS, garage: GARAGE, traps: TRAPS, stations: STATIONS, vents: VENTS,
  exitPad: EXIT_PAD, tower: TOWER, lamps: LAMPS, towerLamp: 4, hallSpawns: HALL_SPAWNS, spawnFocus: SPAWN_FOCUS, dimStart: true, snow: true, padSecs: 2.5, nearEntry: false, specials: { 3: 1, 7: 2, 8: 3 }, breakMs: () => 20000,
};
