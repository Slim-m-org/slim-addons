// The map Long Night is on is chosen at run time: each map is a LayoutDef, and the live bindings below follow `activateLayout`, so importers always read the map in play.
import { FROSTLINE, LOFT_Y, BLUFF_Y, ROOF_Y as FROST_ROOF } from './frostline.ts';
import { SQUARE } from './square.ts';
import { GAP_W, WALL_T, type Door, type LayoutDef, type Opening, type Station, type Steam, type Trap, type Vent, type Lamp } from './layoutdef.ts';

export { BOARDS, CRATE_COST, GAP_H, GAP_W, LAMP_COST, POWER_COST, SLAT_H, UPGRADES, WALL_T } from './layoutdef.ts';
export type { Door, Lamp, LayoutDef, Opening, Station, StationKind, Steam, Trap, Vent } from './layoutdef.ts';
export { LOFT_Y, BLUFF_Y };

export const FROSTLINE_MAP = FROSTLINE.id;
export const SQUARE_MAP = SQUARE.id;
// Long Night opens on the first of these; the rest are a vote away.
export const SURVIVAL_MAPS = [SQUARE_MAP, FROSTLINE_MAP];
export const SURVIVAL_MAP = SURVIVAL_MAPS[0];
export const isSurvivalMap = (id: number): boolean => SURVIVAL_MAPS.includes(id);
const DEFS: LayoutDef[] = [FROSTLINE, SQUARE];

export let MAP_NAME = FROSTLINE.name;
export let FIELD_HALF = FROSTLINE.fieldHalf;
export let WALL_H = FROSTLINE.wallH;
export let ROOF_Y = FROST_ROOF;
export let EDGE_X = FROSTLINE.edgeX;
export let EDGE_Z = FROSTLINE.edgeZ;
export let AREA_NAMES = FROSTLINE.areaNames;
export let AREA_DOORS = FROSTLINE.areaDoors;
export let OPENINGS: Opening[] = FROSTLINE.openings;
export let DOORS: Door[] = FROSTLINE.doors;
export let GARAGE = FROSTLINE.garage;
export let GATES = DOORS.length + OPENINGS.length;
export let TRAPS: Trap[] = FROSTLINE.traps;
export let STATIONS: Station[] = FROSTLINE.stations;
export let VENTS: Vent[] = FROSTLINE.vents;
export let STEAM: Steam[] = FROSTLINE.steam;
export let EXIT_PAD = FROSTLINE.exitPad;
export let TOWER = FROSTLINE.tower;
export let LAMPS: Lamp[] = FROSTLINE.lamps;
export let TOWER_LAMP = FROSTLINE.towerLamp;
export let HALL_SPAWNS = FROSTLINE.hallSpawns;
export let SPAWN_FOCUS = FROSTLINE.spawnFocus;
export let DIM_START = FROSTLINE.dimStart;
export let SNOWING = FROSTLINE.snow;
let areaAtNow = FROSTLINE.areaAt;
let current = FROSTLINE.id;

export const layoutOf = (id: number): LayoutDef => DEFS.find((d) => d.id === id) ?? FROSTLINE;
export const layoutId = (): number => current;

// Any other map leaves the layout as it was, so a page that only lists maps never changes the one in play.
export function activateLayout(id: number): void {
  if (!isSurvivalMap(id) || id === current) return;
  const d = layoutOf(id);
  current = d.id;
  MAP_NAME = d.name;
  FIELD_HALF = d.fieldHalf;
  WALL_H = d.wallH;
  ROOF_Y = d.wallH + 0.3;
  EDGE_X = d.edgeX;
  EDGE_Z = d.edgeZ;
  AREA_NAMES = d.areaNames;
  AREA_DOORS = d.areaDoors;
  OPENINGS = d.openings;
  DOORS = d.doors;
  GARAGE = d.garage;
  GATES = d.doors.length + d.openings.length;
  TRAPS = d.traps;
  STATIONS = d.stations;
  VENTS = d.vents;
  STEAM = d.steam;
  EXIT_PAD = d.exitPad;
  TOWER = d.tower;
  LAMPS = d.lamps;
  TOWER_LAMP = d.towerLamp;
  HALL_SPAWNS = d.hallSpawns;
  SPAWN_FOCUS = d.spawnFocus;
  DIM_START = d.dimStart;
  SNOWING = d.snow;
  areaAtNow = d.areaAt;
}

