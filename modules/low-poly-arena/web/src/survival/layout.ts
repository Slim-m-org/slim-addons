// Frostline Station: where everything stands. Positions sit on the 1.5 m grid the nav graph uses, so doorways line up with nodes.

export const SURVIVAL_MAP = 3;
export const FIELD_HALF = 24;
export const WALL_H = 3;
export const WALL_T = 0.3;
export const GAP_W = 1.5;
export const GAP_H = 2.4;
export const BOARDS = 4;
export const SLAT_H = GAP_H / BOARDS;

export interface Opening {
  id: number;
  // Which part of the station it lets into: 0 the hall, 1 the bunkhouse, 2 the generator shed.
  area: number;
  x: number;
  z: number;
  // Unit vector pointing from the outside to the inside.
  dx: number;
  dz: number;
}

export interface Door { id: number; x: number; z: number; alongX: boolean; cost: number; area: number; label: string }

export type StationKind = 'wall' | 'ammo' | 'bench' | 'forge';
export interface Station { id: number; kind: StationKind; x: number; z: number; yaw: number; cost: number; item: number; label: string }

const o = (id: number, area: number, x: number, z: number, dx: number, dz: number): Opening => ({ id, area, x, z, dx, dz });

export const OPENINGS: Opening[] = [
  o(0, 0, -6.75, -1.5, 1, 0),
  o(1, 0, -3, -5.25, 0, 1),
  o(2, 0, 3, -5.25, 0, 1),
  o(3, 1, 10.5, -5.25, 0, 1),
  o(4, 1, 15.75, -1.5, -1, 0),
  o(5, 1, 12, 3.75, 0, -1),
  o(6, 2, -6.75, 7.5, 1, 0),
  o(7, 2, 3, 12.75, 0, -1),
];

// Door 0 is the bunkhouse, door 1 the shed. Both are in walls shared with the hall.
export const DOORS: Door[] = [
  { id: 0, x: 6.75, z: 0, alongX: false, cost: 750, area: 1, label: 'Bunkhouse door' },
  { id: 1, x: 0, z: 3.75, alongX: true, cost: 1250, area: 2, label: 'Shed door' },
];

export const GATES = DOORS.length + OPENINGS.length;
export const gateOfOpening = (i: number): number => DOORS.length + i;

// Item numbers: for walls it is a weapon index, for benches an upgrade bit, for ammo crates it is unused.
export const UPGRADES = [
  { name: 'Hot Core', text: 'Your shots hit foes 35% harder', cost: 3000 },
  { name: 'Frostmail', text: 'You take 35% less from every strike', cost: 2000 },
  { name: 'Quick Kettle', text: 'Reloads take 40% less time', cost: 1500 },
  { name: 'Steady Hands', text: 'Repair and revive twice as fast', cost: 1000 },
  { name: 'Second Wind', text: 'Get back up on your own once, then buy it again', cost: 5000 },
] as const;

export const STATIONS: Station[] = [
  { id: 0, kind: 'wall', x: 6.5, z: -3, yaw: Math.PI / 2, cost: 500, item: 1, label: 'Scatter' },
  { id: 1, kind: 'ammo', x: -5.7, z: -4.3, yaw: 0, cost: 250, item: 0, label: 'Ammo' },
  { id: 2, kind: 'bench', x: 5.6, z: 2.7, yaw: 0, cost: UPGRADES[0].cost, item: 0, label: UPGRADES[0].name },
  { id: 3, kind: 'wall', x: 13.5, z: -5.0, yaw: Math.PI, cost: 1200, item: 2, label: 'Longbow Sniper' },
  { id: 4, kind: 'bench', x: 8.2, z: 2.7, yaw: 0, cost: UPGRADES[1].cost, item: 1, label: UPGRADES[1].name },
  { id: 5, kind: 'bench', x: -5.6, z: 10.6, yaw: 0, cost: UPGRADES[2].cost, item: 2, label: UPGRADES[2].name },
  { id: 6, kind: 'bench', x: 5.6, z: 10.6, yaw: 0, cost: UPGRADES[3].cost, item: 3, label: UPGRADES[3].name },
  { id: 7, kind: 'ammo', x: 5.7, z: 5.1, yaw: 0, cost: 250, item: 0, label: 'Ammo' },
  { id: 8, kind: 'wall', x: -6.5, z: 2.5, yaw: -Math.PI / 2, cost: 800, item: 4, label: 'Wasp SMG' },
  { id: 9, kind: 'wall', x: 0, z: -5.0, yaw: Math.PI, cost: 1000, item: 5, label: 'Heron Marksman' },
  { id: 10, kind: 'wall', x: 15.5, z: 0.9, yaw: Math.PI / 2, cost: 1800, item: 6, label: 'Bulwark LMG' },
  { id: 11, kind: 'wall', x: -3.0, z: 3.55, yaw: 0, cost: 450, item: 7, label: 'Kestrel Blade' },
  { id: 12, kind: 'forge', x: 9.4, z: 0.4, yaw: 0, cost: 0, item: 0, label: 'Whetstone' },
  { id: 13, kind: 'bench', x: -1.0, z: 11.6, yaw: 0, cost: UPGRADES[4].cost, item: 4, label: UPGRADES[4].name },
];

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
