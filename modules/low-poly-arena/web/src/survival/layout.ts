// Gannet Hollow: a frozen harbour town. Walls stand on odd multiples of 0.75 and every gap is centred on the 1.5 m grid the nav graph uses.

export const SURVIVAL_MAP = 3;
export const MAP_NAME = 'Gannet Hollow';
export const FIELD_HALF = 42;
export const WALL_H = 5.2;
export const ROOF_Y = WALL_H + 0.3;
export const LOFT_Y = 2.3;
export const BLUFF_Y = 2.1;
export const WALL_T = 0.3;
export const GAP_W = 1.5;
export const GAP_H = 2.4;
export const BOARDS = 4;
export const SLAT_H = GAP_H / BOARDS;

// The compound's outer line: the walls and fences foes tear their way through.
export const EDGE_X = 33.75;
export const EDGE_Z = 24.75;

export interface Opening {
  id: number;
  area: number;
  x: number;
  z: number;
  // Unit vector pointing from the outside to the inside.
  dx: number;
  dz: number;
}

// `auto` doors are never bought: the ferry gate opens by itself when the ferry comes.
export interface Door { id: number; x: number; z: number; alongX: boolean; cost: number; label: string; auto?: boolean }

export type StationKind = 'wall' | 'ammo' | 'bench' | 'forge' | 'crate' | 'trap' | 'plate' | 'power' | 'lamp';
// `y` is the floor the thing stands on, so a bench on the loft cannot be reached from under it.
export interface Station { id: number; kind: StationKind; x: number; z: number; y: number; yaw: number; cost: number; item: number; label: string }

export const AREA_NAMES = ['the boathouse', 'the square', 'the chapel', 'the cannery', 'the powerhouse', 'the quay', 'the churchyard', 'the lamp room'];
export const AREAS = AREA_NAMES.length;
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
export const AREA_DOORS: number[][] = [[], [0, 7], [1, 6], [2, 6], [5, 7], [3], [4], [0, 7]];
export const areaOpen = (area: number, doors: number): boolean => area === 0 || AREA_DOORS[area].some((d) => (doors & (1 << d)) !== 0);

// Which place a spot belongs to; beyond the walls it is the yard or quay it is nearest to.
export function areaAt(x: number, z: number): number {
  if (Math.abs(x) < TOWER.half && Math.abs(z) < TOWER.half) return A_LAMP;
  if (x < -12.75) return A_YARD;
  if (x > 12.75) return A_QUAY;
  if (z > 8.25) return x < 0.75 ? A_BOATHOUSE : A_POWER;
  if (z < -8.25) return x < -0.75 ? A_CHAPEL : A_CANNERY;
  return A_SQUARE;
}

export const GATES = DOORS.length + OPENINGS.length;
export const gateOfOpening = (i: number): number => DOORS.length + i;

export const UPGRADES = [
  { name: 'Hot Core', text: 'Your shots hit foes 35% harder', cost: 3000 },
  { name: 'Frostmail', text: 'You take 35% less from every strike', cost: 2000 },
  { name: 'Quick Kettle', text: 'Reloads take 40% less time', cost: 1500 },
  { name: 'Steady Hands', text: 'Repair and revive twice as fast', cost: 1000 },
  { name: 'Last Stand', text: 'Get back up on your own once more', cost: 3500 },
] as const;

// A floor trap: somebody pulls the lever, it works the zone for a few seconds, and it needs time to reset. It only has power once the generator runs.
export interface Trap { id: number; name: string; text: string; cost: number; cooldown: number; secs: number; x0: number; z0: number; x1: number; z1: number; dps: number; slow: number }

export const TRAPS: Trap[] = [
  { id: 0, name: 'Steam line', text: 'scalds the south side of the square', cost: 350, cooldown: 30, secs: 4, x0: -10.5, z0: 3.75, x1: 10.5, z1: 7.5, dps: 70, slow: 0 },
  { id: 1, name: 'Arc plates', text: 'shocks the floor of the chapel nave', cost: 450, cooldown: 40, secs: 3, x0: -10.5, z0: -20.25, x1: -2.25, z1: -11.25, dps: 110, slow: 0 },
  { id: 2, name: 'Chill vents', text: 'freezes the quay, slowing every foe on it', cost: 300, cooldown: 35, secs: 8, x0: 15, z0: -10.5, x1: 32, z1: 10.5, dps: 8, slow: 0.4 },
];

