// Shapes and numbers that every Long Night map shares; each map's own data is a LayoutDef.

export const WALL_T = 0.3;
export const GAP_W = 1.5;
export const GAP_H = 2.4;
export const BOARDS = 4;
export const SLAT_H = GAP_H / BOARDS;


export interface Opening {
  id: number;
  area: number;
  x: number;
  z: number;
  // Unit vector pointing from the outside to the inside.
  dx: number;
  dz: number;
}

// `auto` doors are never bought: the ferry gate opens by itself when the ferry comes, and a door `between` two areas once both are open.
export interface Door { id: number; x: number; z: number; alongX: boolean; cost: number; label: string; auto?: boolean; with?: number[]; span?: number; between?: [number, number] }

export type StationKind = 'wall' | 'ammo' | 'bench' | 'forge' | 'crate' | 'trap' | 'plate' | 'power' | 'lamp' | 'quest';
// The quest station that is the bell rope; the others are numbered for their red lantern.
export const QUEST_ROPE = 0;
// For a map whose way out has no gate across it.
export const NO_GATE = -1;
/**
 * `y` is the floor the thing stands on, so a bench on the loft cannot be reached from under it.
 * For a wall gun `label` is a retired name kept because the layout hash pins it; what is shown is the weapon's own name.
 */
export interface Station { id: number; kind: StationKind; x: number; z: number; y: number; yaw: number; cost: number; item: number; label: string }


export const UPGRADES = [
  { name: 'Hot Core', text: 'Your shots hit foes 35% harder', cost: 3000 },
  { name: 'Frostmail', text: 'You take 35% less from every strike', cost: 2000 },
  { name: 'Quick Kettle', text: 'Reloads take 40% less time', cost: 1500 },
  { name: 'Steady Hands', text: 'Repair and revive twice as fast', cost: 1000 },
  { name: 'Last Stand', text: 'Get back up on your own once more', cost: 3500 },
] as const;

// A floor trap: somebody pulls the lever, it works the zone for a few seconds, and it needs time to reset. It only has power once the generator runs.
export interface Trap { id: number; name: string; text: string; cost: number; cooldown: number; secs: number; x0: number; z0: number; x1: number; z1: number; dps: number; slow: number; shock?: boolean }

export const CRATE_COST = 900;
export const POWER_COST = 1000;
export const LAMP_COST = 1800;


export interface Vent { id: number; area: number; base: [number, number]; edge: [number, number]; hatch: [number, number] }
export interface Lamp { x: number; y: number; z: number; color: number; power: number; reach: number; warm: boolean; pole?: boolean; fire?: boolean }

export interface LayoutDef {
  id: number;
  name: string;
  fieldHalf: number;
  wallH: number;
  edgeX: number;
  edgeZ: number;
  areaNames: string[];
  areaDoors: number[][];
  areaAt(x: number, z: number): number;
  openings: Opening[];
  doors: Door[];
  garage: number;
  traps: Trap[];
  stations: Station[];
  vents: Vent[];
  exitPad: { x: number; z: number; r: number };
  tower: { x: number; z: number; half: number };
  lamps: Lamp[];
  towerLamp: number;
  hallSpawns: Array<[number, number]>;
  spawnFocus: [number, number];
  // The rooms stay dim until the generator runs, and snow falls.
  dimStart: boolean;
  snow: boolean;
  // How long everybody has to hold the pad at the end.
  padSecs: number;
  // The special each wave of the first ten has, by its number, and how long the calm before a wave is.
  specials: Record<number, number>;
  breakMs(wave: number): number;
  // Foes only come in near the players, so a wave does not trickle in from across the map.
  nearEntry: boolean;
  // Where the boss walks on, where it does not come through a window.
  bossAt?: [number, number];
}