// Where a steam vent is in its cycle at host time `ms`: venting, about to vent, or quiet.
export function steamAt(s: Steam, ms: number): 'on' | 'warn' | 'off' {
  const phase = (ms / 1000 + s.offset) % s.every;
  return phase < s.on ? 'on' : phase >= s.every - 1 ? 'warn' : 'off';
}

// The bell: on waves that are a multiple of three the clock strikes some seconds in, and every vent erupts together in a wider circle.
export const STRIKE_EVERY = 3;
export const STRIKE_DELAY_MS = 22000;
export const STRIKE_WARN_MS = 3000;
export const STRIKE_ON_MS = 4000;
export const STRIKE_WIDEN = 1.6;
export const STRIKE_NONE = 1000;
// No strike is due; a plain -1 would be a time a restarted clock can reach.
export const NO_STRIKE = Number.NEGATIVE_INFINITY;
// `until` is how long before the strike it is, in milliseconds; it is negative once the strike has begun.
export function strikeState(until: number): 'on' | 'warn' | 'off' {
  if (until <= 0 && until > -STRIKE_ON_MS) return 'on';
  return until > 0 && until <= STRIKE_WARN_MS ? 'warn' : 'off';
}

// What carries the survivors off at the end of the night on this map.
export const exitName = (): string => (current === SQUARE_MAP ? 'handcart' : 'sled');

// Words that name the place being played, so no line talks about a station or a garage on the Square.
export const exitGateName = (): string => (current === SQUARE_MAP ? 'tram depot gate' : 'garage gate');
export const exitPlaceName = (): string => (current === SQUARE_MAP ? 'tram depot' : 'garage');
export const placeName = (): string => (current === SQUARE_MAP ? 'square' : 'station');
export const bossName = (): string => (current === SQUARE_MAP ? 'The Bellringer' : 'Old Winter');
export const windLine = (): string => (current === SQUARE_MAP ? 'The wind drives them over the rooftops. Storm pay: 1.5x' : 'The storm drives them over the roof. Storm pay: 1.5x');

export const areaAt = (x: number, z: number): number => areaAtNow(x, z);
// A room is open when any door into it is.
export const areaOpen = (area: number, doors: number): boolean => area === 0 || AREA_DOORS[area].some((d) => (doors & (1 << d)) !== 0);
export const gateOfOpening = (i: number): number => DOORS.length + i;

// Traps, the crate and the forge are dead until the generator runs.
export const needsPower = (s: Station): boolean => s.kind === 'trap' || s.kind === 'crate' || s.kind === 'forge';

export const PAD_SECS = 2.5;
export const LAMP_TURN = 9;
export const LAMP_REACH = 17;
export const LAMP_ARC = 0.38;

export const USE_RANGE = 2;
export const OPENING_REACH = 2.6;

export const spawnYaw = (x: number, z: number): number => Math.atan2(x - SPAWN_FOCUS[0], z - SPAWN_FOCUS[1]);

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

// A gate is a barricade across its street: `span` is how wide it is, where the street is wider than a doorway.
export const doorSpan = (d: Door): number => d.span ?? GAP_W;

export const doorGap = (d: Door): { x0: number; x1: number; z0: number; z1: number } => {
  const h = doorSpan(d) / 2;
  return d.alongX ? { x0: d.x - h, x1: d.x + h, z0: d.z - WALL_T / 2, z1: d.z + WALL_T / 2 } : { x0: d.x - WALL_T / 2, x1: d.x + WALL_T / 2, z0: d.z - h, z1: d.z + h };
};

export const openingGap = (p: Opening): { x0: number; x1: number; z0: number; z1: number } => {
  const alongX = p.dx === 0;
  return alongX ? { x0: p.x - GAP_W / 2, x1: p.x + GAP_W / 2, z0: p.z - WALL_T / 2, z1: p.z + WALL_T / 2 } : { x0: p.x - WALL_T / 2, x1: p.x + WALL_T / 2, z0: p.z - GAP_W / 2, z1: p.z + GAP_W / 2 };
};