export const CRATE_COST = 450;
export const POWER_COST = 1000;
export const LAMP_COST = 1800;

const st = (id: number, kind: StationKind, x: number, z: number, yaw: number, cost: number, item: number, label: string, y = 0): Station => ({ id, kind, x, z, y, yaw, cost, item, label });
const W = Math.PI / 2;

export const STATIONS: Station[] = [
  st(0, 'wall', -2.4, 8.5, Math.PI, 800, 4, 'Wasp SMG'),
  st(1, 'ammo', -0.2, 22.2, 0, 250, 0, 'Ammo'),
  st(2, 'wall', -3.75, 24.5, 0, 450, 7, 'Kestrel Blade'),
  st(3, 'bench', -11.4, 16.5, W, UPGRADES[3].cost, 3, UPGRADES[3].name, LOFT_Y),
  st(4, 'wall', -9, 8.0, 0, 500, 1, 'Scatter'),
  st(5, 'ammo', 9, 7.6, 0, 250, 0, 'Ammo'),
  st(6, 'wall', -1, -19.5, W, 1000, 5, 'Heron Marksman'),
  st(7, 'bench', -4.5, -12, 0, UPGRADES[1].cost, 1, UPGRADES[1].name),
  st(8, 'bench', -11.4, -16.5, W, UPGRADES[4].cost, 4, UPGRADES[4].name, LOFT_Y),
  st(9, 'wall', -0.45, -21, -W, 1800, 6, 'Bulwark LMG'),
  st(10, 'bench', 3, -12, 0, UPGRADES[2].cost, 2, UPGRADES[2].name),
  st(11, 'crate', 8.25, -18, 0, CRATE_COST, 0, 'Mystery crate'),
  st(12, 'forge', 3, 12, 0, 0, 0, 'Whetstone'),
  st(13, 'power', 9.3, 19.5, -W, POWER_COST, 0, 'Generator'),
  st(14, 'bench', 9, 12, 0, UPGRADES[0].cost, 0, UPGRADES[0].name),
  st(15, 'wall', -13, -16.5, W, 1200, 2, 'Longbow Sniper'),
  st(16, 'lamp', 0, -1.5, Math.PI, LAMP_COST, 0, 'Lamp'),
  st(17, 'trap', -11.5, 5, 0, TRAPS[0].cost, 0, TRAPS[0].name),
  st(18, 'trap', -2, -10, 0, TRAPS[1].cost, 1, TRAPS[1].name),
  st(19, 'trap', 14, 5, 0, TRAPS[2].cost, 2, TRAPS[2].name),
  st(20, 'plate', -0.3, 11, 0, 1500, 0, 'Iron straps'),
  st(21, 'ammo', 14, -5, 0, 250, 0, 'Ammo'),
  st(22, 'wall', 6, -24.5, Math.PI, 1000, 11, 'Triad'),
  st(23, 'wall', 6.75, 24.5, 0, 1800, 12, 'Anvil'),
  st(24, 'wall', -6.75, -24.5, Math.PI, 1200, 13, 'Hush Crossbow'),
  st(25, 'wall', 3, 8.5, Math.PI, 1500, 14, 'Spindle'),
];

// Traps, the crate and the forge are dead until the generator runs.
export const needsPower = (s: Station): boolean => s.kind === 'trap' || s.kind === 'crate' || s.kind === 'forge';

// A hatch in the roof: a Rimecrawler climbs the wall at `base`, crosses the roof from `edge` and drops through at `hatch`.
export interface Vent { id: number; area: number; base: [number, number]; edge: [number, number]; hatch: [number, number] }

export const VENTS: Vent[] = [
  { id: 0, area: A_BOATHOUSE, base: [-3, 25.9], edge: [-3, 24.5], hatch: [-3, 21.75] },
  { id: 1, area: A_CHAPEL, base: [-3.2, -25.9], edge: [-3.2, -24.5], hatch: [-3.2, -21.75] },
  { id: 2, area: A_CANNERY, base: [2, -25.9], edge: [2, -24.5], hatch: [2, -21.75] },
  { id: 3, area: A_POWER, base: [7, 25.9], edge: [7, 24.5], hatch: [7, 21.75] },
];

