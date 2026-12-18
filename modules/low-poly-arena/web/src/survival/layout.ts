// Frostline Station: where everything stands. Positions sit on the 1.5 m grid the nav graph uses, so doorways line up with nodes.

export const SURVIVAL_MAP = 3;
export const FIELD_HALF = 24;
export const WALL_H = 4.6;
export const ROOF_Y = WALL_H + 0.3;
export const LOFT_Y = 2.3;
export const WALL_T = 0.3;
export const GAP_W = 1.5;
export const GAP_H = 2.4;
export const BOARDS = 4;
export const SLAT_H = GAP_H / BOARDS;

export interface Opening {
  id: number;
  // Which room it lets into: 0 the hall, 1 the bunkhouse, 2 the generator shed, 3 the cold store.
  area: number;
  x: number;
  z: number;
  // Unit vector pointing from the outside to the inside.
  dx: number;
  dz: number;
}

// `auto` doors are never bought: the garage gate opens by itself when the sled comes.
export interface Door { id: number; x: number; z: number; alongX: boolean; cost: number; label: string; auto?: boolean }

export type StationKind = 'wall' | 'ammo' | 'bench' | 'forge' | 'crate' | 'trap' | 'plate';
// `y` is the floor the thing stands on, so a bench on the loft cannot be reached from under it.
export interface Station { id: number; kind: StationKind; x: number; z: number; y: number; yaw: number; cost: number; item: number; label: string }

const o = (id: number, area: number, x: number, z: number, dx: number, dz: number): Opening => ({ id, area, x, z, dx, dz });

export const OPENINGS: Opening[] = [
  o(0, 0, -6.75, -1.5, 1, 0),
  o(1, 0, -3, -5.25, 0, 1),
  o(2, 0, 3, -5.25, 0, 1),
  o(3, 1, 10.5, -5.25, 0, 1),
  o(4, 1, 15.75, -1.5, -1, 0),
  o(5, 2, -6.75, 6, 1, 0),
  o(6, 2, -6.75, 9, 1, 0),
  o(7, 2, 3, 12.75, 0, -1),
  o(8, 3, 15.75, 7.5, -1, 0),
  o(9, 3, 10.5, 12.75, 0, -1),
];

// The four rooms form a ring: hall, bunkhouse, cold store, shed. A room is open when any door into it is.
export const DOORS: Door[] = [
  { id: 0, x: 6.75, z: 0, alongX: false, cost: 750, label: 'Bunkhouse door' },
  { id: 1, x: 0, z: 3.75, alongX: true, cost: 1000, label: 'Shed door' },
  { id: 2, x: 12, z: 3.75, alongX: true, cost: 1250, label: 'Cold store door' },
  { id: 3, x: 6.75, z: 7.5, alongX: false, cost: 1250, label: 'Cold store hatch door' },
  { id: 4, x: 15.75, z: 1.5, alongX: false, cost: 0, label: 'Garage gate', auto: true },
];
export const GARAGE = 4;
export const AREA_DOORS: number[][] = [[], [0, 2], [1, 3], [2, 3]];
export const AREAS = 4;
export const AREA_NAMES = ['the hall', 'the bunkhouse', 'the shed', 'the cold store'];
export const areaOpen = (area: number, doors: number): boolean => area === 0 || AREA_DOORS[area].some((d) => (doors & (1 << d)) !== 0);

export const GATES = DOORS.length + OPENINGS.length;
export const gateOfOpening = (i: number): number => DOORS.length + i;

// Item numbers: for walls it is a weapon index, for benches an upgrade bit, for traps the trap, for ammo crates it is unused.
export const UPGRADES = [
  { name: 'Hot Core', text: 'Your shots hit foes 35% harder', cost: 3000 },
  { name: 'Frostmail', text: 'You take 35% less from every strike', cost: 2000 },
  { name: 'Quick Kettle', text: 'Reloads take 40% less time', cost: 1500 },
  { name: 'Steady Hands', text: 'Repair and revive twice as fast', cost: 1000 },
  { name: 'Last Stand', text: 'Get back up on your own once more', cost: 3500 },
] as const;

// A floor trap: somebody pulls the lever, it works the zone for a few seconds, and it needs time to reset.
export interface Trap { id: number; name: string; text: string; cost: number; cooldown: number; secs: number; x0: number; z0: number; x1: number; z1: number; dps: number; slow: number }

export const TRAPS: Trap[] = [
  { id: 0, name: 'Steam line', text: 'scalds everything along the north wall', cost: 350, cooldown: 30, secs: 4, x0: -5.4, z0: -5.0, x1: 5.4, z1: -2.7, dps: 70, slow: 0 },
  { id: 1, name: 'Arc plates', text: 'shocks the floor behind the shed door', cost: 450, cooldown: 40, secs: 3, x0: -2.6, z0: 4.0, x1: 3.2, z1: 8.6, dps: 110, slow: 0 },
  { id: 2, name: 'Chill vents', text: 'freezes the cold store, slowing every foe in it', cost: 300, cooldown: 35, secs: 8, x0: 8.0, z0: 5.0, x1: 14.5, z1: 11.4, dps: 8, slow: 0.4 },
];

export const CRATE_COST = 450;

