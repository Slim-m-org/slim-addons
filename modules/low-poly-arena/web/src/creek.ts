/**
 * Pine Ridge's river: its line, its bed and its water level, read by the ground, the water, the props and the sound alike.
 * Inside the walls the bed is the same at x and -x, so neither side of a duel has the better ground; the water still falls toward +x
 * because the pools there stand shallower, and past the walls the valley climbs to where it comes from and turns away where it goes.
 */

// Pine Ridge's wire id, here so the protocol can name it without building the map.
export const PINE_MAP = 1;

const BOUND = 101;
const BEND = 0.015;
const BED = -3.48;
const SURFACE_IN = -2.65;
const SLOPE = 0.0006;
const CLIMB = 0.12;
const RUN_OUT = 0.004;
const BANK = 0.55;
const CURVE = 0.05;
const DISH = 0.25;
// Rock bars and the gorges by the stand and the bastion: where the bed rises and how far along it.
const BARS: ReadonlyArray<readonly [number, number, number]> = [[70, 0.32, 4.5], [26, 0.34, 4.5], [58, 0.14, 7], [0, 0.3, 10]];
// Where the water steps down along its way: the downstream face of each bar, and the gorges.
const STEPS: ReadonlyArray<readonly [number, number, number]> = [[-68.5, 0.07, 2.5], [-58, 0.04, 6], [-24.5, 0.06, 2.5], [27.5, 0.06, 2.5], [58, 0.04, 6], [71.5, 0.07, 2.5]];
// The island in the middle, where the pickup lies, splits the river into two shallow arms that are the easy way across.
export const ISLAND = { half: 12, wide: 3.2, rise: 0.42 };

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export const creekZ = (x: number): number => 6 * Math.sin(x * 0.05) + Math.sign(x) * BEND * Math.max(0, Math.abs(x) - BOUND) ** 2;

const inBed = (x: number): number => {
  const a = Math.min(Math.abs(x), BOUND);
  return BARS.reduce((h, [at, rise, w]) => h + rise * Math.exp(-(((a - at) / w) ** 2)), BED);
};

// The deepest line of the bed.
export function riverBed(x: number): number {
  if (x < -BOUND) return inBed(-BOUND) + CLIMB * (-BOUND - x);
  if (x > BOUND) return Math.min(inBed(BOUND), riverSurface(x) - 0.55);
  return inBed(x);
}

// Height of the water along the river: it only ever falls toward +x.
export function riverSurface(x: number): number {
  if (x < -BOUND) return Math.max(riverBed(x) + 0.2, riverSurface(-BOUND));
  const along = STEPS.reduce((s, [at, drop, len]) => s - drop * smooth((x - at) / (2 * len) + 0.5), SURFACE_IN - SLOPE * (x + BOUND));
  return x > BOUND ? along - RUN_OUT * (x - BOUND) : along;
}

// Half the width of the bed's floor: wider and shallow over a bar, narrow through a gorge, widest where the island splits it.
export function riverHalf(x: number): number {
  const a = Math.min(Math.abs(x), BOUND);
  const bar = Math.max(Math.exp(-(((a - 70) / 6) ** 2)), Math.exp(-(((a - 26) / 6) ** 2)));
  const gorge = Math.exp(-(((a - 58) / 7) ** 2));
  return 3.2 + 1.4 * bar - 1.0 * gorge + 3.6 * smooth(1 - a / (ISLAND.half + 6));
}

function islandTop(x: number, u: number): number {
  const k = 1 - (x / ISLAND.half) ** 2;
  if (k <= 0) return -Infinity;
  const wide = ISLAND.wide * Math.sqrt(k);
  const top = riverSurface(0) + ISLAND.rise;
  return top - (top - riverBed(x) - 0.1) * smooth((u - 0.45 * wide) / (0.75 * wide));
}

// The bed and banks across the river at this spot: the ground is cut down to this.
export function riverCut(x: number, z: number): number {
  const u = Math.abs(z - creekZ(x));
  const w = riverHalf(x);
  const b = riverBed(x);
  const cut = u <= w ? b + DISH * (u / w) ** 2 : b + DISH + (u - w) * BANK + CURVE * (u - w) ** 2;
  return Math.max(cut, islandTop(x, u));
}

// The ground near the river: cut to the channel, an old hollow filled up to the bed's rim, and lifted along with the bed where the valley climbs out of bounds.
export function riverGround(x: number, z: number, natural: number): number {
  const d = Math.abs(z - creekZ(x));
  if (d > 22) return natural;
  const lift = x < -BOUND ? (riverBed(x) - riverBed(-BOUND)) * Math.exp(-((d / 16) ** 2)) : 0;
  const cut = riverCut(x, z);
  return d <= riverHalf(x) ? cut : Math.max(Math.min(natural + lift, cut), riverBed(x) + DISH);
}

// How much the edge hills give way to the valley, so the river is seen to come in and go out past the walls.
export const valleyOpen = (x: number, z: number): number => Math.exp(-(((z - creekZ(x)) / 19) ** 2));