// The ferry stops outside the gate once the town has held; stand on its pad with everyone to leave.
export const EXIT_PAD = { x: 37.5, z: 0, r: 2.4 };
export const PAD_SECS = 2.5;

// The lamp tower stands in the middle of the square; its beam turns once in LAMP_TURN seconds.
export const TOWER = { x: 0, z: 0, half: 3 };
export const LAMP_TURN = 9;
export const LAMP_REACH = 17;
export const LAMP_ARC = 0.38;

export const USE_RANGE = 2;
export const OPENING_REACH = 2.6;

// Spots in the boathouse with the shop, the next door and the way out in view, kept off the deck ramp, the crates and the loft stair.
export const HALL_SPAWNS: Array<[number, number]> = [[-4, 20.6], [-3.5, 15], [-2.4, 13.6], [-1.6, 14.8], [-4.5, 19], [-3.6, 12.6]];

// Everyone starts looking at the north wall, where the first door and the gun wall are.
export const SPAWN_FOCUS: [number, number] = [-4.2, 8.4];

export const spawnYaw = (x: number, z: number): number => Math.atan2(x - SPAWN_FOCUS[0], z - SPAWN_FOCUS[1]);

export const outsideOf = (op: Opening, along: number): [number, number] => [op.x - op.dx * along, op.z - op.dz * along];
export const insideOf = (op: Opening, along: number): [number, number] => [op.x + op.dx * along, op.z + op.dz * along];

// Where a foe waits outside an opening: `rank` shifts it to the side so that they queue instead of stacking.
export function waitSpot(op: Opening, rank: number): [number, number] {
  const side = rank === 0 ? 0 : (rank % 2 === 1 ? 1 : -1) * (0.75 + 0.7 * Math.floor((rank - 1) / 2));
  const back = 1.35 + 0.8 * Math.floor(rank / 3);
  return [op.x - op.dx * back - op.dz * side, op.z - op.dz * back + op.dx * side];
}

// Spots out in the snow, a few metres past each opening, where a foe first appears.
export function spawnSpots(op: Opening): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [far, side] of [[5.25, 0], [6.75, -1.5], [6.75, 1.5]]) out.push([op.x - op.dx * far - op.dz * side, op.z - op.dz * far + op.dx * side]);
  return out;
}

export const doorGap = (d: Door): { x0: number; x1: number; z0: number; z1: number } =>
  d.alongX ? { x0: d.x - GAP_W / 2, x1: d.x + GAP_W / 2, z0: d.z - WALL_T / 2, z1: d.z + WALL_T / 2 } : { x0: d.x - WALL_T / 2, x1: d.x + WALL_T / 2, z0: d.z - GAP_W / 2, z1: d.z + GAP_W / 2 };

export const openingGap = (p: Opening): { x0: number; x1: number; z0: number; z1: number } => {
  const alongX = p.dx === 0;
  return alongX ? { x0: p.x - GAP_W / 2, x1: p.x + GAP_W / 2, z0: p.z - WALL_T / 2, z1: p.z + WALL_T / 2 } : { x0: p.x - WALL_T / 2, x1: p.x + WALL_T / 2, z0: p.z - GAP_W / 2, z1: p.z + GAP_W / 2 };
};

// Places a lamp lights: where it hangs, how warm, how bright. The first four hang indoors and flicker; the tower's is the one the lamp room lights.
export interface Lamp { x: number; y: number; z: number; color: number; power: number; reach: number; warm: boolean }
const lamp = (x: number, z: number, warm: boolean, power = 13, y = warm ? 3.7 : 3.4, reach = 15): Lamp => ({ x, y, z, color: warm ? 0xffb25c : 0xcfe6ff, power, reach, warm });

export const TOWER_LAMP = 4;
export const LAMPS: Lamp[] = [
  lamp(-6, 17, true, 15), lamp(7, 17, true, 13), lamp(-6.75, -16, true, 13), lamp(6, -16, true, 13),
  lamp(0, 0, false, 26, 12.5, 34), lamp(22, 0, false, 10), lamp(-22, 0, false, 10), lamp(9, 6, false, 8),
];