export const STATIONS: Station[] = [
  { id: 0, kind: 'wall', x: 6.5, z: -3, y: 0, yaw: Math.PI / 2, cost: 500, item: 1, label: 'Scatter' },
  { id: 1, kind: 'ammo', x: -5.7, z: -4.3, y: 0, yaw: 0, cost: 250, item: 0, label: 'Ammo' },
  { id: 2, kind: 'bench', x: 5.6, z: 2.7, y: 0, yaw: 0, cost: UPGRADES[0].cost, item: 0, label: UPGRADES[0].name },
  { id: 3, kind: 'wall', x: 13.5, z: -5.0, y: 0, yaw: Math.PI, cost: 1200, item: 2, label: 'Longbow Sniper' },
  { id: 4, kind: 'bench', x: 8.2, z: 2.7, y: 0, yaw: 0, cost: UPGRADES[1].cost, item: 1, label: UPGRADES[1].name },
  { id: 5, kind: 'bench', x: -5.6, z: 4.7, y: 0, yaw: 0, cost: UPGRADES[2].cost, item: 2, label: UPGRADES[2].name },
  { id: 6, kind: 'bench', x: 2.6, z: 4.7, y: 0, yaw: 0, cost: UPGRADES[3].cost, item: 3, label: UPGRADES[3].name },
  { id: 7, kind: 'ammo', x: 5.7, z: 5.1, y: 0, yaw: 0, cost: 250, item: 0, label: 'Ammo' },
  { id: 8, kind: 'wall', x: -6.5, z: 2.5, y: 0, yaw: -Math.PI / 2, cost: 800, item: 4, label: 'Wasp SMG' },
  { id: 9, kind: 'wall', x: 0, z: -5.0, y: 0, yaw: Math.PI, cost: 1000, item: 5, label: 'Heron Marksman' },
  { id: 10, kind: 'wall', x: 15.5, z: -3.9, y: 0, yaw: Math.PI / 2, cost: 1800, item: 6, label: 'Bulwark LMG' },
  { id: 11, kind: 'wall', x: -3.0, z: 3.55, y: 0, yaw: 0, cost: 450, item: 7, label: 'Kestrel Blade' },
  { id: 12, kind: 'forge', x: 9.4, z: 0.4, y: 0, yaw: 0, cost: 0, item: 0, label: 'Whetstone' },
  { id: 13, kind: 'bench', x: 4.0, z: 11.6, y: LOFT_Y, yaw: Math.PI, cost: UPGRADES[4].cost, item: 4, label: UPGRADES[4].name },
  { id: 14, kind: 'crate', x: 14.4, z: 4.7, y: 0, yaw: Math.PI, cost: CRATE_COST, item: 0, label: 'Mystery crate' },
  { id: 15, kind: 'trap', x: 5.8, z: -4.4, y: 0, yaw: 0, cost: TRAPS[0].cost, item: 0, label: TRAPS[0].name },
  { id: 16, kind: 'trap', x: -1.0, z: 4.45, y: 0, yaw: 0, cost: TRAPS[1].cost, item: 1, label: TRAPS[1].name },
  { id: 17, kind: 'trap', x: 8.0, z: 11.9, y: 0, yaw: 0, cost: TRAPS[2].cost, item: 2, label: TRAPS[2].name },
  { id: 18, kind: 'plate', x: 7.9, z: 5.2, y: 0, yaw: 0, cost: 1500, item: 0, label: 'Iron straps' },
];

// A hatch in the roof: a Rimecrawler climbs the wall at `base`, crosses the roof from `edge` and drops through at `hatch`.
export interface Vent { id: number; area: number; base: [number, number]; edge: [number, number]; hatch: [number, number] }

export const VENTS: Vent[] = [
  { id: 0, area: 0, base: [-4.5, -6.4], edge: [-4.5, -5.0], hatch: [-4.5, -2.0] },
  { id: 1, area: 2, base: [-7.9, 7.5], edge: [-6.5, 7.5], hatch: [-3.0, 8.0] },
  { id: 2, area: 1, base: [12.7, -6.4], edge: [12.7, -5.0], hatch: [11.5, -2.2] },
  { id: 3, area: 3, base: [12, 13.9], edge: [12, 12.6], hatch: [12, 10.9] },
];

// The sled stops outside the garage gate once the station has held; stand on the pad with everyone to leave.
export const EXIT_PAD = { x: 20, z: 1.5, r: 2.4 };
export const PAD_SECS = 2.5;

export const USE_RANGE = 2;
export const OPENING_REACH = 2.6;

export const HALL_SPAWNS: Array<[number, number]> = [[-4.5, -3], [4.5, -3], [-3, 1.5], [3, 1.5], [0, -1.5], [-1.5, 1.5]];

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
  for (const [far, side] of [[6, 0], [7.5, -1.5], [7.5, 1.5]]) out.push([op.x - op.dx * far - op.dz * side, op.z - op.dz * far + op.dx * side]);
  return out;
}

export const doorGap = (d: Door): { x0: number; x1: number; z0: number; z1: number } =>
  d.alongX ? { x0: d.x - GAP_W / 2, x1: d.x + GAP_W / 2, z0: d.z - WALL_T / 2, z1: d.z + WALL_T / 2 } : { x0: d.x - WALL_T / 2, x1: d.x + WALL_T / 2, z0: d.z - GAP_W / 2, z1: d.z + GAP_W / 2 };

export const openingGap = (p: Opening): { x0: number; x1: number; z0: number; z1: number } => {
  const alongX = p.dx === 0;
  return alongX ? { x0: p.x - GAP_W / 2, x1: p.x + GAP_W / 2, z0: p.z - WALL_T / 2, z1: p.z + WALL_T / 2 } : { x0: p.x - WALL_T / 2, x1: p.x + WALL_T / 2, z0: p.z - GAP_W / 2, z1: p.z + GAP_W / 2 };
};
